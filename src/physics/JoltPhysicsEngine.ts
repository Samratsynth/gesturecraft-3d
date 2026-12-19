import type JoltModule from 'jolt-physics/wasm';
import initJolt from 'jolt-physics/wasm';
import joltWasmUrl from 'jolt-physics/jolt-physics.wasm.wasm?url';
import * as THREE from 'three';

type JoltNS = typeof JoltModule;

const LAYER_NON_MOVING = 0;
const LAYER_MOVING = 1;
const MAX_DEBRIS_BODIES = 42;
const DEBRIS_TTL_SEC = 3.0;

interface SyncedDebris {
  bodyId: JoltModule.BodyID;
  mesh: THREE.Mesh;
  age: number;
  active: boolean;
}

export interface VehicleSuspensionState {
  offsetY: number;
  velY: number;
  pitch: number;
  roll: number;
}

/**
 * Real Jolt Physics (WASM) simulation wrapper synced 1:1 with Three.js meshes.
 * Powers zombie/drone knockback & tumbling, shattering cover debris, bouncing
 * medkits/pickups, and radial EMP shockwave impulses.
 * Strictly capped body pool (42 dynamic debris chunks, 3s auto-recycle) for 60 FPS.
 */
export class JoltPhysicsEngine {
  private jolt: JoltNS | null = null;
  private joltInterface: JoltModule.JoltInterface | null = null;
  private physicsSystem: JoltModule.PhysicsSystem | null = null;
  private bodyInterface: JoltModule.BodyInterface | null = null;
  private floorBodyId: JoltModule.BodyID | null = null;
  private wallLeftId: JoltModule.BodyID | null = null;
  private wallRightId: JoltModule.BodyID | null = null;

  private debrisGroup: THREE.Group;
  private debrisPool: SyncedDebris[] = [];
  private sharedGeo: THREE.BoxGeometry;
  private ready = false;
  private disposed = false;

  constructor(scene: THREE.Scene) {
    this.debrisGroup = new THREE.Group();
    scene.add(this.debrisGroup);
    this.sharedGeo = new THREE.BoxGeometry(1, 1, 1);
  }

  public isReady(): boolean {
    return this.ready;
  }

  public getActiveCount(): number {
    let n = 0;
    for (const d of this.debrisPool) if (d.active) n += 1;
    return n;
  }

  public async init(): Promise<boolean> {
    try {
      const Jolt = await initJolt({
        locateFile: () => joltWasmUrl,
      });
      if (this.disposed) return false;
      this.jolt = Jolt;

      const settings = new Jolt.JoltSettings();
      settings.mMaxBodies = 256;
      settings.mMaxBodyPairs = 512;
      settings.mMaxContactConstraints = 512;

      const objectFilter = new Jolt.ObjectLayerPairFilterTable(2);
      objectFilter.EnableCollision(LAYER_NON_MOVING, LAYER_MOVING);
      objectFilter.EnableCollision(LAYER_MOVING, LAYER_MOVING);

      const bpInterface = new Jolt.BroadPhaseLayerInterfaceTable(2, 2);
      bpInterface.MapObjectToBroadPhaseLayer(LAYER_NON_MOVING, new Jolt.BroadPhaseLayer(0));
      bpInterface.MapObjectToBroadPhaseLayer(LAYER_MOVING, new Jolt.BroadPhaseLayer(1));

      settings.mObjectLayerPairFilter = objectFilter;
      settings.mBroadPhaseLayerInterface = bpInterface;
      settings.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(
        settings.mBroadPhaseLayerInterface,
        2,
        settings.mObjectLayerPairFilter,
        2
      );

      const joltInterface = new Jolt.JoltInterface(settings);
      Jolt.destroy(settings);

      this.joltInterface = joltInterface;
      this.physicsSystem = joltInterface.GetPhysicsSystem();
      this.physicsSystem.SetGravity(new Jolt.Vec3(0, -24.0, 0));
      this.bodyInterface = this.physicsSystem.GetBodyInterface();

      // Static floor slab (y = 0) + canyon side ricochet walls
      this.floorBodyId = this.createStaticBox(0, -1, -60, 48, 1, 220);
      this.wallLeftId = this.createStaticBox(-16.5, 10, -60, 1, 14, 220);
      this.wallRightId = this.createStaticBox(16.5, 10, -60, 1, 14, 220);

      this.ready = true;
      return true;
    } catch (err) {
      console.warn('[JoltPhysicsEngine] WASM init skipped:', err);
      this.ready = false;
      return false;
    }
  }

  private createStaticBox(
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number
  ): JoltModule.BodyID | null {
    if (!this.jolt || !this.bodyInterface) return null;
    const Jolt = this.jolt;
    const shape = new Jolt.BoxShape(new Jolt.Vec3(hx, hy, hz), 0.05);
    const bcs = new Jolt.BodyCreationSettings(
      shape,
      new Jolt.RVec3(x, y, z),
      Jolt.Quat.prototype.sIdentity(),
      Jolt.EMotionType_Static,
      LAYER_NON_MOVING
    );
    bcs.mRestitution = 0.48;
    bcs.mFriction = 0.55;
    const body = this.bodyInterface.CreateBody(bcs);
    Jolt.destroy(bcs);
    const id = body.GetID();
    this.bodyInterface.AddBody(id, Jolt.EActivation_DontActivate);
    return id;
  }

  /**
   * Spawns physical tumbling debris chunks or zombie/drone knockback fragments
   * propelled by real Jolt linear & angular impulse forces.
   */
  public spawnDebrisBurst(
    origin: THREE.Vector3,
    impulseDir: THREE.Vector3,
    impulseStrength: number,
    colorHex: string,
    count: number,
    chunkScale = 0.55
  ): void {
    if (!this.ready || !this.jolt || !this.bodyInterface) return;
    const Jolt = this.jolt;

    for (let i = 0; i < count; i++) {
      // Enforce capped pool: recycle oldest chunk immediately
      if (this.debrisPool.length >= MAX_DEBRIS_BODIES) {
        const oldest = this.debrisPool.shift()!;
        this.removeDebris(oldest);
      }

      const sx = chunkScale * (0.65 + Math.random() * 0.85);
      const sy = chunkScale * (0.5 + Math.random() * 0.85);
      const sz = chunkScale * (0.65 + Math.random() * 0.85);

      const shape = new Jolt.BoxShape(new Jolt.Vec3(sx * 0.5, sy * 0.5, sz * 0.5), 0.02);
      const px = origin.x + (Math.random() - 0.5) * 1.4;
      const py = Math.max(0.8, origin.y + (Math.random() - 0.5) * 1.4);
      const pz = origin.z + (Math.random() - 0.5) * 1.2;

      const bcs = new Jolt.BodyCreationSettings(
        shape,
        new Jolt.RVec3(px, py, pz),
        Jolt.Quat.prototype.sIdentity(),
        Jolt.EMotionType_Dynamic,
        LAYER_MOVING
      );
      bcs.mRestitution = 0.52;
      bcs.mFriction = 0.48;
      const body = this.bodyInterface.CreateBody(bcs);
      Jolt.destroy(bcs);

      const bodyId = body.GetID();
      this.bodyInterface.AddBody(bodyId, Jolt.EActivation_Activate);

      const spreadX = (Math.random() - 0.5) * 0.7;
      const spreadY = 0.35 + Math.random() * 0.65;
      const spreadZ = (Math.random() - 0.5) * 0.6;
      const vx = (impulseDir.x + spreadX) * impulseStrength * (0.65 + Math.random() * 0.6);
      const vy = (Math.max(0.2, impulseDir.y) + spreadY) * Math.max(8, impulseStrength * 0.42);
      const vz = (impulseDir.z + spreadZ) * impulseStrength * (0.65 + Math.random() * 0.6);

      this.bodyInterface.SetLinearVelocity(bodyId, new Jolt.Vec3(vx, vy, vz));
      this.bodyInterface.SetAngularVelocity(
        bodyId,
        new Jolt.Vec3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        )
      );

      const mat = new THREE.MeshStandardMaterial({
        color: '#0e1424',
        emissive: colorHex,
        emissiveIntensity: 1.1,
        roughness: 0.35,
        metalness: 0.7,
      });
      const mesh = new THREE.Mesh(this.sharedGeo, mat);
      mesh.scale.set(sx, sy, sz);
      mesh.position.set(px, py, pz);
      this.debrisGroup.add(mesh);

      this.debrisPool.push({ bodyId, mesh, age: 0, active: true });
    }
  }

  /**
   * Radial EMP/explosive shockwave pushing all active physical debris outward.
   */
  public applyRadialExplosion(origin: THREE.Vector3, radius: number, strength: number): void {
    if (!this.ready || !this.jolt || !this.bodyInterface) return;
    const Jolt = this.jolt;
    const tmp = new THREE.Vector3();

    for (const item of this.debrisPool) {
      if (!item.active) continue;
      const p = this.bodyInterface.GetPosition(item.bodyId);
      tmp.set(p.GetX() - origin.x, p.GetY() - origin.y + 0.4, p.GetZ() - origin.z);
      const dist = tmp.length();
      if (dist > 0.01 && dist < radius) {
        const falloff = 1 - dist / radius;
        tmp.normalize().multiplyScalar(strength * falloff);
        this.bodyInterface.AddImpulse(item.bodyId, new Jolt.Vec3(tmp.x, tmp.y, tmp.z));
      }
    }
  }

  /**
   * Spawns a glowing physical bounce chunk (e.g. Medkit/Boost drop sparks) with
   * high restitution so pickups visibly hop and settle on the Jolt floor plane.
   */
  public spawnBounceDrop(origin: THREE.Vector3, colorHex: string): void {
    if (!this.ready || !this.jolt || !this.bodyInterface) return;
    this.spawnDebrisBurst(origin, new THREE.Vector3(0, 1.4, 0.25), 11, colorHex, 3, 0.36);
  }

  /**
   * Real-time spring-damper vehicle suspension solver for Cyber-Bike & Hyper-Car.
   * Gives tactile squat under Nitro boost, dive under Brake/Shield, and corner roll.
   */
  public stepVehicleSuspension(
    state: VehicleSuspensionState,
    steerVel: number,
    nitroActive: boolean,
    brakeActive: boolean,
    roadBump: number,
    dt: number,
    isHyperCar: boolean
  ): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const stiffness = isHyperCar ? 68 : 84;
    const damping = isHyperCar ? 10.5 : 12.0;

    // Road micro-impulse excites the vertical spring
    const targetY = roadBump * (isHyperCar ? 0.09 : 0.14) + (nitroActive ? -0.05 : 0);
    const forceY = (targetY - state.offsetY) * stiffness - state.velY * damping;
    state.velY += forceY * safeDt;
    state.offsetY += state.velY * safeDt;

    // Smooth pitch (squat on Nitro, nose-dive on Brake) and roll (lean into steer)
    const targetPitch = nitroActive ? 0.065 : brakeActive ? -0.075 : roadBump * 0.025;
    const targetRoll = -Math.max(-1, Math.min(1, steerVel)) * (isHyperCar ? 0.06 : 0.14);
    state.pitch += (targetPitch - state.pitch) * Math.min(1, safeDt * 9);
    state.roll += (targetRoll - state.roll) * Math.min(1, safeDt * 10);
  }

  public step(dt: number): void {
    if (!this.ready || !this.joltInterface || !this.bodyInterface) return;
    const safeDt = Math.min(Math.max(dt, 0.001), 0.04);
    this.joltInterface.Step(safeDt, 1);

    for (let i = this.debrisPool.length - 1; i >= 0; i--) {
      const item = this.debrisPool[i];
      item.age += safeDt;
      if (item.age >= DEBRIS_TTL_SEC) {
        this.debrisPool.splice(i, 1);
        this.removeDebris(item);
        continue;
      }

      const pos = this.bodyInterface.GetPosition(item.bodyId);
      const rot = this.bodyInterface.GetRotation(item.bodyId);
      item.mesh.position.set(pos.GetX(), pos.GetY(), pos.GetZ());
      item.mesh.quaternion.set(rot.GetX(), rot.GetY(), rot.GetZ(), rot.GetW());

      // Fade scale smoothly during final 0.5s before auto-recycle
      if (item.age > DEBRIS_TTL_SEC - 0.5) {
        const f = Math.max(0.05, (DEBRIS_TTL_SEC - item.age) / 0.5);
        item.mesh.scale.multiplyScalar(0.92 + f * 0.08);
      }
    }
  }

  private removeDebris(item: SyncedDebris): void {
    item.active = false;
    this.debrisGroup.remove(item.mesh);
    (item.mesh.material as THREE.Material).dispose();
    if (this.bodyInterface) {
      try {
        this.bodyInterface.RemoveBody(item.bodyId);
        this.bodyInterface.DestroyBody(item.bodyId);
      } catch {
        /* ignore if already destroyed */
      }
    }
  }

  public clearDebris(): void {
    while (this.debrisPool.length > 0) {
      const item = this.debrisPool.pop()!;
      this.removeDebris(item);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearDebris();
    if (this.bodyInterface) {
      [this.floorBodyId, this.wallLeftId, this.wallRightId].forEach((id) => {
        if (id) {
          try {
            this.bodyInterface!.RemoveBody(id);
            this.bodyInterface!.DestroyBody(id);
          } catch {
            /* ignore */
          }
        }
      });
    }
    if (this.jolt && this.joltInterface) {
      try {
        this.jolt.destroy(this.joltInterface);
      } catch {
        /* ignore */
      }
    }
    this.sharedGeo.dispose();
    this.ready = false;
    this.joltInterface = null;
    this.physicsSystem = null;
    this.bodyInterface = null;
  }
}
