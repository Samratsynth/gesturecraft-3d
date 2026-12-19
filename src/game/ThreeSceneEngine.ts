import * as THREE from 'three';
import { AudioSynthManager } from '../audio/AudioSynthManager';
import { GesturePipeline } from '../gesture/GesturePipeline';
import { JoltPhysicsEngine, VehicleSuspensionState } from '../physics/JoltPhysicsEngine';
import { THEME_PRESETS } from '../themes/presets';
import {
  FloatingPopup,
  GameModeId,
  GameState,
  GestureType,
  HudSnapshot,
  InputMode,
  LevelTierId,
  LockBox,
  MapZoneSpec,
  MissionOutcome,
  ObjectiveItem,
  PlayerProgress,
  RadarBlip,
  ReticleUpdate,
  ThemeId,
  TrackerEngineStatus,
  WeaponId,
  WeaponSkinId,
} from '../types/game';
import { applyKeyboardAim, createInitialInputState } from './inputArbiter';
import { KenneyAssetManager } from './kenneyAssets';
import {
  MODE_MAPS,
  computeDifficulty,
  getMissionTargets,
  getNextLevelTier,
} from './levelScaling';
import { NavGrid } from './pathfinding';
import { PostProcessingPipeline, createPostProcessingPipeline } from './postProcessing';
import { CanyonTerrainSystem, buildProceduralCanyonTerrain } from './proceduralTerrain';
import { grantMissionRewards, loadPlayerProgress } from './progressStore';
import {
  SKY_FRAGMENT_SHADER,
  SKY_VERTEX_SHADER,
  SUN_FRAGMENT_SHADER,
  SUN_VERTEX_SHADER,
} from './shaders';
import { HumanoidRig, createHumanoidRig, updateHumanoidRig } from './skeletalRig';
import {
  createCrateTexture,
  createRoadBumpTexture,
  createTowerWindowTexture,
  loadAssetTextureWithFallback,
} from './textures';
import { WEAPON_MAP } from './weapons';

const BEST_SCORE_PREFIX = 'gesturecraft3d_best_v3_';
const CONSENT_KEY = 'gesturecraft3d_consent_v1';
const TUNNEL_LENGTH = 260;
const CANYON_WIDTH = 30;
const PILLAR_COUNT = 64;
const DUST_COUNT = 420;
const LASER_POOL_SIZE = 28;
const ENEMY_POOL_SIZE = 24;
const ORB_POOL_SIZE = 20;
const MEDKIT_POOL_SIZE = 8;
const ROAD_OBJ_POOL_SIZE = 26;
const GUARD_POOL_SIZE = 8;
const PARTICLE_POOL_SIZE = 280;
const LANES = [-7.5, -2.5, 2.5, 7.5]; // Crisp 4-lane highway
const FIST_HOLD_SEC = 0.8;

interface PillarData {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  colorIdx: number;
}

interface LaserBolt {
  active: boolean;
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  side: -1 | 1;
  weapon: WeaponId;
}

interface DestructibleCrate {
  id: number;
  active: boolean;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  hp: number;
}

interface CanyonEnemy {
  id: number;
  active: boolean;
  kind: 'zombie' | 'drone';
  mesh: THREE.Group;
  rig?: HumanoidRig;
  bodyMat: THREE.MeshStandardMaterial;
  pos: THREE.Vector3;
  baseX: number;
  baseY: number;
  phase: number;
  swayAmp: number;
  swayFreq: number;
  speed: number;
  hp: number;
  radius: number;
  hitFlash: number;
  staggerTimer: number;
  fireCooldown: number;
}

interface EnemyOrb {
  id: number;
  active: boolean;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
}

interface MedkitEntity {
  id: number;
  active: boolean;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  speed: number;
}

interface RoadObject {
  active: boolean;
  isBoost: boolean;
  mesh: THREE.Group;
  wheels: THREE.Object3D[];
  laneX: number;
  z: number;
  passed: boolean;
}

interface KenneySkylineItem {
  group: THREE.Group;
  z: number;
  colorIdx: number;
}

interface ShadowGuard {
  id: number;
  active: boolean;
  mesh: THREE.Group;
  rig: HumanoidRig;
  coneMesh: THREE.Mesh;
  pos: THREE.Vector3;
  patrolCenterX: number;
  patrolAmp: number;
  patrolPhase: number;
  patrolSpeed: number;
  facingDir: 1 | -1;
  distractTargetX: number | null;
  distractTimer: number;
}

interface ExplosionParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface InternalPopup {
  id: number;
  xPct: number;
  yPct: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onReticleUpdate: (update: ReticleUpdate) => void;
  onMenuSwipe?: (dir: 'LEFT' | 'RIGHT') => void;
  onCalibrationGesture?: (
    gesture: GestureType,
    aimX: number,
    aimY: number,
    firing: boolean,
    shield: boolean,
    fromGesture: boolean
  ) => void;
}

export class ThreeSceneEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio: AudioSynthManager;
  private gesturePipeline: GesturePipeline;

  private renderer: THREE.WebGLRenderer | null = null;
  private postProcessing: PostProcessingPipeline | null = null;
  private canyonTerrain: CanyonTerrainSystem | null = null;
  private rainPoints: THREE.Points | null = null;
  private rainPositions: Float32Array | null = null;
  private holoSignTextures: THREE.CanvasTexture[] = [];
  private navGrid: NavGrid;
  private shadowCoverMeshes: THREE.Mesh[] = [];
  private vehicleSuspension: VehicleSuspensionState = { offsetY: 0, velY: 0, pitch: 0, roll: 0 };
  private prevCarX = 0;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private jolt: JoltPhysicsEngine;
  private kenneyAssets: KenneyAssetManager;
  private kenneyGroup: THREE.Group;
  private kenneySkyline: KenneySkylineItem[] = [];
  private kenneySkylineMatsA: THREE.MeshStandardMaterial[] = [];
  private kenneySkylineMatsB: THREE.MeshStandardMaterial[] = [];
  private kenneyRoadGroup: THREE.Group;
  private kenneyRoadTiles: THREE.Group[] = [];
  private kenneyBarrierTiles: THREE.Group[] = [];
  private starterWheels: THREE.Object3D[] = [];
  private hyperWheels: THREE.Object3D[] = [];
  private assetProgress = 0;
  private assetsReady = false;
  private resizeObserver: ResizeObserver | null = null;
  private reducedMotion = false;

  // Theme / Map morph uniforms
  private gridUniforms: Record<string, THREE.IUniform>;
  private skyUniforms: Record<string, THREE.IUniform>;
  private sunUniforms: Record<string, THREE.IUniform>;
  private ambientLight: THREE.AmbientLight;
  private keyLight: THREE.DirectionalLight;
  private accentLight: THREE.PointLight;
  private fog: THREE.FogExp2;

  // Shared environment
  private pillarsMesh!: THREE.InstancedMesh;
  private pillarTrimMesh!: THREE.InstancedMesh;
  private pillarData: PillarData[] = [];
  private ringsGroup: THREE.Group[] = [];
  private ringMat!: THREE.MeshBasicMaterial;
  private dustPoints!: THREE.Points;
  private dustPositions!: Float32Array;
  private dustSpeeds!: Float32Array;
  private dustMat!: THREE.PointsMaterial;
  private empDome!: THREE.Mesh;
  private empDomeMat!: THREE.MeshBasicMaterial;
  private sunMesh!: THREE.Mesh;
  private windowTexture!: THREE.CanvasTexture;
  private crateTexture!: THREE.CanvasTexture;
  private roadBumpTexture!: THREE.CanvasTexture;
  private customAssetTextures: THREE.Texture[] = [];
  private canyonFacadesGroup!: THREE.Group;
  private canyonFacadeItems: Array<{ group: THREE.Group; z: number }> = [];
  private canyonMoonLight!: THREE.DirectionalLight;
  private solidBuildingMat!: THREE.MeshStandardMaterial;
  private roadMesh!: THREE.Mesh;
  private londonRoadMat!: THREE.MeshStandardMaterial;
  private londonTex: THREE.Texture | null = null;
  private racerTex: THREE.Texture | null = null;
  private mode2CarMats: THREE.MeshStandardMaterial[] = [];
  private spotLightLeft!: THREE.SpotLight;
  private spotLightRight!: THREE.SpotLight;
  private medkits: MedkitEntity[] = [];
  private crates: DestructibleCrate[] = [];
  private empSphereGeo!: THREE.SphereGeometry;
  private boltGeo!: THREE.CylinderGeometry;

  // Mode 1: Canyon Strike AAA (Zombies + Drones + Weapons)
  private canyonGroup!: THREE.Group;
  private lasers: LaserBolt[] = [];
  private laserMatLeft!: THREE.MeshBasicMaterial;
  private laserMatRight!: THREE.MeshBasicMaterial;
  private laserMatSniper!: THREE.MeshBasicMaterial;
  private enemies: CanyonEnemy[] = [];
  private orbs: EnemyOrb[] = [];

  // Mode 2: Cyber Drift Outrun (Bike -> Level 5+ Hyper-Car)
  private outrunGroup!: THREE.Group;
  private cyberBike!: THREE.Group;
  private hyperCar!: THREE.Group;
  private carX = 0;
  private hyperCarActive = false;
  private upgradeBanner: string | null = null;
  private upgradeBannerTimer = 0;
  private roadObjects: RoadObject[] = [];

  // Mode 2: Outrun Checkered Start / Finish Line Arches
  private outrunStartArch!: THREE.Group;
  private outrunFinishArch!: THREE.Group;
  private checkeredTex: THREE.CanvasTexture | null = null;
  private finishBannerTex: THREE.CanvasTexture | null = null;
  private startBannerTex: THREE.CanvasTexture | null = null;
  private outrunStartActive = false;
  private outrunFinishActive = false;
  private outrunFinishTriggered = false;
  private outrunFinishTimer = 0;
  private finishFlash = 0;

  // Mode 3: TITAN MECH ARENA (3D Boss Rush)
  private titanGroup!: THREE.Group;
  private titanRig!: THREE.Group;
  private titanLeftArm!: THREE.Group;
  private titanRightArm!: THREE.Group;
  private titanLeftLeg!: THREE.Group;
  private titanRightLeg!: THREE.Group;
  private titanLaserL!: THREE.Mesh;
  private titanLaserR!: THREE.Mesh;
  private titanLaserMat!: THREE.MeshBasicMaterial;
  private titanVisorMat!: THREE.MeshBasicMaterial;
  private titanCores: Array<{
    id: 'left' | 'chest' | 'right';
    label: string;
    mesh: THREE.Mesh;
    ring: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    ringMat: THREE.MeshBasicMaterial;
    worldPos: THREE.Vector3;
    hp: number;
    maxHp: number;
    destroyed: boolean;
    hitFlash: number;
  }> = [];
  private titanHp = 1000;
  private titanMaxHp = 1000;
  private titanPhase: 1 | 2 = 1;
  private titanPosX = 0;
  private titanBobPhase = 0;
  private titanLaserCycle = 2.8;
  private titanLaserState: 'idle' | 'charge' | 'sweep' = 'idle';
  private titanLaserTimer = 0;
  private titanSweepAngle = 0;
  private titanSweepDir: 1 | -1 = 1;
  private titanLaserHitCooldown = 0;

  // Legacy pools kept hidden so existing references stay harmless
  private shadowGroup!: THREE.Group;
  private shadowPlayer!: THREE.Group;
  private shadowCloakMat!: THREE.MeshStandardMaterial;
  private shadowPos = new THREE.Vector3(0, 0.8, 4);
  private guards: ShadowGuard[] = [];

  // Particles & utilities
  private particles: ExplosionParticle[] = [];
  private particlePoints!: THREE.Points;
  private particlePositions!: Float32Array;
  private particleColors!: Float32Array;
  private dummy = new THREE.Object3D();
  private raycaster = new THREE.Raycaster();
  private aimNdc = new THREE.Vector2(0, 0);
  private aimWorldPoint = new THREE.Vector3(0, 4.5, -52);
  private projVec = new THREE.Vector3();
  private tempColor = new THREE.Color();
  private targetColor = new THREE.Color();

  // State machine
  private gameState: GameState = 'HUB';
  private gameMode: GameModeId = 'canyon';
  private weapon: WeaponId = 'deagle';
  private weaponSkin: WeaponSkinId = 'standard';
  private levelTier: LevelTierId = 1;
  private levelCurrent = 1;
  private themeId: ThemeId = 'cyberpunk';
  private inputMode: InputMode = 'mouse';
  private trackerStatus: TrackerEngineStatus = 'OFFLINE';
  private voiceStatus: HudSnapshot['voiceStatus'] = 'OFF';
  private lastVoiceCommand = '';
  private activeGesture: GestureType = 'NONE';
  private launchHoldTime = 0;
  private webglError: string | null = null;

  // Gameplay telemetry & objectives
  private playerProgress: PlayerProgress;
  private scroll = 0;
  private elapsedTotal = 0;
  private missionTime = 0;
  private score = 0;
  private bestScore = 0;
  private combo = 1;
  private peakCombo = 1;
  private comboTimer = 0;
  private hp = 100;
  private shieldEnergy = 100;
  private weaponEnergy = 100;
  private medkitCharges = 1;
  private shieldActive = false;
  private nitroActive = false;
  private cloakActive = false;
  private slowMoActive = false;
  private thermalActive = false;
  private slowMoEnergy = 100;
  private reloadFlash = 0;
  private prevSwitchGesture = false;
  private prevMedkitGesture = false;
  private prevReloadGesture = false;
  private driftCutCooldown = 0;
  private shieldPulseRadius = 0;
  private zombiesKilled = 0;
  private dronesKilled = 0;
  private boostCellsCollected = 0;
  private kills = 0;
  private speedKmh = 240;
  private shotsFired = 0;
  private shotsHit = 0;
  private headshots = 0;
  private fireCooldown = 0;
  private spawnTimer = 0;
  private medkitSpawnTimer = 9;
  private nextShotSide: -1 | 1 = -1;
  private recoilPulse = 0;
  private damageFlash = 0;
  private healFlash = 0;
  private hitMarker = 0;
  private shakeIntensity = 0;
  private targetLocked = false;
  private outcome: MissionOutcome | null = null;
  private testShieldTimer = 0;
  private launchZoomProgress = -1;
  private lastCalibShotMs = 0;
  private mapIndex = 0;
  private mapBanner: string | null = null;
  private mapBannerTimer = 0;
  private mapMorphPitch = 1.0;

  private popups: InternalPopup[] = [];
  private popupSeq = 1;
  private lockBoxes: LockBox[] = [];

  private input = createInitialInputState();
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private lastHudPushMs = 0;
  private fpsSamples = 0;
  private fpsWindowMs = 0;
  private currentFps = 60;
  private disposed = false;

  constructor(
    container: HTMLElement,
    audio: AudioSynthManager,
    gesturePipeline: GesturePipeline,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.audio = audio;
    this.gesturePipeline = gesturePipeline;
    this.callbacks = callbacks;

    this.playerProgress = loadPlayerProgress();
    this.bestScore = this.loadBestScore(this.gameMode, this.levelTier);
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const theme = THEME_PRESETS[this.themeId];
    this.navGrid = new NavGrid(-16, 16, -42, 10, 2.0);
    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(theme.three.fogColor, theme.three.fogDensity);
    this.scene.fog = this.fog;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(66, width / height, 0.5, 420);
    this.camera.position.set(0, 5.2, 12);
    this.camera.lookAt(0, 4.2, -60);

    this.gridUniforms = {
      uScroll: { value: 0 },
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(theme.three.gridPrimary) },
      uSecondaryColor: { value: new THREE.Color(theme.three.gridSecondary) },
      uFloorColor: { value: new THREE.Color(theme.three.gridFloor) },
      uFogColor: { value: new THREE.Color(theme.three.fogColor) },
      uFogDensity: { value: theme.three.fogDensity },
      uCanyonWidth: { value: CANYON_WIDTH },
    };
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(theme.three.skyTop) },
      uBottomColor: { value: new THREE.Color(theme.three.skyBottom) },
      uGlowColor: { value: new THREE.Color(theme.three.sunGlow) },
      uTime: { value: 0 },
    };
    this.sunUniforms = {
      uTopColor: { value: new THREE.Color(theme.three.sunTop) },
      uBottomColor: { value: new THREE.Color(theme.three.sunBottom) },
      uTime: { value: 0 },
      uStriped: { value: 1.0 },
    };

    this.ambientLight = new THREE.AmbientLight('#cbd5e1', 1.45);
    this.keyLight = new THREE.DirectionalLight('#f8fafc', 1.85);
    this.keyLight.position.set(12, 26, 18);
    this.accentLight = new THREE.PointLight('#e2e8f0', 2.4, 95, 1.5);
    this.accentLight.position.set(0, 10, -22);
    this.spotLightLeft = new THREE.SpotLight('#93c5fd', 1.6, 130, Math.PI / 5, 0.55);
    this.spotLightLeft.position.set(-14, 18, 6);
    this.spotLightRight = new THREE.SpotLight('#cbd5e1', 1.6, 130, Math.PI / 5, 0.55);
    this.spotLightRight.position.set(14, 18, 6);
    this.scene.add(
      this.ambientLight,
      this.keyLight,
      this.accentLight,
      this.spotLightLeft,
      this.spotLightRight
    );

    this.jolt = new JoltPhysicsEngine(this.scene);
    void this.jolt.init();

    this.kenneyGroup = new THREE.Group();
    this.kenneyRoadGroup = new THREE.Group();
    this.scene.add(this.kenneyGroup, this.kenneyRoadGroup);
    this.kenneyAssets = new KenneyAssetManager((p) => {
      this.assetProgress = p.progress;
      this.assetsReady = p.ready;
      if (p.ready && !this.disposed) {
        this.upgradeWorldWithKenneyAssets();
      }
      this.pushHud(true);
    });
    void this.kenneyAssets.preloadAll();

    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.domElement.setAttribute('role', 'img');
      renderer.domElement.setAttribute(
        'aria-label',
        'GestureCraft 3D interactive neon arcade viewport'
      );
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';

      renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

      container.replaceChildren();
      container.appendChild(renderer.domElement);
      this.renderer = renderer;

      this.postProcessing = createPostProcessingPipeline(
        renderer,
        this.scene,
        this.camera,
        width,
        height
      );

      this.buildWorld();
      this.buildMedkitPool();
      this.buildCanyonPools();
      this.buildOutrunObjects();
      this.applyMode2CarSprites();
      this.buildOutrunArches();
      this.buildShadowObjects();
      this.buildTitanBoss();
      this.syncModeVisibility();
      this.applyTheme(this.themeId, false);
      this.bindEvents();
      this.lastFrameMs = performance.now();
      this.pushHud(true);
      this.loop(this.lastFrameMs);
    } catch (err) {
      this.webglError =
        err instanceof Error ? err.message : 'WebGL2 could not initialize on this device.';
      this.pushHud(true);
    }
  }

  private bestScoreKey(mode: GameModeId, tier: LevelTierId): string {
    return `${BEST_SCORE_PREFIX}${mode}_${tier}`;
  }

  private loadBestScore(mode: GameModeId, tier: LevelTierId): number {
    try {
      const raw = localStorage.getItem(this.bestScoreKey(mode, tier));
      const parsed = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(mode: GameModeId, tier: LevelTierId, value: number): void {
    try {
      if (localStorage.getItem(CONSENT_KEY) === 'declined') return;
      const safe = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(value)));
      localStorage.setItem(this.bestScoreKey(mode, tier), String(safe));
    } catch {
      /* ignore */
    }
  }

  private createWindowTexture(): THREE.CanvasTexture {
    return createTowerWindowTexture();
  }

  private buildWorld(): void {
    this.scene.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(320, 24, 18),
        new THREE.ShaderMaterial({
          vertexShader: SKY_VERTEX_SHADER,
          fragmentShader: SKY_FRAGMENT_SHADER,
          uniforms: this.skyUniforms,
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
        })
      )
    );

    this.sunMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(130, 130),
      new THREE.ShaderMaterial({
        vertexShader: SUN_VERTEX_SHADER,
        fragmentShader: SUN_FRAGMENT_SHADER,
        uniforms: this.sunUniforms,
        transparent: true,
        depthWrite: false,
        fog: false,
      })
    );
    this.sunMesh.position.set(0, 34, -245);
    this.scene.add(this.sunMesh);

    // Matte outer shoulder plane so no empty void appears beyond the 4-lane road
    const shoulderGeo = new THREE.PlaneGeometry(180, 320, 1, 1);
    shoulderGeo.rotateX(-Math.PI / 2);
    const shoulderMesh = new THREE.Mesh(
      shoulderGeo,
      new THREE.MeshStandardMaterial({
        color: '#1b1e24',
        roughness: 0.95,
        metalness: 0.05,
        transparent: false,
        opacity: 1,
      })
    );
    shoulderMesh.position.set(0, -0.02, -135);
    this.scene.add(shoulderMesh);

    // Main 4-lane road surface mapped with /public/assets/game-level-london-circuit-03.jpg (ALL 3 game modes)
    this.londonRoadMat = new THREE.MeshStandardMaterial({
      color: '#d4d8de',
      roughness: 0.85,
      metalness: 0.08,
      emissive: '#000000',
      emissiveIntensity: 0,
      transparent: false,
      opacity: 1,
      fog: true,
    });
    const roadGeo = new THREE.PlaneGeometry(CANYON_WIDTH + 2, 320, 1, 1);
    roadGeo.rotateX(-Math.PI / 2);
    this.roadMesh = new THREE.Mesh(roadGeo, this.londonRoadMat);
    this.roadMesh.position.set(0, 0.01, -135);
    this.scene.add(this.roadMesh);

    const maxAniso = this.renderer
      ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
      : 4;
    const roadPlaceholder = loadAssetTextureWithFallback(
      ['/assets/game-level-london-circuit-03.jpg', './assets/game-level-london-circuit-03.jpg'],
      {
        srgb: true,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        brightnessScale: 0.88,
        extractRoadTile: {
          topLeftX: 0.34,
          topRightX: 0.66,
          topY: 0.56,
          botLeftX: 0.04,
          botRightX: 0.96,
          botY: 0.98,
          outWidth: 1024,
          outHeight: 1024,
        },
      },
      (readyTex) => {
        if (this.disposed) {
          readyTex.dispose();
          return;
        }
        readyTex.wrapS = THREE.RepeatWrapping;
        readyTex.wrapT = THREE.RepeatWrapping;
        readyTex.repeat.set(1, 10);
        readyTex.anisotropy = maxAniso;
        readyTex.needsUpdate = true;
        this.londonTex = readyTex;
        this.customAssetTextures.push(readyTex);
        this.londonRoadMat.map = readyTex;
        this.londonRoadMat.needsUpdate = true;
      }
    );
    roadPlaceholder.wrapS = THREE.RepeatWrapping;
    roadPlaceholder.wrapT = THREE.RepeatWrapping;
    this.customAssetTextures.push(roadPlaceholder);
    this.londonRoadMat.map = roadPlaceholder;

    // Solid opaque building material mapped with /public/assets/11-35-01-842_720x720.webp (NO glass/cyan tint)
    this.solidBuildingMat = new THREE.MeshStandardMaterial({
      color: '#e5e2de',
      roughness: 0.85,
      metalness: 0.1,
      emissive: '#000000',
      emissiveIntensity: 0,
      transparent: false,
      opacity: 1,
      fog: true,
    });
    const solidBuildingTex = loadAssetTextureWithFallback(
      ['/assets/11-35-01-842_720x720.webp', './assets/11-35-01-842_720x720.webp'],
      {
        srgb: true,
        cropOpaqueBounds: true,
        opaqueFillHex: '#2e2926',
        brightnessScale: 0.92,
        maxSize: 720,
      },
      (readyTex) => {
        if (this.disposed) {
          readyTex.dispose();
          return;
        }
        readyTex.anisotropy = maxAniso;
        readyTex.needsUpdate = true;
        this.customAssetTextures.push(readyTex);
        this.solidBuildingMat.map = readyTex;
        this.solidBuildingMat.needsUpdate = true;
      }
    );
    this.customAssetTextures.push(solidBuildingTex);
    this.solidBuildingMat.map = solidBuildingTex;

    this.windowTexture = this.createWindowTexture();
    this.pillarsMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      this.solidBuildingMat,
      PILLAR_COUNT
    );
    this.pillarTrimMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.04, 0.08, 1.04),
      new THREE.MeshBasicMaterial({ visible: false }),
      PILLAR_COUNT
    );
    this.pillarTrimMesh.visible = false;

    this.pillarData = [];
    for (let i = 0; i < PILLAR_COUNT; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tier = Math.floor((i % 8) / 2);
      const w = 5.5 + ((i * 3.7) % 6.5);
      const d = 6.5 + ((i * 5.3) % 7.5);
      const h = 18 + ((i * 11.1) % 44) + tier * 5;
      const x = side * (17.4 + w * 0.5 + tier * 8.5 + ((i * 4.1) % 6));
      const z = -((i / PILLAR_COUNT) * TUNNEL_LENGTH) + 18;
      this.pillarData.push({ x, z, w, h, d, colorIdx: i % 2 });
    }
    this.scene.add(this.pillarsMesh, this.pillarTrimMesh);
    this.syncPillars(
      THEME_PRESETS[this.themeId].three.pillarEmissiveA,
      THEME_PRESETS[this.themeId].three.pillarEmissiveB
    );

    // Terrain3D / UnityVoxelTools equivalent: procedural voxel-terraced heightmap canyon cliffs
    this.canyonTerrain = buildProceduralCanyonTerrain(CANYON_WIDTH, TUNNEL_LENGTH, 4096);
    this.canyonTerrain.rebuildPalette(
      THEME_PRESETS[this.themeId].three.pillarBase,
      THEME_PRESETS[this.themeId].three.pillarEmissiveA,
      THEME_PRESETS[this.themeId].three.pillarEmissiveB
    );
    this.scene.add(this.canyonTerrain.group);

    // Overhead billboard screens and glowing cyan canyon archways removed for a clean, unobstructed view
    this.holoSignTextures = [];
    this.ringMat = new THREE.MeshBasicMaterial({ visible: false });
    this.ringsGroup = [];

    this.dustPositions = new Float32Array(DUST_COUNT * 3);
    this.dustSpeeds = new Float32Array(DUST_COUNT);
    for (let i = 0; i < DUST_COUNT; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.dustPositions[i * 3 + 1] = 1.2 + Math.random() * 44;
      this.dustPositions[i * 3 + 2] = -Math.random() * TUNNEL_LENGTH + 18;
      this.dustSpeeds[i] = 0.7 + Math.random() * 1.1;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: '#88f9ff',
      size: 0.48,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.scene.add(this.dustPoints);

    // Custom Image Asset Layers (Damaged Building, London Circuit Panorama, Race Variant Panels)
    this.buildCustomAssetLayers();

    // Effekseer equivalent: high-density GPU rain-streak particles for wet neon maps
    const rainCount = 360;
    this.rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 44;
      this.rainPositions[i * 3 + 1] = Math.random() * 28;
      this.rainPositions[i * 3 + 2] = -Math.random() * 140 + 16;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainPoints = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({
        color: '#bae6fd',
        size: 0.34,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.rainPoints);

    this.empDomeMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.empDome = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 48), this.empDomeMat);
    this.empDome.position.set(0, 4.6, -2);
    this.scene.add(this.empDome);

    this.particlePositions = new Float32Array(PARTICLE_POOL_SIZE * 3);
    this.particleColors = new Float32Array(PARTICLE_POOL_SIZE * 3);
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particlePositions[i * 3 + 1] = -999;
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(0, -999, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        color: new THREE.Color('#00f5ff'),
      });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(this.particleColors, 3));
    this.particlePoints = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        size: 0.92,
        vertexColors: true,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.particlePoints);
  }

  private buildMedkitPool(): void {
    const barH = new THREE.BoxGeometry(1.75, 0.52, 0.52);
    const barV = new THREE.BoxGeometry(0.52, 1.75, 0.52);
    const haloGeo = new THREE.TorusGeometry(1.38, 0.09, 8, 20);
    const crossMat = new THREE.MeshBasicMaterial({ color: '#4ade80' });
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#22c55e',
      transparent: true,
      opacity: 0.72,
    });

    for (let i = 0; i < MEDKIT_POOL_SIZE; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(barH, crossMat), new THREE.Mesh(barV, crossMat), new THREE.Mesh(haloGeo, haloMat));
      g.visible = false;
      this.scene.add(g);
      this.medkits.push({
        id: 800 + i,
        active: false,
        mesh: g,
        pos: new THREE.Vector3(),
        speed: 24,
      });
    }
  }

  private buildCanyonPools(): void {
    this.canyonGroup = new THREE.Group();
    this.scene.add(this.canyonGroup);

    const boltGeo = new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6);
    boltGeo.rotateX(Math.PI / 2);
    this.boltGeo = boltGeo;
    this.empSphereGeo = new THREE.SphereGeometry(0.85, 14, 14);
    this.crateTexture = createCrateTexture();
    this.roadBumpTexture = createRoadBumpTexture();

    this.laserMatLeft = new THREE.MeshBasicMaterial({
      color: '#00f5ff',
      blending: THREE.AdditiveBlending,
    });
    this.laserMatRight = new THREE.MeshBasicMaterial({
      color: '#ff2a85',
      blending: THREE.AdditiveBlending,
    });
    this.laserMatSniper = new THREE.MeshBasicMaterial({
      color: '#00f5ff',
      blending: THREE.AdditiveBlending,
    });

    for (let i = 0; i < LASER_POOL_SIZE; i++) {
      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const mesh = new THREE.Mesh(boltGeo, side < 0 ? this.laserMatLeft : this.laserMatRight);
      mesh.visible = false;
      this.canyonGroup.add(mesh);
      this.lasers.push({ active: false, mesh, vel: new THREE.Vector3(), life: 0, side, weapon: 'deagle' });
    }

    // Destructible Neon Crates (shatter into physical Jolt debris chunks!)
    const crateGeo = new THREE.BoxGeometry(2.6, 2.6, 2.6);
    const crateMat = new THREE.MeshStandardMaterial({
      map: this.crateTexture,
      bumpMap: this.roadBumpTexture,
      bumpScale: 0.08,
      emissive: '#00f5ff',
      emissiveIntensity: 0.25,
      roughness: 0.4,
      metalness: 0.6,
    });
    for (let i = 0; i < 6; i++) {
      const cm = new THREE.Mesh(crateGeo, crateMat);
      cm.visible = false;
      this.canyonGroup.add(cm);
      this.crates.push({ id: 900 + i, active: false, mesh: cm, pos: new THREE.Vector3(), hp: 1 });
    }

    // Ozz-Animation equivalent: Hierarchical skeletal Cyber-Zombies + Rogue Drones
    const droneGeo = new THREE.OctahedronGeometry(1.5, 0);
    const wingGeo = new THREE.BoxGeometry(4.2, 0.34, 1.15);

    for (let i = 0; i < ENEMY_POOL_SIZE; i++) {
      const isZombie = i % 3 !== 0;
      let group: THREE.Group;
      let rig: HumanoidRig | undefined;
      let bodyMat: THREE.MeshStandardMaterial;

      if (isZombie) {
        rig = createHumanoidRig('#0d261a', '#22c55e', '#ff2a85', 'zombie');
        group = rig.root;
        bodyMat = rig.bodyMat;
      } else {
        group = new THREE.Group();
        bodyMat = new THREE.MeshStandardMaterial({
          color: '#1b1636',
          emissive: '#ff2a85',
          emissiveIntensity: 1.35,
          roughness: 0.35,
          metalness: 0.72,
        });
        const core = new THREE.Mesh(droneGeo, bodyMat);
        const wings = new THREE.Mesh(wingGeo, bodyMat);
        group.add(core, wings);
      }
      group.visible = false;
      this.canyonGroup.add(group);

      this.enemies.push({
        id: 100 + i,
        active: false,
        kind: isZombie ? 'zombie' : 'drone',
        mesh: group,
        rig,
        bodyMat,
        pos: new THREE.Vector3(),
        baseX: 0,
        baseY: isZombie ? 1.35 : 6.2,
        phase: 0,
        swayAmp: isZombie ? 1.6 : 3.2,
        swayFreq: isZombie ? 1.4 : 1.7,
        speed: isZombie ? 22 : 31,
        hp: isZombie ? 2 : 1,
        radius: isZombie ? 2.15 : 2.35,
        hitFlash: 0,
        staggerTimer: 0,
        fireCooldown: 1.8,
      });
    }

    const orbGeo = new THREE.SphereGeometry(0.75, 10, 10);
    for (let i = 0; i < ORB_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(
        orbGeo,
        new THREE.MeshBasicMaterial({ color: '#ff3355', blending: THREE.AdditiveBlending })
      );
      mesh.visible = false;
      this.canyonGroup.add(mesh);
      this.orbs.push({ id: 500 + i, active: false, mesh, pos: new THREE.Vector3(), vel: new THREE.Vector3() });
    }
  }

  private buildOutrunObjects(): void {
    this.outrunGroup = new THREE.Group();
    this.scene.add(this.outrunGroup);

    // 1. Starter Vehicle: Neon Cyber-Bike (Level 1-4)
    this.cyberBike = new THREE.Group();
    const bikeBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.85, 3.3),
      new THREE.MeshStandardMaterial({
        color: '#0b1120',
        emissive: '#00f5ff',
        emissiveIntensity: 1.15,
        metalness: 0.85,
        roughness: 0.2,
      })
    );
    bikeBody.position.y = 0.85;
    const wheelGeo = new THREE.TorusGeometry(0.55, 0.16, 8, 18);
    wheelGeo.rotateY(Math.PI / 2);
    const wheelMat = new THREE.MeshBasicMaterial({ color: '#ff2a85' });
    const wFront = new THREE.Mesh(wheelGeo, wheelMat);
    wFront.position.set(0, 0.55, -1.25);
    const wBack = wFront.clone();
    wBack.position.z = 1.25;
    this.cyberBike.add(bikeBody, wFront, wBack);
    this.cyberBike.position.set(0, 0.05, 1.4);
    this.outrunGroup.add(this.cyberBike);

    // 2. Level 5+ Upgraded Vehicle: Neon Hyper-Car
    this.hyperCar = new THREE.Group();
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(2.7, 0.72, 4.9),
      new THREE.MeshStandardMaterial({
        color: '#0c132a',
        emissive: '#ff2a85',
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.9,
      })
    );
    chassis.position.y = 0.72;
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.56, 2.3),
      new THREE.MeshBasicMaterial({ color: '#1b2b57' })
    );
    canopy.position.set(0, 1.25, 0.2);
    const spoiler = new THREE.Mesh(
      new THREE.BoxGeometry(2.75, 0.16, 0.5),
      new THREE.MeshBasicMaterial({ color: '#00f5ff' })
    );
    spoiler.position.set(0, 1.42, 2.18);
    const tailL = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.22, 0.28),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    tailL.position.set(-0.85, 0.65, 2.48);
    const tailR = tailL.clone();
    tailR.position.x = 0.85;
    this.hyperCar.add(chassis, canopy, spoiler, tailL, tailR);
    this.hyperCar.position.set(0, 0.1, 1.3);
    this.hyperCar.visible = false;
    this.outrunGroup.add(this.hyperCar);

    const blockGeo = new THREE.BoxGeometry(3.2, 2.1, 2.6);
    const padGeo = new THREE.PlaneGeometry(3.4, 7.2);
    padGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < ROAD_OBJ_POOL_SIZE; i++) {
      const isBoost = i % 3 === 0;
      const g = new THREE.Group();
      if (isBoost) {
        const pad = new THREE.Mesh(
          padGeo,
          new THREE.MeshBasicMaterial({
            color: '#00f5ff',
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
          })
        );
        pad.position.y = 0.09;
        g.add(pad);
      } else {
        const body = new THREE.Mesh(
          blockGeo,
          new THREE.MeshStandardMaterial({
            color: '#1b0d24',
            emissive: '#ff2a85',
            emissiveIntensity: 1.4,
            roughness: 0.3,
            metalness: 0.75,
          })
        );
        body.position.y = 1.05;
        g.add(body);
      }
      g.visible = false;
      this.outrunGroup.add(g);
      this.roadObjects.push({
        active: false,
        isBoost,
        mesh: g,
        wheels: [],
        laneX: 0,
        z: -160,
        passed: false,
      });
    }
  }

  private buildShadowObjects(): void {
    this.shadowGroup = new THREE.Group();
    this.scene.add(this.shadowGroup);

    // Player neon stealth assassin silhouette
    this.shadowPlayer = new THREE.Group();
    this.shadowCloakMat = new THREE.MeshStandardMaterial({
      color: '#0a081c',
      emissive: '#8b5cf6',
      emissiveIntensity: 1.25,
      transparent: true,
      opacity: 0.95,
    });
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.6, 6), this.shadowCloakMat);
    cloak.position.y = 1.3;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 12, 12),
      new THREE.MeshBasicMaterial({ color: '#00f5ff' })
    );
    head.position.y = 2.75;
    this.shadowPlayer.add(cloak, head);
    this.shadowPlayer.position.copy(this.shadowPos);
    this.shadowGroup.add(this.shadowPlayer);

    // Recast NavMesh equivalent: tactical cover barriers registered in A* NavGrid
    this.navGrid.clearObstacles();
    const coverCoords: ReadonlyArray<[number, number, number, number]> = [
      [-5.5, -10, 2.2, 1.2],
      [5.5, -14, 2.2, 1.2],
      [0, -22, 2.8, 1.2],
      [-7.0, -28, 2.0, 1.2],
      [7.0, -30, 2.0, 1.2],
    ];
    const coverMat = new THREE.MeshStandardMaterial({
      color: '#10182b',
      emissive: '#8b5cf6',
      emissiveIntensity: 0.55,
      roughness: 0.4,
      metalness: 0.72,
    });
    this.shadowCoverMeshes = [];
    for (const [cx, cz, hw, hd] of coverCoords) {
      this.navGrid.addObstacleRect(cx, cz, hw, hd);
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 2.2, hd * 2), coverMat);
      barrier.position.set(cx, 1.1, cz);
      this.shadowGroup.add(barrier);
      this.shadowCoverMeshes.push(barrier);
    }

    // Ozz-Animation equivalent: Hierarchical skeletal patrolling guards casting red vision cones
    const coneGeo = new THREE.ConeGeometry(4.4, 10.5, 16, 1, true);
    coneGeo.rotateZ(Math.PI / 2);
    coneGeo.translate(5.2, 1.0, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      color: '#ff1f4b',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    for (let i = 0; i < GUARD_POOL_SIZE; i++) {
      const rig = createHumanoidRig('#160919', '#ff4d6d', '#facc15', 'guard');
      const g = rig.root;
      const cone = new THREE.Mesh(coneGeo, coneMat);
      g.add(cone);
      g.visible = false;
      this.shadowGroup.add(g);
      this.guards.push({
        id: 300 + i,
        active: false,
        mesh: g,
        rig,
        coneMesh: cone,
        pos: new THREE.Vector3(),
        patrolCenterX: 0,
        patrolAmp: 6,
        patrolPhase: i * 1.1,
        patrolSpeed: 1.0,
        facingDir: 1,
        distractTargetX: null,
        distractTimer: 0,
      });
    }
  }

  private buildCustomAssetLayers(): void {
    // Neutral architectural rim-lighting for the solid damaged brick buildings
    this.canyonMoonLight = new THREE.DirectionalLight('#e2e8f0', 1.4);
    this.canyonMoonLight.position.set(-18, 28, -42);
    this.scene.add(this.canyonMoonLight);

    // 1. /public/assets/11-35-01-842_720x720.webp — Solid opaque 3D building boxes along both sides of the road
    this.canyonFacadesGroup = new THREE.Group();
    this.scene.add(this.canyonFacadesGroup);

    const facadeCount = 16;
    this.canyonFacadeItems = [];
    for (let i = 0; i < facadeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const g = new THREE.Group();
      const bw = 9.5 + (i % 3) * 2.2;
      const bh = 18 + (i % 4) * 6.5;
      const bd = 10 + (i % 2) * 3.5;
      const buildingBox = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bd),
        this.solidBuildingMat
      );
      buildingBox.position.y = bh * 0.5;
      g.add(buildingBox);

      const x = side * (CANYON_WIDTH * 0.58 + bw * 0.5 + (i % 2) * 2.2);
      const z = -((i / facadeCount) * TUNNEL_LENGTH) + 14;
      g.position.set(x, 0, z);
      this.canyonFacadesGroup.add(g);
      this.canyonFacadeItems.push({ group: g, z });
    }

    // 2. /public/assets/0001.jpg — Mode 2 (Cyber Drift Outrun) Player & Traffic Car Sprite Texture
    const racerPlaceholder = loadAssetTextureWithFallback(
      ['/assets/0001.jpg', './assets/0001.jpg'],
      {
        srgb: true,
        keyOutLightBg: true,
        cropOpaqueBounds: true,
        edgeFeather: false,
        brightnessScale: 1.0,
        maxSize: 814,
      },
      (readyTex) => {
        if (this.disposed) {
          readyTex.dispose();
          return;
        }
        this.racerTex = readyTex;
        this.customAssetTextures.push(readyTex);
        for (const m of this.mode2CarMats) {
          m.map = readyTex;
          m.needsUpdate = true;
        }
      }
    );
    this.customAssetTextures.push(racerPlaceholder);
    this.racerTex = racerPlaceholder;
  }

  private createMode2CarMesh(width: number, height: number, tintHex: string): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      map: this.racerTex,
      color: tintHex,
      roughness: 0.45,
      metalness: 0.35,
      emissive: '#000000',
      emissiveIntensity: 0,
      transparent: false,
      opacity: 1,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
    });
    this.mode2CarMats.push(mat);

    const sprite = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    sprite.position.y = height * 0.5;
    // Rotate 180° on Y so the car hood/headlights face forward down the road (-Z)
    sprite.rotation.y = Math.PI;

    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 0.92, width * 0.48),
      new THREE.MeshBasicMaterial({
        color: '#05070d',
        transparent: false,
        opacity: 1,
        depthWrite: false,
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.04;

    group.add(shadowDisc, sprite);
    return group;
  }

  private applyMode2CarSprites(): void {
    // Player Starter Vehicle (Mode 2: Cyber Drift Outrun — hood/headlights forward -Z, taillights toward camera +Z)
    if (this.cyberBike) {
      this.cyberBike.clear();
      const playerCar = this.createMode2CarMesh(5.2, 2.5, '#ffffff');
      const tailL = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.16, 0.14),
        new THREE.MeshBasicMaterial({ color: '#ff1f4b' })
      );
      tailL.position.set(-1.35, 0.92, 0.18);
      const tailR = tailL.clone();
      tailR.position.x = 1.35;
      const headBeamGeo = new THREE.ConeGeometry(1.15, 7.5, 12, 1, true);
      headBeamGeo.rotateX(Math.PI / 2);
      const headBeamMat = new THREE.MeshBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beamL = new THREE.Mesh(headBeamGeo, headBeamMat);
      beamL.position.set(-1.1, 0.55, -3.9);
      const beamR = beamL.clone();
      beamR.position.x = 1.1;
      this.cyberBike.add(playerCar, tailL, tailR, beamL, beamR);
    }

    // Player Level 5+ Upgraded Hyper-Car (Mode 2)
    if (this.hyperCar) {
      this.hyperCar.clear();
      const upgradedCar = this.createMode2CarMesh(5.8, 2.75, '#f8fafc');
      const tailL = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.18, 0.16),
        new THREE.MeshBasicMaterial({ color: '#ff2a85' })
      );
      tailL.position.set(-1.45, 0.96, 0.2);
      const tailR = tailL.clone();
      tailR.position.x = 1.45;
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.12, 0.22),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' })
      );
      wing.position.set(0, 1.58, 0.14);
      const headBeamGeo = new THREE.ConeGeometry(1.3, 9.5, 12, 1, true);
      headBeamGeo.rotateX(Math.PI / 2);
      const headBeamMat = new THREE.MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beamL = new THREE.Mesh(headBeamGeo, headBeamMat);
      beamL.position.set(-1.25, 0.58, -4.9);
      const beamR = beamL.clone();
      beamR.position.x = 1.25;
      this.hyperCar.add(upgradedCar, tailL, tailR, wing, beamL, beamR);
    }

    // Mode 2 Traffic Vehicles (preserve boost pads as lane strips)
    const trafficTints = ['#94a3b8', '#cbd5e1', '#fda4af', '#fde047', '#7dd3fc'];
    let tIdx = 0;
    for (const obj of this.roadObjects) {
      if (obj.isBoost) continue;
      const tint = trafficTints[tIdx % trafficTints.length];
      tIdx += 1;
      obj.mesh.clear();
      const trafficCar = this.createMode2CarMesh(4.6, 2.2, tint);
      const lightL = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.18, 0.12),
        new THREE.MeshBasicMaterial({ color: '#fef9c3' })
      );
      lightL.position.set(-1.1, 0.78, 0.14);
      const lightR = lightL.clone();
      lightR.position.x = 1.1;
      obj.mesh.add(trafficCar, lightL, lightR);
      obj.wheels = [];
    }
  }

  private createCheckeredTexture(cols = 16, rows = 2): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const cw = c.width / cols;
    const ch = c.height / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#0b1120';
        ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  private createGateBannerTexture(label: string, accentHex: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    const sq = 32;
    for (let y = 0; y < c.height; y += sq) {
      for (let x = 0; x < c.width; x += sq) {
        const edge = y < sq || y >= c.height - sq || x < sq * 2 || x >= c.width - sq * 2;
        if (edge) {
          ctx.fillStyle = ((x / sq) + (y / sq)) % 2 === 0 ? '#ffffff' : '#0b1120';
        } else {
          ctx.fillStyle = '#0b1120';
        }
        ctx.fillRect(x, y, sq, sq);
      }
    }
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(sq * 2, sq, c.width - sq * 4, c.height - sq * 2);
    ctx.fillStyle = accentHex;
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, c.width / 2, c.height / 2 + 3);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildOutrunArches(): void {
    this.checkeredTex = this.createCheckeredTexture(16, 2);
    this.startBannerTex = this.createGateBannerTexture('START LINE', '#4ade80');
    this.finishBannerTex = this.createGateBannerTexture('FINISH LINE', '#facc15');

    const makeArch = (bannerTex: THREE.CanvasTexture, accentHex: string): THREE.Group => {
      const arch = new THREE.Group();
      const span = CANYON_WIDTH + 2;
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(span, 3.2),
        new THREE.MeshBasicMaterial({ map: this.checkeredTex, side: THREE.DoubleSide })
      );
      strip.rotation.x = -Math.PI / 2;
      strip.position.y = 0.06;

      const pillarMat = new THREE.MeshStandardMaterial({
        map: this.checkeredTex,
        roughness: 0.45,
        metalness: 0.25,
        emissive: accentHex,
        emissiveIntensity: 0.28,
      });
      const pillarGeo = new THREE.BoxGeometry(1.4, 14.5, 1.4);
      const leftP = new THREE.Mesh(pillarGeo, pillarMat);
      leftP.position.set(-span * 0.5 + 0.7, 7.25, 0);
      const rightP = leftP.clone();
      rightP.position.x = span * 0.5 - 0.7;

      const banner = new THREE.Mesh(
        new THREE.BoxGeometry(span, 3.6, 0.85),
        new THREE.MeshBasicMaterial({ map: bannerTex })
      );
      banner.position.set(0, 13.8, 0);

      const beaconGeo = new THREE.SphereGeometry(0.95, 12, 12);
      const beaconMat = new THREE.MeshBasicMaterial({ color: accentHex });
      const bL = new THREE.Mesh(beaconGeo, beaconMat);
      bL.position.set(-span * 0.5 + 0.7, 15.8, 0);
      const bR = bL.clone();
      bR.position.x = span * 0.5 - 0.7;

      arch.add(strip, leftP, rightP, banner, bL, bR);
      arch.visible = false;
      return arch;
    };

    this.outrunStartArch = makeArch(this.startBannerTex, '#4ade80');
    this.outrunFinishArch = makeArch(this.finishBannerTex, '#facc15');
    this.outrunGroup.add(this.outrunStartArch, this.outrunFinishArch);
  }

  private buildTitanBoss(): void {
    this.titanGroup = new THREE.Group();
    this.scene.add(this.titanGroup);

    this.titanRig = new THREE.Group();
    this.titanRig.position.set(0, 0, -44);
    this.titanGroup.add(this.titanRig);

    const armorMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.42,
      metalness: 0.78,
      emissive: '#0f172a',
      emissiveIntensity: 0.2,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.35,
      metalness: 0.88,
      emissive: '#e11d48',
      emissiveIntensity: 0.55,
    });

    // Armored Torso & Chest Cage
    const torso = new THREE.Mesh(new THREE.BoxGeometry(9.6, 8.6, 5.4), armorMat);
    torso.position.y = 12.6;
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 1.4), trimMat);
    chestPlate.position.set(0, 12.8, 2.55);
    const pauldronGeo = new THREE.BoxGeometry(4.4, 3.6, 5.8);
    const pauldronL = new THREE.Mesh(pauldronGeo, trimMat);
    pauldronL.position.set(-6.8, 15.6, 0);
    pauldronL.rotation.z = 0.22;
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 6.8;
    pauldronR.rotation.z = -0.22;

    // Head + Menacing Glowing Visor + Antennas
    const head = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.4, 4.2), armorMat);
    head.position.set(0, 18.6, 0.4);
    this.titanVisorMat = new THREE.MeshBasicMaterial({ color: '#ff1f4b' });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.8, 0.4), this.titanVisorMat);
    visor.position.set(0, 18.7, 2.55);
    const hornGeo = new THREE.ConeGeometry(0.42, 3.2, 6);
    const hornL = new THREE.Mesh(hornGeo, trimMat);
    hornL.position.set(-2.1, 21.0, 0.2);
    hornL.rotation.z = 0.28;
    const hornR = hornL.clone();
    hornR.position.x = 2.1;
    hornR.rotation.z = -0.28;

    // Hydraulic Striding Legs
    const legGeo = new THREE.BoxGeometry(3.2, 8.4, 3.6);
    this.titanLeftLeg = new THREE.Group();
    const legLMesh = new THREE.Mesh(legGeo, armorMat);
    legLMesh.position.y = -4.2;
    this.titanLeftLeg.position.set(-3.0, 8.4, 0);
    this.titanLeftLeg.add(legLMesh);

    this.titanRightLeg = new THREE.Group();
    const legRMesh = new THREE.Mesh(legGeo, armorMat);
    legRMesh.position.y = -4.2;
    this.titanRightLeg.position.set(3.0, 8.4, 0);
    this.titanRightLeg.add(legRMesh);

    // Massive Articulated Cannon Arms
    const armGeo = new THREE.BoxGeometry(3.4, 8.6, 3.6);
    const cannonGeo = new THREE.CylinderGeometry(1.1, 1.4, 5.4, 12);
    cannonGeo.rotateX(Math.PI / 2);

    this.titanLeftArm = new THREE.Group();
    this.titanLeftArm.position.set(-7.6, 13.6, 0.4);
    const armL = new THREE.Mesh(armGeo, armorMat);
    armL.position.y = -2.4;
    const cannonL = new THREE.Mesh(cannonGeo, trimMat);
    cannonL.position.set(0, -4.6, 2.8);
    this.titanLeftArm.add(armL, cannonL);

    this.titanRightArm = new THREE.Group();
    this.titanRightArm.position.set(7.6, 13.6, 0.4);
    const armR = new THREE.Mesh(armGeo, armorMat);
    armR.position.y = -2.4;
    const cannonR = new THREE.Mesh(cannonGeo, trimMat);
    cannonR.position.set(0, -4.6, 2.8);
    this.titanRightArm.add(armR, cannonR);

    // Sweeping Boss Laser Beams
    this.titanLaserMat = new THREE.MeshBasicMaterial({
      color: '#ff1f4b',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const laserGeo = new THREE.CylinderGeometry(0.45, 1.15, 76, 10, 1, false);
    laserGeo.rotateX(Math.PI / 2);
    laserGeo.translate(0, 0, 38);
    this.titanLaserL = new THREE.Mesh(laserGeo, this.titanLaserMat);
    this.titanLaserL.position.set(0, -4.6, 4.6);
    this.titanLaserR = new THREE.Mesh(laserGeo, this.titanLaserMat);
    this.titanLaserR.position.set(0, -4.6, 4.6);
    this.titanLeftArm.add(this.titanLaserL);
    this.titanRightArm.add(this.titanLaserR);

    this.titanRig.add(
      torso,
      chestPlate,
      pauldronL,
      pauldronR,
      head,
      visor,
      hornL,
      hornR,
      this.titanLeftLeg,
      this.titanRightLeg,
      this.titanLeftArm,
      this.titanRightArm
    );

    // 3 Destructible Glowing Weak-Point Cores (Left Arm, Right Arm, Chest Core)
    const coreSpecs: Array<{
      id: 'left' | 'chest' | 'right';
      label: string;
      parent: THREE.Object3D;
      offset: THREE.Vector3;
      radius: number;
      color: string;
    }> = [
      { id: 'left', label: 'LEFT ARM', parent: this.titanLeftArm, offset: new THREE.Vector3(0, -1.8, 2.55), radius: 1.55, color: '#ff2a85' },
      { id: 'chest', label: 'CHEST CORE', parent: this.titanRig, offset: new THREE.Vector3(0, 12.8, 3.65), radius: 2.05, color: '#facc15' },
      { id: 'right', label: 'RIGHT ARM', parent: this.titanRightArm, offset: new THREE.Vector3(0, -1.8, 2.55), radius: 1.55, color: '#00f5ff' },
    ];

    this.titanCores = coreSpecs.map((spec) => {
      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 1.85,
        roughness: 0.18,
        metalness: 0.3,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(spec.radius, 18, 18), mat);
      mesh.position.copy(spec.offset);
      const ringMat = new THREE.MeshBasicMaterial({ color: spec.color });
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(spec.radius * 1.38, 0.18, 8, 28),
        ringMat
      );
      mesh.add(ring);
      spec.parent.add(mesh);
      return {
        id: spec.id,
        label: spec.label,
        mesh,
        ring,
        mat,
        ringMat,
        worldPos: new THREE.Vector3(),
        hp: 250,
        maxHp: 250,
        destroyed: false,
        hitFlash: 0,
      };
    });

    this.titanGroup.visible = false;
  }

  private syncModeVisibility(): void {
    if (this.canyonGroup) this.canyonGroup.visible = this.gameMode === 'canyon';
    if (this.outrunGroup) this.outrunGroup.visible = this.gameMode === 'outrun';
    if (this.shadowGroup) this.shadowGroup.visible = false;
    if (this.titanGroup) this.titanGroup.visible = this.gameMode === 'titan';
    if (this.kenneyRoadGroup) this.kenneyRoadGroup.visible = true;
    if (this.roadMesh) this.roadMesh.visible = true;
    if (this.canyonFacadesGroup) this.canyonFacadesGroup.visible = true;
    if (this.pillarsMesh) this.pillarsMesh.visible = true;
    if (this.pillarTrimMesh) this.pillarTrimMesh.visible = false;
    if (this.canyonMoonLight) this.canyonMoonLight.intensity = 1.4;
    if (this.sunMesh) {
      this.sunMesh.visible = this.gameMode !== 'outrun';
    }
  }

  private syncPillars(colA: string, colB: string): void {
    const colorA = new THREE.Color(colA);
    const colorB = new THREE.Color(colB);
    for (let i = 0; i < PILLAR_COUNT; i++) {
      const p = this.pillarData[i];
      this.dummy.position.set(p.x, p.h * 0.5, p.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(p.w, p.h, p.d);
      this.dummy.updateMatrix();
      this.pillarsMesh.setMatrixAt(i, this.dummy.matrix);
      this.dummy.position.set(p.x, p.h + 0.08, p.z);
      this.dummy.scale.set(p.w, 1.0, p.d);
      this.dummy.updateMatrix();
      this.pillarTrimMesh.setMatrixAt(i, this.dummy.matrix);
      this.pillarTrimMesh.setColorAt(i, p.colorIdx === 0 ? colorA : colorB);
    }
    this.pillarsMesh.instanceMatrix.needsUpdate = true;
    this.pillarTrimMesh.instanceMatrix.needsUpdate = true;
    if (this.pillarTrimMesh.instanceColor) this.pillarTrimMesh.instanceColor.needsUpdate = true;

    // Tint real Kenney Industrial City buildings' neon emissive accents to match active theme/map
    for (const m of this.kenneySkylineMatsA) m.emissive.copy(colorA);
    for (const m of this.kenneySkylineMatsB) m.emissive.copy(colorB);
  }

  /**
   * Swaps placeholder boxes/vehicles with the real extracted Kenney GLB 3D packs
   * once preloaded (Industrial City buildings, Road Block Kit 2.0, Car Kit).
   * Falls back silently per-model if any individual GLB is missing.
   */
  private upgradeWorldWithKenneyAssets(): void {
    // Keep solid opaque 11-35-01-842_720x720.webp 3D building boxes along both sides (no cyan Kenney buildings)
    if (this.pillarsMesh) this.pillarsMesh.visible = true;
    if (this.pillarTrimMesh) this.pillarTrimMesh.visible = false;

    // 2. Concrete side barriers along both edges of the London Circuit 4-lane road (solid matte, no cyan glow)
    if (this.kenneyBarrierTiles.length === 0 && this.kenneyAssets.hasModel('empty-road-wall-side')) {
      const tileCount = 12;
      const tileZSpan = 22;
      for (let i = 0; i < tileCount; i++) {
        ([-16.2, 16.2] as const).forEach((bx) => {
          const wall = this.kenneyAssets.cloneModel('empty-road-wall-side', true);
          if (!wall) return;
          wall.scale.set(1.8, 2.2, tileZSpan * 0.96);
          wall.position.set(bx, 0, 18 - i * tileZSpan);
          this.kenneyAssets.styleNeonMaterial(wall, '#000000', 0, 0.1, 0.85);
          this.kenneyRoadGroup.add(wall);
          this.kenneyBarrierTiles.push(wall);
        });
      }
    }

    // 3. Upgrade Canyon Strike destructible crates with real box.glb / cone.glb
    if (this.kenneyAssets.hasModel('box')) {
      for (let i = 0; i < this.crates.length; i++) {
        const c = this.crates[i];
        const useCone = i % 3 === 0 && this.kenneyAssets.hasModel('cone');
        const prop = this.kenneyAssets.cloneModel(useCone ? 'cone' : 'box', true);
        if (!prop) continue;
        prop.scale.setScalar(useCone ? 3.8 : 3.2);
        prop.position.y = useCone ? -1.1 : -1.15;
        this.kenneyAssets.styleNeonMaterial(prop, '#000000', 0, 0.1, 0.85);
        c.mesh.material = new THREE.MeshBasicMaterial({ visible: false });
        c.mesh.clear();
        c.mesh.add(prop);
      }
    }

    // 4. Upgrade Shadow Strike cover barriers with shipping-container-a.glb (solid matte, no cyan glow)
    if (this.kenneyAssets.hasModel('shipping-container-a')) {
      this.shadowCoverMeshes.forEach((barrier) => {
        const container = this.kenneyAssets.cloneModel('shipping-container-a', true);
        if (!container) return;
        container.scale.set(1.65, 1.85, 1.45);
        container.position.y = -1.08;
        this.kenneyAssets.styleNeonMaterial(container, '#000000', 0, 0.1, 0.85);
        barrier.material = new THREE.MeshBasicMaterial({ visible: false });
        barrier.add(container);
      });
    }

    // Mode 2 (Cyber Drift Outrun) player & traffic vehicles intentionally keep the 0001.jpg vehicle sprites.
  }

  private lerpMapColors(spec: MapZoneSpec, rate: number): void {
    this.fog.color.lerp(this.targetColor.set(spec.fogColor), rate);
    this.fog.density += (spec.fogDensity - this.fog.density) * rate;
    (this.gridUniforms.uPrimaryColor.value as THREE.Color).lerp(this.targetColor.set(spec.gridPrimary), rate);
    (this.gridUniforms.uSecondaryColor.value as THREE.Color).lerp(this.targetColor.set(spec.gridSecondary), rate);
    (this.gridUniforms.uFloorColor.value as THREE.Color).lerp(this.targetColor.set(spec.gridFloor), rate);
    (this.gridUniforms.uFogColor.value as THREE.Color).lerp(this.targetColor.set(spec.fogColor), rate);
    this.gridUniforms.uFogDensity.value = this.fog.density;
    (this.skyUniforms.uTopColor.value as THREE.Color).lerp(this.targetColor.set(spec.skyTop), rate);
    (this.skyUniforms.uBottomColor.value as THREE.Color).lerp(this.targetColor.set(spec.skyBottom), rate);
    (this.skyUniforms.uGlowColor.value as THREE.Color).lerp(this.targetColor.set(spec.sunGlow), rate);
    (this.sunUniforms.uTopColor.value as THREE.Color).lerp(this.targetColor.set(spec.sunTop), rate);
    (this.sunUniforms.uBottomColor.value as THREE.Color).lerp(this.targetColor.set(spec.sunBottom), rate);
    this.ringMat.color.lerp(this.targetColor.set(spec.ringColor), rate);
    this.dustMat.color.lerp(this.targetColor.set(spec.dustColor), rate);
    this.mapMorphPitch += (spec.musicPitchShift - this.mapMorphPitch) * rate;
  }

  public setGameMode(mode: GameModeId): void {
    this.gameMode = mode;
    this.mapIndex = 0;
    this.bestScore = this.loadBestScore(mode, this.levelTier);
    this.syncModeVisibility();
    this.pushHud(true);
  }

  public setLevelTier(tier: LevelTierId): void {
    this.levelTier = tier;
    this.levelCurrent = tier;
    this.bestScore = this.loadBestScore(this.gameMode, tier);
    this.pushHud(true);
  }

  public setWeapon(w: WeaponId): void {
    if (w === 'emp_launcher' && !this.isEmpLauncherUnlocked()) return;
    if (this.weapon === w) return;
    this.weapon = w;
    this.audio.unlock();
    this.audio.playThemeSwitch();
    this.pushHud(true);
  }

  public isEmpLauncherUnlocked(): boolean {
    return (
      this.levelTier >= 10 ||
      this.levelCurrent >= 10 ||
      this.playerProgress.unlocks.includes('emp_rail_launcher')
    );
  }

  public setWeaponSkin(skin: WeaponSkinId): void {
    this.weaponSkin = skin;
    this.pushHud(true);
  }

  public openArmory(): void {
    this.gameState = 'ARMORY';
    this.gesturePipeline.setAllowLaunch(false);
    this.syncModeVisibility();
    this.pushHud(true);
  }

  public toggleWeapon(): void {
    const order: WeaponId[] = ['deagle', 'sniper', 'shotgun', 'smg', 'rifle'];
    if (this.isEmpLauncherUnlocked()) order.push('emp_launcher');
    const idx = order.indexOf(this.weapon);
    this.setWeapon(order[(idx + 1) % order.length]);
  }

  /** Fist (in-game) or Key R: quick capacitor reload clearing cooldown and topping energy. */
  public reloadWeapon(): void {
    if (this.gameState !== 'PLAYING') return;
    if (this.weaponEnergy >= 96 && this.fireCooldown <= 0.02) return;
    this.weaponEnergy = 100;
    this.fireCooldown = 0;
    this.reloadFlash = 0.8;
    this.audio.unlock();
    this.audio.playReload();
    this.addPopup(new THREE.Vector3(0, 5.2, -4), 'RELOADED 100%', '#4ade80');
    this.pushHud(true);
  }

  /** Two Fingers (Victory ✌️) or Key V/Q: mode-specific tactical action. */
  public triggerSecondaryAction(): void {
    if (this.gameState !== 'PLAYING') return;
    if (this.gameMode === 'canyon') {
      this.toggleWeapon();
    } else if (this.gameMode === 'outrun') {
      if (this.driftCutCooldown > 0) return;
      this.driftCutCooldown = 0.55;
      const pushDir = this.input.aimX >= 0 ? -0.58 : 0.58;
      this.input.aimX = Math.max(-0.92, Math.min(0.92, this.input.aimX + pushDir));
      this.vehicleSuspension.roll += pushDir * 0.25;
      this.jolt.spawnDebrisBurst(
        new THREE.Vector3(this.carX, 0.5, 1.8),
        new THREE.Vector3(-Math.sign(pushDir) * 1.4, 0.5, 1),
        16,
        '#facc15',
        4,
        0.24
      );
      this.audio.unlock();
      this.audio.playShuriken();
      this.addPopup(new THREE.Vector3(this.carX, 2.8, 0), 'DRIFT CUT!', '#facc15');
    } else {
      // Titan Mech Arena: Two Fingers switches weapons (1–6)
      this.toggleWeapon();
    }
  }

  /** Voice command shortcut for Tactical Slow-Mo / Thermal Vision (Four Fingers 🖖). */
  public triggerSlowMoVoice(): void {
    if (this.gameState !== 'PLAYING') return;
    this.slowMoEnergy = Math.max(this.slowMoEnergy, 35);
    this.input.keySlowMo = true;
    window.setTimeout(() => {
      this.input.keySlowMo = false;
    }, 2200);
  }

  public useMedkit(): boolean {
    if (this.medkitCharges <= 0 || this.hp >= 100 || this.gameState !== 'PLAYING') {
      return false;
    }
    this.medkitCharges -= 1;
    this.hp = Math.min(100, this.hp + 35);
    this.healFlash = 0.85;
    this.audio.unlock();
    this.audio.playHeal();
    this.addPopup(new THREE.Vector3(0, 5.2, 0), '+35 HP HEALED', '#4ade80');
    this.pushHud(true);
    return true;
  }

  public setVoiceInfo(status: HudSnapshot['voiceStatus'], lastCmd = ''): void {
    this.voiceStatus = status;
    if (lastCmd) this.lastVoiceCommand = lastCmd;
    this.pushHud(true);
  }

  public triggerVoicePulseFire(): void {
    if (this.gameState !== 'PLAYING') return;
    if (this.gameMode === 'canyon' || this.gameMode === 'titan') this.fireWeapon();
    else {
      this.nitroActive = true;
      window.setTimeout(() => {
        this.nitroActive = false;
      }, 900);
    }
  }

  public triggerVoiceShield(): void {
    if (this.gameState !== 'PLAYING') return;
    this.shieldEnergy = Math.max(this.shieldEnergy, 30);
    this.input.keyShield = true;
    window.setTimeout(() => {
      this.input.keyShield = false;
    }, 1800);
  }

  public steerByVoice(dir: 'LEFT' | 'RIGHT'): void {
    const delta = dir === 'LEFT' ? -0.42 : 0.42;
    this.input.aimX = Math.max(-0.95, Math.min(0.95, this.input.aimX + delta));
  }

  public collectMedkitByVoice(): void {
    if (this.gameState !== 'PLAYING') return;
    // If a medkit exists in world, snap-collect it; otherwise consume slot
    const active = this.medkits.find((m) => m.active);
    if (active) {
      this.collectMedkit(active);
    } else {
      this.useMedkit();
    }
  }

  public openCalibration(): void {
    this.gameState = 'CALIBRATION';
    this.gesturePipeline.setAllowLaunch(true);
    this.launchHoldTime = 0;
    this.launchZoomProgress = -1;
    this.popups = [];
    this.lockBoxes = [];
    this.syncModeVisibility();
    this.pushHud(true);
  }

  public openHub(): void {
    this.gameState = 'HUB';
    this.gesturePipeline.setAllowLaunch(false);
    this.shieldActive = false;
    this.nitroActive = false;
    this.cloakActive = false;
    this.slowMoActive = false;
    this.thermalActive = false;
    this.slowMoEnergy = 100;
    this.reloadFlash = 0;
    this.prevSwitchGesture = false;
    this.prevMedkitGesture = false;
    this.prevReloadGesture = false;
    this.launchZoomProgress = -1;
    this.testShieldTimer = 0;
    this.audio.setShieldHum(false);
    this.audio.updateAmbient(false, 0, 1.0);
    this.clearActivePools();
    this.syncModeVisibility();
    this.pushHud(true);
  }

  public applyTheme(themeId: ThemeId, playSound = true): void {
    this.themeId = themeId;
    const t = THEME_PRESETS[themeId].three;
    this.fog.color.set(t.fogColor);
    this.fog.density = t.fogDensity;
    this.gridUniforms.uPrimaryColor.value.set(t.gridPrimary);
    this.gridUniforms.uSecondaryColor.value.set(t.gridSecondary);
    this.gridUniforms.uFloorColor.value.set(t.gridFloor);
    this.gridUniforms.uFogColor.value.set(t.fogColor);
    this.gridUniforms.uFogDensity.value = t.fogDensity;
    this.skyUniforms.uTopColor.value.set(t.skyTop);
    this.skyUniforms.uBottomColor.value.set(t.skyBottom);
    this.skyUniforms.uGlowColor.value.set(t.sunGlow);
    this.sunUniforms.uTopColor.value.set(t.sunTop);
    this.sunUniforms.uBottomColor.value.set(t.sunBottom);
    this.sunUniforms.uStriped.value = themeId === 'cosmic' ? 0.0 : 1.0;
    this.ambientLight.color.set(t.ambientColor);
    this.keyLight.color.set(t.keyLightColor);
    this.accentLight.color.set(t.accentLightColor);
    if (this.pillarsMesh) {
      // Keep solid opaque building material free of cyan/emissive tint across themes
      this.syncPillars(t.pillarEmissiveA, t.pillarEmissiveB);
    }
    this.canyonTerrain?.rebuildPalette(t.pillarBase, t.pillarEmissiveA, t.pillarEmissiveB);
    if (this.ringMat) this.ringMat.color.set(t.ringColor);
    if (this.dustMat) this.dustMat.color.set(t.dustColor);
    if (playSound) {
      this.audio.unlock();
      this.audio.playThemeSwitch();
    }
    this.pushHud(true);
  }

  public setInputMode(mode: InputMode): void {
    this.inputMode = mode;
    if (mode === 'mouse') {
      this.gesturePipeline.stop();
      this.activeGesture = 'NONE';
      this.trackerStatus = 'OFFLINE';
    }
    this.pushHud(true);
  }

  public async enableGestureMode(): Promise<TrackerEngineStatus> {
    this.inputMode = 'gesture';
    this.pushHud(true);
    const status = await this.gesturePipeline.start();
    this.trackerStatus = status;
    if (status === 'DENIED' || status === 'UNSUPPORTED') {
      this.inputMode = 'mouse';
    }
    this.pushHud(true);
    return status;
  }

  public setTrackerStatus(status: TrackerEngineStatus): void {
    this.trackerStatus = status;
    this.pushHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.pushHud(true);
  }

  public setTouchFire(firing: boolean): void {
    this.audio.unlock();
    this.input.touchFire = firing;
  }

  public setTouchShield(shield: boolean): void {
    this.audio.unlock();
    this.input.touchShield = shield;
  }

  public triggerTestLaser(): void {
    const now = performance.now();
    if (now - this.lastCalibShotMs < 180) return;
    this.lastCalibShotMs = now;
    this.audio.unlock();
    this.fireWeapon(true);
    this.spawnExplosion(this.aimWorldPoint, '#00f5ff', 24);
    this.spawnExplosion(this.aimWorldPoint, '#ff2a85', 14);
  }

  public triggerTestShieldFlash(): void {
    this.audio.unlock();
    if (this.testShieldTimer <= 0.15) this.shieldPulseRadius = 2.0;
    this.testShieldTimer = 1.1;
    this.audio.setShieldHum(true);
    this.pushHud(true);
  }

  public launchMissionWithZoom(): void {
    if (this.launchZoomProgress >= 0) return;
    this.audio.unlock();
    this.audio.playLockIn();
    this.gesturePipeline.setAllowLaunch(false);
    this.launchHoldTime = 0;
    this.launchZoomProgress = 0;
  }

  public launchNextLevel(): void {
    const nextTier = getNextLevelTier(this.levelTier);
    this.levelTier = nextTier;
    this.levelCurrent = nextTier;
    this.launchMissionWithZoom();
  }

  private clearActivePools(): void {
    for (const l of this.lasers) { l.active = false; l.mesh.visible = false; }
    for (const e of this.enemies) { e.active = false; e.mesh.visible = false; }
    for (const o of this.orbs) { o.active = false; o.mesh.visible = false; }
    for (const m of this.medkits) { m.active = false; m.mesh.visible = false; }
    for (const c of this.crates) { c.active = false; c.mesh.visible = false; }
    for (const r of this.roadObjects) { r.active = false; r.mesh.visible = false; }
    for (const g of this.guards) { g.active = false; g.mesh.visible = false; }
    if (this.outrunStartArch) this.outrunStartArch.visible = false;
    if (this.outrunFinishArch) this.outrunFinishArch.visible = false;
    this.outrunStartActive = false;
    this.outrunFinishActive = false;
    this.outrunFinishTriggered = false;
    this.outrunFinishTimer = 0;
    this.finishFlash = 0;
    this.jolt.clearDebris();
    this.popups = [];
    this.lockBoxes = [];
  }

  public startMission(): void {
    this.audio.unlock();
    this.playerProgress = loadPlayerProgress();
    this.launchZoomProgress = -1;
    this.testShieldTimer = 0;
    this.camera.fov = 66;
    this.camera.updateProjectionMatrix();
    this.gameState = 'PLAYING';
    this.gesturePipeline.setAllowLaunch(false);
    this.launchHoldTime = 0;

    this.missionTime = 0;
    this.levelCurrent = this.levelTier;
    this.mapIndex = 0;
    this.mapMorphPitch = 1.0;
    this.mapBanner = `ENTERING: ${MODE_MAPS[this.gameMode][0].name.toUpperCase()}`;
    this.mapBannerTimer = 2.6;
    this.score = 0;
    this.combo = 1;
    this.peakCombo = 1;
    this.comboTimer = 0;
    this.hp = 100;
    this.shieldEnergy = 100;
    this.weaponEnergy = 100;
    this.medkitCharges = 1;
    this.shieldActive = false;
    this.nitroActive = false;
    this.cloakActive = false;
    this.slowMoActive = false;
    this.thermalActive = false;
    this.slowMoEnergy = 100;
    this.reloadFlash = 0;
    this.prevSwitchGesture = false;
    this.prevMedkitGesture = false;
    this.prevReloadGesture = false;
    this.shieldPulseRadius = 0;
    this.zombiesKilled = 0;
    this.dronesKilled = 0;
    this.boostCellsCollected = 0;
    this.kills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.headshots = 0;
    this.damageFlash = 0;
    this.healFlash = 0;
    this.finishFlash = 0;
    this.hitMarker = 0;
    this.shakeIntensity = 0;
    this.spawnTimer = 0.5;
    this.medkitSpawnTimer = 8.0;
    this.carX = 0;
    this.shadowPos.set(0, 0.8, 4);
    this.hyperCarActive = this.levelTier >= 5;
    this.cyberBike.visible = !this.hyperCarActive;
    this.hyperCar.visible = this.hyperCarActive;
    this.upgradeBanner = null;
    this.upgradeBannerTimer = 0;
    this.outcome = null;

    this.clearActivePools();
    this.syncModeVisibility();

    // Reset Mode 2 Checkered Start & Finish Line Arches
    if (this.gameMode === 'outrun' && this.outrunStartArch && this.outrunFinishArch) {
      this.outrunStartArch.position.set(0, 0, -24);
      this.outrunStartArch.visible = true;
      this.outrunStartActive = true;
      this.outrunFinishArch.position.set(0, 0, -180);
      this.outrunFinishArch.visible = false;
      this.outrunFinishActive = false;
      this.outrunFinishTriggered = false;
      this.outrunFinishTimer = 0;
    }

    // Reset Mode 3 Cyber-Titan Boss Rush
    if (this.gameMode === 'titan') {
      const targets = getMissionTargets(this.levelTier);
      this.titanMaxHp = targets.bossHp;
      this.titanHp = targets.bossHp;
      this.titanPhase = 1;
      this.titanPosX = 0;
      this.titanBobPhase = 0;
      this.titanLaserCycle = 2.6;
      this.titanLaserState = 'idle';
      this.titanLaserTimer = 0;
      this.titanSweepAngle = 0;
      this.titanLaserHitCooldown = 0;
      this.titanLaserMat.opacity = 0;
      this.titanVisorMat.color.set('#ff1f4b');
      const coreColors = ['#ff2a85', '#facc15', '#00f5ff'];
      this.titanCores.forEach((core, idx) => {
        core.hp = targets.bossCoreHp;
        core.maxHp = targets.bossCoreHp;
        core.destroyed = false;
        core.hitFlash = 0;
        core.mesh.visible = true;
        core.ring.visible = true;
        core.mat.color.set(coreColors[idx]);
        core.mat.emissive.set(coreColors[idx]);
        core.mat.emissiveIntensity = 1.85;
        core.ringMat.color.set(coreColors[idx]);
      });
    }

    const initMap = MODE_MAPS[this.gameMode][0];
    this.syncPillars(initMap.pillarEmissiveA, initMap.pillarEmissiveB);
    this.pushHud(true);
  }

  public togglePause(): void {
    if (this.gameState === 'PLAYING') {
      this.gameState = 'PAUSED';
      this.audio.setShieldHum(false);
      this.audio.updateAmbient(false, 0, 1.0);
      this.pushHud(true);
    } else if (this.gameState === 'PAUSED') {
      this.audio.unlock();
      this.gameState = 'PLAYING';
      this.lastFrameMs = performance.now();
      this.pushHud(true);
    }
  }

  private bindEvents(): void {
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleResize(): void {
    if (!this.renderer || this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.postProcessing?.resize(width, height, pr);
  }

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.gameState === 'PLAYING') e.preventDefault();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.inputMode === 'gesture' && this.gesturePipeline.getLatestFrame().active) return;
    const rect = this.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.input.aimX = Math.max(-0.96, Math.min(0.96, ((e.clientX - rect.left) / rect.width) * 2 - 1));
    this.input.aimY = Math.max(-0.88, Math.min(0.82, ((e.clientY - rect.top) / rect.height) * 2 - 1));
  };

  private handlePointerDown = (e: PointerEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, [role="dialog"]')) return;
    this.audio.unlock();
    if (e.button === 2) this.input.mouseShield = true;
    else if (e.button === 0) this.input.mouseFire = true;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.button === 2) this.input.mouseShield = false;
    else this.input.mouseFire = false;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLButtonElement
    ) {
      return;
    }
    this.audio.unlock();

    if (e.code === 'KeyH') {
      this.useMedkit();
      return;
    }
    if (e.code === 'KeyR') {
      this.reloadWeapon();
      return;
    }
    if (e.code === 'KeyV' || (e.code === 'KeyQ' && this.gameState === 'PLAYING')) {
      this.triggerSecondaryAction();
      return;
    }
    if (this.gameState === 'PLAYING' && (this.gameMode === 'canyon' || this.gameMode === 'titan')) {
      const weapKeys: Record<string, WeaponId> = {
        Digit1: 'deagle',
        Digit2: 'sniper',
        Digit3: 'shotgun',
        Digit4: 'smg',
        Digit5: 'rifle',
        Digit6: 'emp_launcher',
      };
      if (e.code in weapKeys) {
        this.setWeapon(weapKeys[e.code]);
        return;
      }
    } else {
      if (e.code === 'Digit1') { this.applyTheme('cyberpunk', true); return; }
      if (e.code === 'Digit2') { this.applyTheme('synthwave', true); return; }
      if (e.code === 'Digit3') { this.applyTheme('cosmic', true); return; }
    }
    if (e.code === 'KeyM') { this.toggleMute(); return; }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.gameState === 'PLAYING' || this.gameState === 'PAUSED') {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }
    if (e.code === 'Enter' && (this.gameState === 'CALIBRATION' || this.gameState === 'GAME_OVER')) {
      e.preventDefault();
      if (this.gameState === 'GAME_OVER' && this.outcome?.victory) this.launchNextLevel();
      else this.launchMissionWithZoom();
      return;
    }

    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA': this.input.keyLeft = true; break;
      case 'ArrowRight':
      case 'KeyD': this.input.keyRight = true; break;
      case 'ArrowUp':
      case 'KeyW': this.input.keyUp = true; break;
      case 'ArrowDown':
      case 'KeyS': this.input.keyDown = true; break;
      case 'Space': e.preventDefault(); this.input.keyFire = true; break;
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'KeyE': this.input.keyShield = true; break;
      case 'KeyT':
      case 'KeyF': this.input.keySlowMo = true; break;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA': this.input.keyLeft = false; break;
      case 'ArrowRight':
      case 'KeyD': this.input.keyRight = false; break;
      case 'ArrowUp':
      case 'KeyW': this.input.keyUp = false; break;
      case 'ArrowDown':
      case 'KeyS': this.input.keyDown = false; break;
      case 'Space': this.input.keyFire = false; break;
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'KeyE': this.input.keyShield = false; break;
      case 'KeyT':
      case 'KeyF': this.input.keySlowMo = false; break;
    }
  };

  private handleVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.audio.setShieldHum(false);
      this.audio.updateAmbient(false, 0, 1.0);
      if (this.gameState === 'PLAYING') {
        this.gameState = 'PAUSED';
        this.pushHud(true);
      }
    } else {
      this.lastFrameMs = performance.now();
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.webglError = 'WebGL context lost. Reload or switch to Mouse Mode.';
    this.pushHud(true);
  };

  private handleContextRestored = (): void => {
    this.webglError = null;
    this.pushHud(true);
  };

  private projectToScreenPct(world: THREE.Vector3): { xPct: number; yPct: number; visible: boolean } {
    this.projVec.copy(world).project(this.camera);
    const visible = this.projVec.z >= -1 && this.projVec.z <= 1;
    return {
      xPct: (this.projVec.x * 0.5 + 0.5) * 100,
      yPct: (-this.projVec.y * 0.5 + 0.5) * 100,
      visible,
    };
  }

  private addPopup(worldPos: THREE.Vector3, text: string, color: string): void {
    const p = this.projectToScreenPct(worldPos);
    this.popups.push({
      id: this.popupSeq++,
      xPct: Math.max(10, Math.min(90, p.xPct)),
      yPct: Math.max(14, Math.min(78, p.yPct)),
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
    if (this.popups.length > 10) this.popups.shift();
  }

  private spawnMedkit(pos?: THREE.Vector3): void {
    const mk = this.medkits.find((m) => !m.active);
    if (!mk) return;
    mk.active = true;
    if (pos) {
      mk.pos.copy(pos);
      this.jolt.spawnBounceDrop(pos, '#4ade80');
    } else if (this.gameMode === 'outrun') {
      mk.pos.set(LANES[Math.floor(Math.random() * LANES.length)], 1.6, -150);
    } else if (this.gameMode === 'titan') {
      mk.pos.set((Math.random() - 0.5) * 18, 3.6 + Math.random() * 4.0, -120);
    } else {
      mk.pos.set((Math.random() - 0.5) * 18, 3.2 + Math.random() * 4.5, -140);
    }
    mk.mesh.position.copy(mk.pos);
    mk.mesh.visible = true;
  }

  private collectMedkit(mk: MedkitEntity): void {
    mk.active = false;
    mk.mesh.visible = false;
    this.audio.unlock();
    this.audio.playHeal();
    this.healFlash = 0.85;
    if (this.hp < 100) {
      this.hp = Math.min(100, this.hp + 35);
      this.addPopup(mk.pos, '+35 HP MEDKIT', '#4ade80');
    } else if (this.medkitCharges < this.playerProgress.medkitCapacity) {
      this.medkitCharges += 1;
      this.addPopup(mk.pos, '+1 MEDKIT STORED', '#4ade80');
    } else {
      this.score = Math.min(Number.MAX_SAFE_INTEGER, this.score + 200);
      this.addPopup(mk.pos, 'HP FULL +200', '#4ade80');
    }
    this.pushHud(true);
  }

  private fireWeapon(isCalib = false): void {
    const activeW: WeaponId = isCalib ? 'deagle' : this.weapon;
    const spec = WEAPON_MAP[activeW];
    const side = this.nextShotSide;
    this.nextShotSide = side === -1 ? 1 : -1;

    const origin = new THREE.Vector3(
      activeW === 'sniper' || activeW === 'emp_launcher' ? 0 : side * 4.2,
      1.65,
      7.2
    );
    const baseDir = this.aimWorldPoint.clone().sub(origin).normalize();

    // Multi-pellet spread for Neon Shotgun (7 pellets) or single bolt/sphere
    for (let p = 0; p < spec.pellets; p++) {
      const bolt = this.lasers.find((l) => !l.active);
      if (!bolt) break;
      const dir = baseDir.clone();
      if (spec.spreadRad > 0) {
        dir.x += (Math.random() - 0.5) * spec.spreadRad * 2;
        dir.y += (Math.random() - 0.5) * spec.spreadRad * 2;
        dir.normalize();
      }

      bolt.active = true;
      bolt.side = side;
      bolt.weapon = activeW;
      bolt.life = activeW === 'shotgun' ? 0.55 : activeW === 'sniper' ? 0.9 : 1.6;
      bolt.mesh.geometry = activeW === 'emp_launcher' ? this.empSphereGeo : this.boltGeo;
      bolt.mesh.position.copy(origin);
      const mat =
        activeW === 'sniper'
          ? this.laserMatSniper
          : side < 0
            ? this.laserMatLeft
            : this.laserMatRight;
      mat.color.set(spec.beamColor);
      bolt.mesh.material = mat;
      bolt.mesh.scale.set(
        activeW === 'sniper' ? 1.5 : activeW === 'emp_launcher' ? 1.35 : 1,
        activeW === 'sniper' ? 1.5 : activeW === 'emp_launcher' ? 1.35 : 1,
        activeW === 'sniper' ? 4.8 : activeW === 'emp_launcher' ? 1.35 : 1
      );
      bolt.mesh.lookAt(origin.clone().add(dir));
      bolt.mesh.visible = true;
      bolt.vel.copy(dir).multiplyScalar(spec.projectileSpeed);
    }

    if (!isCalib) {
      this.shotsFired += 1;
      this.weaponEnergy = Math.max(0, this.weaponEnergy - spec.energyCost);
      this.shakeIntensity = Math.min(0.6, this.shakeIntensity + spec.shakeKick);
    }
    this.recoilPulse += 1;

    if (activeW === 'sniper') this.audio.playSniper();
    else if (activeW === 'shotgun') this.audio.playShotgun();
    else if (activeW === 'smg') this.audio.playSmg();
    else if (activeW === 'rifle') this.audio.playRifle();
    else if (activeW === 'emp_launcher') this.audio.playEmpLauncher();
    else this.audio.playDeagle();
  }

  private spawnCanyonEnemy(diff: ReturnType<typeof computeDifficulty>): void {
    const pool = this.enemies.filter((e) => !e.active);
    if (pool.length === 0) return;

    const wantZombie = Math.random() < 0.65;
    const entity =
      pool.find((e) => (wantZombie ? e.kind === 'zombie' : e.kind === 'drone')) ?? pool[0];
    entity.active = true;
    entity.hp = entity.kind === 'zombie' ? 2 : 1;
    entity.hitFlash = 0;
    entity.baseX = (Math.random() - 0.5) * (CANYON_WIDTH - 10);
    entity.baseY = entity.kind === 'zombie' ? 2.1 : 5.2 + Math.random() * 4.5;
    entity.phase = Math.random() * Math.PI * 2;
    entity.speed = (entity.kind === 'zombie' ? 19 : 28) * diff.speedMultiplier;
    entity.fireCooldown = 1.6 / Math.max(0.3, diff.enemyFireRate);
    entity.pos.set(entity.baseX, entity.baseY, -155 - Math.random() * 26);
    entity.mesh.position.copy(entity.pos);
    entity.mesh.visible = true;
  }

  private spawnEnemyOrb(origin: THREE.Vector3, diff: ReturnType<typeof computeDifficulty>): void {
    const orb = this.orbs.find((o) => !o.active);
    if (!orb) return;
    orb.active = true;
    orb.pos.copy(origin);
    orb.mesh.position.copy(origin);
    orb.mesh.visible = true;
    const target = new THREE.Vector3(this.camera.position.x * 0.4, 4.2, 10);
    orb.vel.copy(target).sub(origin).normalize().multiplyScalar(30 * diff.speedMultiplier);
  }

  private spawnRoadWave(diff: ReturnType<typeof computeDifficulty>): void {
    const used = new Set<number>();
    const count = Math.min(4, diff.obstacleDensity + (Math.random() < 0.45 ? 1 : 0));
    for (let k = 0; k < count; k++) {
      const obj = this.roadObjects.find((r) => !r.active && !r.isBoost);
      if (!obj) break;
      const laneIdx = Math.floor(Math.random() * LANES.length);
      if (used.has(laneIdx)) continue;
      used.add(laneIdx);
      obj.active = true;
      obj.passed = false;
      obj.laneX = LANES[laneIdx];
      obj.z = -165 - Math.random() * 14;
      obj.mesh.position.set(obj.laneX, 0, obj.z);
      obj.mesh.visible = true;
    }

    const pad = this.roadObjects.find((r) => !r.active && r.isBoost);
    if (pad) {
      const openIdx = [0, 1, 2, 3].find((i) => !used.has(i));
      if (openIdx !== undefined) {
        pad.active = true;
        pad.passed = false;
        pad.laneX = LANES[openIdx];
        pad.z = -160;
        pad.mesh.position.set(pad.laneX, 0, pad.z);
        pad.mesh.visible = true;
      }
    }
  }

  private spawnExplosion(origin: THREE.Vector3, colorHex: string, count = 24): void {
    const baseColor = new THREE.Color(colorHex);
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.pos.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 8 + Math.random() * 26;
      p.vel.set(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.cos(phi) * spd,
        Math.sin(phi) * Math.sin(theta) * spd + 12
      );
      p.maxLife = 0.35 + Math.random() * 0.42;
      p.life = p.maxLife;
      p.color.copy(baseColor).offsetHSL(Math.random() * 0.08 - 0.04, 0, 0.08);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private triggerEmpPulse(): void {
    this.shieldPulseRadius = 2.0;
    for (const enemy of this.enemies) {
      if (!enemy.active || enemy.pos.z <= -48) continue;
      this.spawnExplosion(enemy.pos, '#38bdf8', 18);
      this.awardKill(enemy.pos, enemy.kind === 'zombie' ? 140 : 180, 0.9);
      if (enemy.kind === 'zombie') this.zombiesKilled += 1;
      else this.dronesKilled += 1;
      enemy.active = false;
      enemy.mesh.visible = false;
    }
    for (const orb of this.orbs) {
      if (!orb.active || orb.pos.z <= -62) continue;
      this.spawnExplosion(orb.pos, '#38bdf8', 12);
      this.addPopup(orb.pos, 'BLOCKED +100', '#38bdf8');
      this.score = Math.min(Number.MAX_SAFE_INTEGER, this.score + 100 * this.combo);
      orb.active = false;
      orb.mesh.visible = false;
    }
  }

  private awardKill(pos: THREE.Vector3, basePts: number, boomScale = 1, label?: string): void {
    const diff = computeDifficulty(this.levelTier, this.missionTime);
    this.kills += 1;
    this.shotsHit += 1;
    this.combo = Math.min(16, this.combo + 1);
    if (this.combo > this.peakCombo) this.peakCombo = this.combo;
    this.comboTimer = 1.0;
    const gained = basePts * this.combo * Math.min(5, Math.ceil(diff.scoreMultiplier / 2));
    this.score = Math.min(Number.MAX_SAFE_INTEGER, this.score + (Number.isFinite(gained) ? gained : basePts));
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveBestScore(this.gameMode, this.levelTier, this.bestScore);
    }
    this.addPopup(
      pos,
      label ?? `+${basePts} / x${this.combo}`,
      label?.includes('HEADSHOT') || label?.includes('STEALTH')
        ? '#facc15'
        : this.combo >= 4
          ? '#ff2a85'
          : '#00f5ff'
    );
    this.shieldEnergy = Math.min(100, this.shieldEnergy + 6);
    this.hitMarker = 1.0;
    this.shakeIntensity = Math.min(0.45, this.shakeIntensity + 0.14);
    this.audio.playExplosion(boomScale);
  }

  private takeDamage(amount: number, pos: THREE.Vector3): boolean {
    this.hp = Math.max(0, this.hp - amount);
    this.combo = 1;
    this.comboTimer = 0;
    this.damageFlash = 0.8;
    this.shakeIntensity = 0.55;
    this.audio.playDamage();
    this.spawnExplosion(pos, '#ff3b5c', 18);
    if (this.hp <= 0) {
      this.finishMission(false);
      return true;
    }
    return false;
  }

  private computeObjectives(): { items: ObjectiveItem[]; progress: number; done: boolean } {
    const t = getMissionTargets(this.levelTier);
    if (this.gameMode === 'canyon') {
      const zCur = Math.min(t.zombieTarget, this.zombiesKilled);
      const dCur = Math.min(t.droneTarget, this.dronesKilled);
      const prog = (zCur / t.zombieTarget + dCur / t.droneTarget) * 0.5;
      return {
        items: [
          { label: 'Eliminate Cyber-Zombies', current: zCur, target: t.zombieTarget, done: zCur >= t.zombieTarget },
          { label: 'Destroy Rogue Drones', current: dCur, target: t.droneTarget, done: dCur >= t.droneTarget },
        ],
        progress: Math.min(1, prog),
        done: zCur >= t.zombieTarget && dCur >= t.droneTarget,
      };
    }
    if (this.gameMode === 'outrun') {
      const sCur = Math.min(t.surviveSec, Math.floor(this.missionTime));
      const bCur = Math.min(t.boostCellTarget, this.boostCellsCollected);
      const prog = Math.min(1, sCur / Math.max(1, t.surviveSec));
      return {
        items: [
          { label: 'Reach Finish Line', current: Math.round(prog * 100), target: 100, done: this.outrunFinishTriggered },
          { label: 'Boost Cells (Bonus)', current: bCur, target: t.boostCellTarget, done: bCur >= t.boostCellTarget },
        ],
        progress: prog,
        done: false, // Crossing the 3D Checkered Finish Line Arch triggers victory!
      };
    }
    const destroyedCores = this.titanCores.filter((c) => c.destroyed).length;
    const bossDone = this.titanHp <= 0 && destroyedCores >= 3;
    const bossProg = Math.max(0, Math.min(1, 1 - this.titanHp / Math.max(1, this.titanMaxHp)));
    return {
      items: [
        { label: 'Destroy Titan Cores', current: destroyedCores, target: 3, done: destroyedCores >= 3 },
        { label: 'Defeat Cyber-Titan', current: Math.round(bossProg * 100), target: 100, done: bossDone },
      ],
      progress: bossProg,
      done: bossDone,
    };
  }

  private finishMission(victory: boolean): void {
    this.gameState = 'GAME_OVER';
    this.shieldActive = false;
    this.nitroActive = false;
    this.cloakActive = false;
    this.slowMoActive = false;
    this.thermalActive = false;
    this.slowMoEnergy = 100;
    this.reloadFlash = 0;
    this.prevSwitchGesture = false;
    this.prevMedkitGesture = false;
    this.prevReloadGesture = false;
    this.audio.setShieldHum(false);
    this.audio.updateAmbient(false, 0, 1.0);
    this.gesturePipeline.setAllowLaunch(true);
    this.launchHoldTime = 0;
    this.syncModeVisibility();

    const accuracy =
      this.gameMode === 'canyon' || this.gameMode === 'titan'
        ? this.shotsFired > 0
          ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100))
          : 0
        : Math.min(100, Math.round(this.hp));

    let stars: 0 | 1 | 2 | 3 = 0;
    if (victory) {
      stars = 1;
      if (this.hp >= 45 || accuracy >= 50) stars = 2;
      if (this.hp >= 75 && (accuracy >= 65 || this.missionTime <= 60)) stars = 3;
      this.score = Math.min(Number.MAX_SAFE_INTEGER, this.score + Math.round(this.hp * 15));
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.saveBestScore(this.gameMode, this.levelTier, this.bestScore);
      }
      this.audio.playVictory();
    } else {
      this.audio.playGameOver();
    }

    const rewardRes = grantMissionRewards(this.gameMode, victory, stars, this.score);
    this.playerProgress = rewardRes.updated;

    this.outcome = {
      victory,
      gameMode: this.gameMode,
      levelStart: this.levelTier,
      levelReached: this.levelCurrent,
      nextLevelTier: getNextLevelTier(this.levelTier),
      score: this.score,
      bestScore: this.bestScore,
      peakCombo: this.peakCombo,
      kills: this.kills,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      headshots: this.headshots,
      accuracy,
      timeSeconds: Math.round(this.missionTime),
      remainingHp: Math.round(this.hp),
      stars,
      rewards: {
        xpEarned: rewardRes.xpEarned,
        coinsEarned: rewardRes.coinsEarned,
        newUnlock: rewardRes.newUnlock,
      },
    };
    this.pushHud(true);
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.fpsSamples += 1;
    this.fpsWindowMs += rawDt * 1000;
    if (this.fpsWindowMs >= 500) {
      this.currentFps = Math.round((this.fpsSamples * 1000) / this.fpsWindowMs);
      this.fpsSamples = 0;
      this.fpsWindowMs = 0;
    }

    if (this.gameState !== 'PAUSED') {
      const timeScale = this.outrunFinishTriggered ? 0.25 : this.slowMoActive ? 0.38 : 1.0;
      this.update(dt * timeScale, nowMs);
      this.jolt.step(dt * timeScale);
    }
    this.postProcessing?.updateFx({
      chromatic: Math.min(1, this.shakeIntensity * 1.8 + (this.nitroActive ? 0.32 : 0) + (this.slowMoActive ? 0.25 : 0)),
      hitFlash: this.damageFlash,
      healFlash: this.healFlash,
      slowMo: this.slowMoActive ? 0.85 : 0,
      thermal: this.thermalActive ? 1.0 : 0,
      time: this.elapsedTotal,
    });
    if (this.postProcessing) {
      this.postProcessing.render();
    } else if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
    }
    if (nowMs - this.lastHudPushMs > 60) {
      this.pushHud(false);
      this.lastHudPushMs = nowMs;
    }
  };

  private update(dt: number, nowMs: number): void {
    this.elapsedTotal += dt;
    const theme = THEME_PRESETS[this.themeId].three;

    applyKeyboardAim(this.input, dt);
    if (this.inputMode === 'gesture') {
      const gFrame = this.gesturePipeline.tick(nowMs, theme.gridPrimary, theme.gridSecondary);
      this.activeGesture = gFrame.gesture;

      // Consume Open Palm Left/Right swipes in HUB menu
      if (this.gameState === 'HUB') {
        const swipe = this.gesturePipeline.consumeSwipe();
        if (swipe) this.callbacks.onMenuSwipe?.(swipe);
      }

      if (gFrame.active) {
        this.input.aimX = gFrame.aimX;
        this.input.aimY = gFrame.aimY;
        if (this.gameState === 'PLAYING') {
          this.input.firing =
            gFrame.gesture === 'FIRE' || this.input.keyFire || this.input.mouseFire || this.input.touchFire;
          this.input.shield =
            gFrame.gesture === 'SHIELD' || this.input.keyShield || this.input.mouseShield || this.input.touchShield;
          this.input.slowMo = gFrame.gesture === 'SLOWMO' || this.input.keySlowMo;

          // Edge-triggered gestures: Victory (✌️), Three Fingers (🤟), Fist Reload (✊)
          const isSwitch = gFrame.gesture === 'SWITCH';
          if (isSwitch && !this.prevSwitchGesture) this.triggerSecondaryAction();
          this.prevSwitchGesture = isSwitch;

          const isMedkit = gFrame.gesture === 'MEDKIT';
          if (isMedkit && !this.prevMedkitGesture) this.useMedkit();
          this.prevMedkitGesture = isMedkit;

          const isReload = gFrame.gesture === 'LAUNCH';
          if (isReload && !this.prevReloadGesture) this.reloadWeapon();
          this.prevReloadGesture = isReload;
        }
        if (this.gameState === 'CALIBRATION' && this.launchZoomProgress < 0) {
          this.callbacks.onCalibrationGesture?.(
            gFrame.gesture,
            this.input.aimX,
            this.input.aimY,
            gFrame.gesture === 'FIRE' || this.input.keyFire || this.input.mouseFire,
            gFrame.gesture === 'SHIELD' || this.input.keyShield || this.input.mouseShield,
            true
          );
        }
        if (this.gameState === 'GAME_OVER' && gFrame.gesture === 'LAUNCH') {
          this.launchHoldTime += dt;
          if (this.launchHoldTime >= FIST_HOLD_SEC) {
            if (this.outcome?.victory) this.launchNextLevel();
            else this.launchMissionWithZoom();
            return;
          }
        } else if (this.gameState !== 'CALIBRATION') {
          this.launchHoldTime = Math.max(0, this.launchHoldTime - dt * 1.6);
        }
      } else {
        this.launchHoldTime = Math.max(0, this.launchHoldTime - dt * 1.6);
      }
    } else {
      this.activeGesture = 'NONE';
      this.launchHoldTime = 0;
    }

    if (this.gameState === 'CALIBRATION' && this.launchZoomProgress < 0 && this.inputMode === 'mouse') {
      this.callbacks.onCalibrationGesture?.(
        'NONE',
        this.input.aimX,
        this.input.aimY,
        this.input.firing,
        this.input.shield,
        false
      );
    }

    if (this.launchZoomProgress >= 0) {
      this.launchZoomProgress = Math.min(1, this.launchZoomProgress + dt * 1.45);
      const ease = 1 - Math.pow(1 - this.launchZoomProgress, 3);
      this.camera.fov = 66 + Math.sin(ease * Math.PI) * 26;
      this.camera.updateProjectionMatrix();
      this.scroll += (95 + ease * 85) * dt;
      if (this.launchZoomProgress >= 1) {
        this.startMission();
        return;
      }
    }

    if (this.gameState !== 'PLAYING' && this.testShieldTimer > 0) {
      this.testShieldTimer = Math.max(0, this.testShieldTimer - dt);
      this.shieldActive = this.testShieldTimer > 0;
      if (!this.shieldActive) this.audio.setShieldHum(false);
    }

    if (this.mapBannerTimer > 0) {
      this.mapBannerTimer = Math.max(0, this.mapBannerTimer - dt);
      if (this.mapBannerTimer === 0) this.mapBanner = null;
    }
    if (this.upgradeBannerTimer > 0) {
      this.upgradeBannerTimer = Math.max(0, this.upgradeBannerTimer - dt);
      if (this.upgradeBannerTimer === 0) this.upgradeBanner = null;
    }

    const isPlaying = this.gameState === 'PLAYING';
    const diff = computeDifficulty(this.levelTier, this.missionTime);
    if (isPlaying) this.levelCurrent = diff.effectiveLevel;

    // Cinematic Outrun upgrade at Level 5+
    if (isPlaying && this.gameMode === 'outrun' && !this.hyperCarActive && this.levelCurrent >= 5) {
      this.hyperCarActive = true;
      this.cyberBike.visible = false;
      this.hyperCar.visible = true;
      this.upgradeBanner = 'UPGRADED: NEON HYPER-CAR';
      this.upgradeBannerTimer = 2.8;
      this.spawnExplosion(this.hyperCar.position.clone().add(new THREE.Vector3(0, 1, 0)), '#00f5ff', 32);
      this.audio.playUpgrade();
    }

    const nitroScale = this.gameMode === 'outrun' && this.nitroActive ? 1.55 : 1.0;
    const brakeScale = this.gameMode === 'outrun' && this.shieldActive ? 0.62 : 1.0;
    const slowVictory = this.gameState === 'GAME_OVER' && this.outcome?.victory ? 0.25 : 1.0;

    const forwardSpeed = this.reducedMotion
      ? isPlaying ? 24 * nitroScale * brakeScale : 10
      : isPlaying
        ? (this.gameMode === 'titan' ? 12 : 38 * diff.speedMultiplier) * nitroScale * brakeScale
        : 18 * slowVictory;

    this.speedKmh = Math.round(
      diff.speedKmhBase * (this.hyperCarActive ? 1.28 : 1.0) * nitroScale * brakeScale
    );
    this.scroll += forwardSpeed * dt;
    this.canyonTerrain?.updateScroll(forwardSpeed * dt, TUNNEL_LENGTH);
    this.driftCutCooldown = Math.max(0, this.driftCutCooldown - dt);
    this.reloadFlash = Math.max(0, this.reloadFlash - dt * 2.4);

    // Tactical Slow-Mo (Bullet Time across all 3 modes!)
    const wantSlow = isPlaying && this.input.slowMo && this.slowMoEnergy > (this.slowMoActive ? 2 : 18);
    if (wantSlow && !this.slowMoActive) {
      this.audio.playSlowMo();
    }
    this.slowMoActive = wantSlow;
    this.thermalActive = false;
    if (wantSlow) this.slowMoEnergy = Math.max(0, this.slowMoEnergy - 22 * dt);
    else this.slowMoEnergy = Math.min(100, this.slowMoEnergy + 14 * dt);

    // Animate rain-streak particles (heavier in Rain Tunnel / Bio-Hazard zones)
    if (this.rainPoints && this.rainPositions) {
      const rAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const rMat = this.rainPoints.material as THREE.PointsMaterial;
      const mapNameLower = MODE_MAPS[this.gameMode][this.mapIndex].name.toLowerCase();
      const rainy = mapNameLower.includes('rain') || mapNameLower.includes('bio') || this.themeId === 'cyberpunk';
      rMat.opacity = rainy ? 0.45 : 0.14;
      const count = this.rainPositions.length / 3;
      for (let i = 0; i < count; i++) {
        let ry = this.rainPositions[i * 3 + 1] - (rainy ? 34 : 18) * dt;
        let rz = this.rainPositions[i * 3 + 2] + forwardSpeed * 0.55 * dt;
        if (ry < 0) ry = 28;
        if (rz > 18) rz = -130;
        this.rainPositions[i * 3 + 1] = ry;
        this.rainPositions[i * 3 + 2] = rz;
      }
      rAttr.needsUpdate = true;
    }

    this.gridUniforms.uScroll.value = this.scroll;
    this.gridUniforms.uTime.value = this.elapsedTotal;
    this.skyUniforms.uTime.value = this.elapsedTotal;
    this.sunUniforms.uTime.value = this.elapsedTotal;

    for (const p of this.pillarData) {
      p.z += forwardSpeed * dt;
      if (p.z > 24) p.z -= TUNNEL_LENGTH;
    }

    // Scroll real Kenney Industrial City skyline
    for (const item of this.kenneySkyline) {
      item.z += forwardSpeed * dt;
      if (item.z > 26) item.z -= TUNNEL_LENGTH;
      item.group.position.z = item.z;
    }

    // Scroll the main 4-lane London Circuit road texture smoothly without stretching
    if (this.londonTex) {
      this.londonTex.offset.y = (this.scroll / 32) % 1;
    }

    // Scroll solid damaged brick 3D building boxes along both sides across all 3 game modes
    for (const item of this.canyonFacadeItems) {
      item.z += forwardSpeed * dt;
      if (item.z > 30) item.z -= TUNNEL_LENGTH;
      item.group.position.z = item.z;
    }

    // Scroll 4-lane Kenney road tiles & concrete side barriers seamlessly
    const roadLoopSpan = 12 * 22;
    for (const tile of this.kenneyRoadTiles) {
      tile.position.z += forwardSpeed * dt;
      if (tile.position.z > 32) tile.position.z -= roadLoopSpan;
    }
    for (const wall of this.kenneyBarrierTiles) {
      wall.position.z += forwardSpeed * dt;
      if (wall.position.z > 32) wall.position.z -= roadLoopSpan;
    }

    // Spin wheels smoothly on Kenney race cars proportional to road speed
    const wheelSpin = forwardSpeed * dt * 0.72;
    for (const w of this.starterWheels) w.rotation.x += wheelSpin;
    for (const w of this.hyperWheels) w.rotation.x += wheelSpin * 1.18;
    if (isPlaying) {
      const obj = this.computeObjectives();
      const targetMapIdx = obj.progress >= 0.66 ? 2 : obj.progress >= 0.33 ? 1 : 0;
      const maps = MODE_MAPS[this.gameMode];
      if (targetMapIdx !== this.mapIndex) {
        this.mapIndex = targetMapIdx;
        this.mapBanner = `ENTERING: ${maps[targetMapIdx].name.toUpperCase()}`;
        this.mapBannerTimer = 2.8;
        this.audio.playMapMorph();
        this.syncPillars(maps[targetMapIdx].pillarEmissiveA, maps[targetMapIdx].pillarEmissiveB);
        this.canyonTerrain?.rebuildPalette(
          maps[targetMapIdx].pillarBase,
          maps[targetMapIdx].pillarEmissiveA,
          maps[targetMapIdx].pillarEmissiveB
        );
        this.syncModeVisibility();
      }
      this.lerpMapColors(maps[this.mapIndex], Math.min(1, dt * 1.4));
    } else {
      this.syncPillars(
        THEME_PRESETS[this.themeId].three.pillarEmissiveA,
        THEME_PRESETS[this.themeId].three.pillarEmissiveB
      );
    }

    for (const arch of this.ringsGroup) {
      arch.position.z += forwardSpeed * dt;
      if (arch.position.z > 20) arch.position.z -= TUNNEL_LENGTH;
    }

    const dustAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < DUST_COUNT; i++) {
      let z = this.dustPositions[i * 3 + 2] + forwardSpeed * this.dustSpeeds[i] * dt * 1.35;
      if (z > 18) {
        z = -TUNNEL_LENGTH + Math.random() * 20;
        this.dustPositions[i * 3] = (Math.random() - 0.5) * 90;
        this.dustPositions[i * 3 + 1] = 1.2 + Math.random() * 44;
      }
      this.dustPositions[i * 3 + 2] = z;
    }
    dustAttr.needsUpdate = true;

    this.aimNdc.set(this.input.aimX, -this.input.aimY);
    this.raycaster.setFromCamera(this.aimNdc, this.camera);
    this.raycaster.ray.at(68, this.aimWorldPoint);

    // Camera zoom for Sniper Scope in Canyon Strike
    const scopeZoom = isPlaying && this.gameMode === 'canyon' && this.weapon === 'sniper';
    const desiredFov =
      this.launchZoomProgress >= 0
        ? this.camera.fov
        : scopeZoom
          ? 38
          : this.gameMode === 'outrun' && this.nitroActive
            ? 78
            : 66;
    if (this.launchZoomProgress < 0) {
      this.camera.fov += (desiredFov - this.camera.fov) * Math.min(1, dt * 10);
      this.camera.updateProjectionMatrix();
    }

    const targetCamX =
      this.gameMode === 'outrun'
        ? this.carX * 0.42
        : this.input.aimX * (this.reducedMotion ? 0.9 : 2.3);
    const targetCamY =
      this.gameMode === 'outrun'
        ? 6.1
        : this.gameMode === 'titan'
          ? 6.8 - this.input.aimY * (this.reducedMotion ? 0.45 : 1.0)
          : 5.2 - this.input.aimY * (this.reducedMotion ? 0.45 : 1.2);
    const targetCamZ =
      this.launchZoomProgress >= 0
        ? 12 - Math.sin(this.launchZoomProgress * Math.PI) * 7.5
        : this.gameMode === 'titan'
          ? 14
          : 12;

    this.camera.position.z += (targetCamZ - this.camera.position.z) * Math.min(1, dt * 8);
    this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, dt * 6);
    this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, dt * 6);
    if (!this.reducedMotion && this.shakeIntensity > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.9);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(
      this.gameMode === 'outrun'
        ? this.carX * 0.22
        : this.gameMode === 'titan'
          ? this.titanPosX * 0.35 + this.input.aimX * 3.0
          : this.input.aimX * (scopeZoom ? 8 : 3.8),
      this.gameMode === 'titan'
        ? 11.2 - this.input.aimY * 2.6
        : 4.0 - (this.gameMode === 'canyon' ? this.input.aimY * (scopeZoom ? 6 : 2.8) : 0),
      this.gameMode === 'titan' ? -44 : -62
    );

    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.healFlash = Math.max(0, this.healFlash - dt * 1.8);
    this.hitMarker = Math.max(0, this.hitMarker - dt * 4.5);
    this.targetLocked = false;
    this.lockBoxes = [];

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pp = this.popups[i];
      pp.life -= dt;
      pp.yPct -= dt * 13;
      if (pp.life <= 0) this.popups.splice(i, 1);
    }

    if (isPlaying) {
      this.missionTime += dt;
      this.audio.updateAmbient(true, Math.min(1, this.missionTime / 60), this.mapMorphPitch);

      if (this.comboTimer > 0) {
        this.comboTimer = Math.max(0, this.comboTimer - dt * 0.24);
        if (this.comboTimer === 0) this.combo = 1;
      }

      // Rotating 3D Medkit spawner & collection (all modes!)
      this.medkitSpawnTimer -= dt;
      if (this.medkitSpawnTimer <= 0) {
        this.spawnMedkit();
        this.medkitSpawnTimer = 11 + Math.random() * 5;
      }
      for (const mk of this.medkits) {
        if (!mk.active) continue;
        mk.mesh.rotation.y += dt * 2.4;
        mk.mesh.rotation.x = Math.sin(this.elapsedTotal * 2) * 0.25;
        mk.pos.z += mk.speed * dt * (this.gameMode === 'outrun' ? 1.5 : 0.9);
        mk.mesh.position.copy(mk.pos);
        // Collection checks
        if (this.gameMode === 'canyon' || this.gameMode === 'titan') {
          const sp = this.projectToScreenPct(mk.pos);
          if (sp.visible && this.lockBoxes.length < 8) {
            this.lockBoxes.push({ id: mk.id, xPct: sp.xPct, yPct: sp.yPct, sizePx: 36, locked: false, kind: 'medkit' });
          }
          if (this.input.firing && this.raycaster.ray.distanceToPoint(mk.pos) < 3.6) {
            this.collectMedkit(mk);
          }
        } else if (this.gameMode === 'outrun') {
          if (mk.pos.z > -1.8 && mk.pos.z < 3.4 && Math.abs(this.carX - mk.pos.x) < 2.8) {
            this.collectMedkit(mk);
          }
        }
        if (mk.pos.z > 20) { mk.active = false; mk.mesh.visible = false; }
      }

      if (this.gameMode === 'canyon') this.updateCanyon(dt, forwardSpeed, diff);
      else if (this.gameMode === 'outrun') this.updateOutrun(dt, forwardSpeed, diff);
      else this.updateTitan(dt);

      const objState = this.computeObjectives();
      if (this.gameState === 'PLAYING' && objState.done) {
        this.finishMission(true);
        return;
      }
    } else {
      this.cyberBike.position.x = Math.sin(this.elapsedTotal * 0.9) * 3.8;
      this.hyperCar.position.x = Math.sin(this.elapsedTotal * 0.9) * 3.8;
      for (const bolt of this.lasers) {
        if (!bolt.active) continue;
        bolt.mesh.position.addScaledVector(bolt.vel, dt);
        bolt.life -= dt;
        if (bolt.life <= 0 || bolt.mesh.position.z < -200) {
          bolt.active = false;
          bolt.mesh.visible = false;
        }
      }
      this.audio.updateAmbient(false, 0, 1.0);
      if (this.testShieldTimer <= 0) this.audio.setShieldHum(false);
    }

    if (this.shieldPulseRadius > 0) {
      this.shieldPulseRadius += dt * 44;
      this.empDome.scale.setScalar(this.shieldPulseRadius);
      this.empDomeMat.opacity = Math.max(0, 0.78 * (1 - this.shieldPulseRadius / 28));
      if (this.shieldPulseRadius >= 28) { this.shieldPulseRadius = 0; this.empDomeMat.opacity = 0; }
    } else if (this.shieldActive) {
      this.empDome.scale.setScalar(9.5);
      this.empDomeMat.opacity = 0.25 + Math.sin(this.elapsedTotal * 6) * 0.06;
    } else {
      this.empDomeMat.opacity = 0;
    }

    const pPosAttr = this.particlePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const pColAttr = this.particlePoints.geometry.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; this.particlePositions[i * 3 + 1] = -999; continue; }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(0.95);
      const fade = p.life / p.maxLife;
      this.particlePositions[i * 3] = p.pos.x;
      this.particlePositions[i * 3 + 1] = p.pos.y;
      this.particlePositions[i * 3 + 2] = p.pos.z;
      this.tempColor.copy(p.color).multiplyScalar(fade);
      this.particleColors[i * 3] = this.tempColor.r;
      this.particleColors[i * 3 + 1] = this.tempColor.g;
      this.particleColors[i * 3 + 2] = this.tempColor.b;
    }
    pPosAttr.needsUpdate = true;
    pColAttr.needsUpdate = true;

    const calibShotFlash = nowMs - this.lastCalibShotMs < 140;
    this.callbacks.onReticleUpdate({
      nx: this.input.aimX,
      ny: this.input.aimY,
      firing:
        (isPlaying && this.gameMode === 'canyon' && this.input.firing && !this.shieldActive) ||
        calibShotFlash,
      shieldActive: this.shieldActive || this.cloakActive,
      targetLocked: this.targetLocked,
      hitMarker: this.hitMarker,
      lastShotSide: this.nextShotSide === -1 ? 1 : -1,
      recoilPulse: this.recoilPulse,
      weapon: this.weapon,
      scopeZoom,
    });
  }

  private updateCanyon(dt: number, forwardSpeed: number, diff: ReturnType<typeof computeDifficulty>): void {
    const wantShield = this.input.shield && this.shieldEnergy > (this.shieldActive ? 2 : 18);
    if (wantShield && !this.shieldActive) { this.shieldActive = true; this.triggerEmpPulse(); }
    else if (!wantShield) this.shieldActive = false;
    this.audio.setShieldHum(this.shieldActive);

    if (this.shieldActive) this.shieldEnergy = Math.max(0, this.shieldEnergy - 28 * dt);
    else this.shieldEnergy = Math.min(100, this.shieldEnergy + 12 * dt);

    const spec = WEAPON_MAP[this.weapon];
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.input.firing && !this.shieldActive && this.weaponEnergy >= spec.energyCost && this.fireCooldown <= 0) {
      this.fireWeapon(false);
      this.fireCooldown = spec.cooldownSec;
    } else {
      this.weaponEnergy = Math.min(100, this.weaponEnergy + (this.input.firing ? 10 : 30) * dt);
    }

    if (this.outrunFinishTriggered) {
      this.outrunFinishTimer += dt / 0.25; // real-time seconds during finish slow-mo
      this.finishFlash = Math.min(1, this.finishFlash + dt * 5);
      if (this.outrunFinishTimer >= 1.15) {
        this.outrunFinishTriggered = false;
        this.finishFlash = 0;
        this.finishMission(true);
      }
      return;
    }

    // Checkered Start Line Arch zooms past right after race launch
    if (this.outrunStartActive && this.outrunStartArch) {
      this.outrunStartArch.position.z += forwardSpeed * dt;
      if (this.outrunStartArch.position.z > 24) {
        this.outrunStartArch.visible = false;
        this.outrunStartActive = false;
      }
    }

    // Checkered Finish Line Arch appears and crosses cleanly at 100% Sector Progress
    const targets = getMissionTargets(this.levelTier);
    const sectorProgress = Math.min(1, this.missionTime / Math.max(1, targets.surviveSec));
    if (sectorProgress >= 0.78 && this.outrunFinishArch) {
      if (!this.outrunFinishActive) {
        this.outrunFinishActive = true;
        this.outrunFinishArch.visible = true;
        this.outrunFinishArch.position.set(0, 0, -170);
      }
      const normApproach = (sectorProgress - 0.78) / 0.22;
      const targetZ = -170 + normApproach * 172;
      this.outrunFinishArch.position.z += Math.max(forwardSpeed * dt, (targetZ - this.outrunFinishArch.position.z) * Math.min(1, dt * 6));
      if (this.outrunFinishArch.position.z >= 1.0 && !this.outrunFinishTriggered) {
        this.outrunFinishTriggered = true;
        this.outrunFinishTimer = 0;
        this.finishFlash = 0.92;
        this.audio.playVictory();
        this.addPopup(new THREE.Vector3(0, 6.2, -2), 'CHECKERED FLAG! FINISH!', '#facc15');
        this.spawnExplosion(new THREE.Vector3(0, 6.0, 0), '#facc15', 36);
        this.spawnExplosion(new THREE.Vector3(0, 6.0, 0), '#4ade80', 26);
        return;
      }
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnCanyonEnemy(diff);
      // Periodically spawn destructible neon cover crates
      const freeCrate = this.crates.find((c) => !c.active);
      if (freeCrate && Math.random() < 0.35) {
        freeCrate.active = true;
        freeCrate.hp = 1;
        freeCrate.pos.set((Math.random() - 0.5) * 20, 1.3, -135 - Math.random() * 20);
        freeCrate.mesh.position.copy(freeCrate.pos);
        freeCrate.mesh.visible = true;
      }
      this.spawnTimer = diff.spawnIntervalSec;
    }

    for (const crate of this.crates) {
      if (!crate.active) continue;
      crate.pos.z += forwardSpeed * 0.52 * dt;
      crate.mesh.position.copy(crate.pos);
      if (crate.pos.z > 14) { crate.active = false; crate.mesh.visible = false; continue; }
      const sp = this.projectToScreenPct(crate.pos);
      if (sp.visible && this.lockBoxes.length < 8) {
        this.lockBoxes.push({ id: crate.id, xPct: sp.xPct, yPct: sp.yPct, sizePx: 30, locked: false, kind: 'crate' });
      }
    }

    for (const bolt of this.lasers) {
      if (!bolt.active) continue;
      bolt.mesh.position.addScaledVector(bolt.vel, dt);
      bolt.life -= dt;
      if (bolt.life <= 0 || bolt.mesh.position.z < -200) {
        bolt.active = false; bolt.mesh.visible = false; continue;
      }

      const boltSpec = WEAPON_MAP[bolt.weapon];
      const shotDir = bolt.vel.clone().normalize();

      // Shatter destructible neon crates into physical Jolt debris!
      let hit = false;
      for (const crate of this.crates) {
        if (!crate.active) continue;
        if (bolt.mesh.position.distanceTo(crate.pos) < 2.2) {
          crate.active = false; crate.mesh.visible = false;
          bolt.active = false; bolt.mesh.visible = false;
          this.jolt.spawnDebrisBurst(crate.pos, shotDir, boltSpec.knockbackImpulse, '#00f5ff', 7, 0.55);
          this.audio.playExplosion(0.75);
          this.addPopup(crate.pos, 'CRATE +75', '#00f5ff');
          this.score = Math.min(Number.MAX_SAFE_INTEGER, this.score + 75);
          if (Math.random() < 0.48) this.spawnMedkit(crate.pos.clone().add(new THREE.Vector3(0, 1.2, 0)));
          hit = true; break;
        }
      }
      if (hit) continue;

      for (const orb of this.orbs) {
        if (!orb.active) continue;
        if (bolt.mesh.position.distanceTo(orb.pos) < 2.2) {
          bolt.active = false; bolt.mesh.visible = false;
          orb.active = false; orb.mesh.visible = false;
          this.spawnExplosion(orb.pos, '#38bdf8', 12);
          this.awardKill(orb.pos, 80, 0.5);
          hit = true; break;
        }
      }
      if (hit) continue;

      for (const enemy of this.enemies) {
        if (!enemy.active) continue;
        const headCenter = enemy.pos.clone().add(new THREE.Vector3(0, 1.55, 0));
        const isHeadshot = enemy.kind === 'zombie' && bolt.mesh.position.distanceTo(headCenter) < 1.35;
        const isBodyHit =
          bolt.mesh.position.distanceTo(enemy.pos) <
          enemy.radius + (bolt.weapon === 'sniper' || bolt.weapon === 'emp_launcher' ? 2.1 : 1.35);

        if (isHeadshot || isBodyHit) {
          bolt.active = false; bolt.mesh.visible = false;

          // EMP Rail Launcher triggers AoE physics blast across all nearby enemies!
          if (bolt.weapon === 'emp_launcher') {
            this.shieldPulseRadius = 2.0;
            this.jolt.applyRadialExplosion(enemy.pos, 26, 48);
            this.jolt.spawnDebrisBurst(enemy.pos, shotDir, 42, '#22d3ee', 10, 0.65);
            for (const other of this.enemies) {
              if (!other.active) continue;
              if (other.pos.distanceTo(enemy.pos) < 18) {
                if (other.kind === 'zombie') this.zombiesKilled += 1;
                else this.dronesKilled += 1;
                this.spawnExplosion(other.pos, '#22d3ee', 20);
                this.jolt.spawnDebrisBurst(other.pos, shotDir, 38, other.kind === 'zombie' ? '#4ade80' : '#ff2a85', 5, 0.62);
                this.awardKill(other.pos, 220, 1.2, 'EMP BLAST +220');
                other.active = false; other.mesh.visible = false;
              }
            }
            break;
          }

          enemy.hp -= isHeadshot ? 99 : boltSpec.damagePoints;
          enemy.hitFlash = 0.12;
          enemy.staggerTimer = 0.35;
          if (enemy.hp <= 0) {
            if (isHeadshot) this.headshots += 1;
            if (enemy.kind === 'zombie') this.zombiesKilled += 1;
            else this.dronesKilled += 1;
            this.spawnExplosion(enemy.pos, enemy.kind === 'zombie' ? '#4ade80' : '#ff2a85', 24);
            // Real Jolt knockback/collapse debris flying backward along weapon vector!
            this.jolt.spawnDebrisBurst(
              enemy.pos,
              shotDir,
              boltSpec.knockbackImpulse,
              enemy.kind === 'zombie' ? '#22c55e' : '#ff2a85',
              bolt.weapon === 'shotgun' ? 8 : 5,
              enemy.kind === 'zombie' ? 0.68 : 0.5
            );
            this.awardKill(
              enemy.pos,
              isHeadshot ? 250 : enemy.kind === 'zombie' ? 140 : 180,
              0.9,
              isHeadshot ? 'HEADSHOT +250!' : undefined
            );
            if (Math.random() < 0.25) this.spawnMedkit(enemy.pos.clone());
            enemy.active = false; enemy.mesh.visible = false;
          } else {
            this.shotsHit += 1;
            this.hitMarker = 0.9;
            this.audio.playHit();
            this.jolt.spawnDebrisBurst(enemy.pos, shotDir, boltSpec.knockbackImpulse * 0.6, '#4ade80', 2, 0.35);
          }
          break;
        }
      }
    }

    for (const enemy of this.enemies) {
      if (!enemy.active) continue;
      enemy.pos.z += (enemy.speed + forwardSpeed * 0.14) * dt;
      enemy.phase += enemy.swayFreq * dt;
      enemy.pos.x = enemy.baseX + Math.sin(enemy.phase) * enemy.swayAmp;
      enemy.mesh.position.copy(enemy.pos);
      if (enemy.kind === 'zombie') {
        if (enemy.rig) {
          enemy.staggerTimer = Math.max(0, enemy.staggerTimer - dt);
          updateHumanoidRig(
            enemy.rig,
            enemy.phase * 2.2,
            enemy.staggerTimer > 0 ? 'stagger' : enemy.speed > 26 ? 'sprint' : 'walk',
            enemy.staggerTimer / 0.35,
            true
          );
        } else {
          enemy.mesh.rotation.z = Math.sin(enemy.phase * 1.8) * 0.12;
        }
      } else {
        enemy.mesh.rotation.y += dt * 1.4;
        enemy.fireCooldown -= dt;
        if (enemy.pos.z < -28 && enemy.pos.z > -125 && enemy.fireCooldown <= 0) {
          this.spawnEnemyOrb(enemy.pos, diff);
          enemy.fireCooldown = Math.max(0.95, 2.3 / Math.max(0.35, diff.enemyFireRate));
        }
      }
      enemy.bodyMat.emissiveIntensity = enemy.hitFlash > 0 ? 3.2 : 1.35;
      if (enemy.hitFlash > 0) enemy.hitFlash -= dt;

      const distToRay = this.raycaster.ray.distanceToPoint(enemy.pos);
      const isLocked = enemy.pos.z < -8 && enemy.pos.z > -150 && distToRay < enemy.radius + 2.1;
      if (isLocked) this.targetLocked = true;
      if (enemy.pos.z < -10 && enemy.pos.z > -130 && this.lockBoxes.length < 7) {
        const sp = this.projectToScreenPct(enemy.pos);
        if (sp.visible) {
          this.lockBoxes.push({
            id: enemy.id,
            xPct: sp.xPct,
            yPct: sp.yPct,
            sizePx: Math.max(28, Math.min(82, (900 / Math.max(12, -enemy.pos.z)) * 1.6)),
            locked: isLocked,
            kind: enemy.kind,
          });
        }
      }

      if (enemy.pos.z >= 7.5) {
        enemy.active = false; enemy.mesh.visible = false;
        if (this.shieldActive) {
          this.spawnExplosion(enemy.pos, '#38bdf8', 18);
          if (enemy.kind === 'zombie') this.zombiesKilled += 1;
          else this.dronesKilled += 1;
          this.awardKill(enemy.pos, 150, 0.8);
        } else if (this.takeDamage(enemy.kind === 'zombie' ? 18 : 14, enemy.pos)) return;
      }
    }

    for (const orb of this.orbs) {
      if (!orb.active) continue;
      orb.pos.addScaledVector(orb.vel, dt);
      orb.mesh.position.copy(orb.pos);
      if (orb.pos.z < -8 && orb.pos.z > -90 && this.lockBoxes.length < 8) {
        const sp = this.projectToScreenPct(orb.pos);
        if (sp.visible) this.lockBoxes.push({ id: orb.id, xPct: sp.xPct, yPct: sp.yPct, sizePx: 30, locked: false, kind: 'orb' });
      }
      if (orb.pos.z >= 8.0) {
        orb.active = false; orb.mesh.visible = false;
        if (this.shieldActive) {
          this.spawnExplosion(orb.pos, '#38bdf8', 14);
          this.addPopup(new THREE.Vector3(0, 4.8, 0), 'SHIELD BLOCK +100', '#38bdf8');
          this.score = Math.min(Number.MAX_SAFE_INTEGER, this.score + 100 * this.combo);
          this.audio.playHit();
        } else if (this.takeDamage(12, orb.pos)) return;
      }
    }
  }

  private updateOutrun(dt: number, forwardSpeed: number, diff: ReturnType<typeof computeDifficulty>): void {
    const targetX = this.input.aimX * 10.5;
    this.prevCarX = this.carX;
    this.carX += (targetX - this.carX) * Math.min(1, dt * 11);
    const steerVel = (this.carX - this.prevCarX) / Math.max(0.008, dt * 18);
    const roadBump = Math.sin(this.scroll * 0.32) * 0.65 + Math.cos(this.scroll * 0.77) * 0.35;

    const wantShield = this.input.shield && this.shieldEnergy > (this.shieldActive ? 2 : 16);
    this.shieldActive = wantShield;
    this.audio.setShieldHum(wantShield);
    if (wantShield) this.shieldEnergy = Math.max(0, this.shieldEnergy - 26 * dt);
    else this.shieldEnergy = Math.min(100, this.shieldEnergy + 14 * dt);

    const wantNitro = this.input.firing && !wantShield && this.weaponEnergy > 5;
    this.nitroActive = wantNitro;

    this.jolt.stepVehicleSuspension(
      this.vehicleSuspension,
      steerVel,
      wantNitro,
      wantShield,
      roadBump,
      dt,
      this.hyperCarActive
    );

    const activeVeh = this.hyperCarActive ? this.hyperCar : this.cyberBike;
    activeVeh.position.x = this.carX;
    activeVeh.position.y = (this.hyperCarActive ? 0.1 : 0.05) + this.vehicleSuspension.offsetY;
    activeVeh.rotation.x = this.vehicleSuspension.pitch;
    activeVeh.rotation.z = this.vehicleSuspension.roll;
    if (wantNitro) {
      this.weaponEnergy = Math.max(0, this.weaponEnergy - 32 * dt);
      this.score = Math.min(Number.MAX_SAFE_INTEGER, this.score + Math.round(180 * dt * this.combo));
    } else {
      this.weaponEnergy = Math.min(100, this.weaponEnergy + 18 * dt);
    }

    if (this.outrunFinishTriggered) {
      this.outrunFinishTimer += dt / 0.25; // real-time seconds during finish slow-mo
      this.finishFlash = Math.min(1, this.finishFlash + dt * 5);
      if (this.outrunFinishTimer >= 1.15) {
        this.outrunFinishTriggered = false;
        this.finishFlash = 0;
        this.finishMission(true);
      }
      return;
    }

    // Checkered Start Line Arch zooms past right after race launch
    if (this.outrunStartActive && this.outrunStartArch) {
      this.outrunStartArch.position.z += forwardSpeed * dt;
      if (this.outrunStartArch.position.z > 24) {
        this.outrunStartArch.visible = false;
        this.outrunStartActive = false;
      }
    }

    // Checkered Finish Line Arch appears and crosses cleanly at 100% Sector Progress
    const targets = getMissionTargets(this.levelTier);
    const sectorProgress = Math.min(1, this.missionTime / Math.max(1, targets.surviveSec));
    if (sectorProgress >= 0.78 && this.outrunFinishArch) {
      if (!this.outrunFinishActive) {
        this.outrunFinishActive = true;
        this.outrunFinishArch.visible = true;
        this.outrunFinishArch.position.set(0, 0, -170);
      }
      const normApproach = (sectorProgress - 0.78) / 0.22;
      const targetZ = -170 + normApproach * 172;
      this.outrunFinishArch.position.z += Math.max(forwardSpeed * dt, (targetZ - this.outrunFinishArch.position.z) * Math.min(1, dt * 6));
      if (this.outrunFinishArch.position.z >= 1.0 && !this.outrunFinishTriggered) {
        this.outrunFinishTriggered = true;
        this.outrunFinishTimer = 0;
        this.finishFlash = 0.92;
        this.audio.playVictory();
        this.addPopup(new THREE.Vector3(0, 6.2, -2), 'CHECKERED FLAG! FINISH!', '#facc15');
        this.spawnExplosion(new THREE.Vector3(0, 6.0, 0), '#facc15', 36);
        this.spawnExplosion(new THREE.Vector3(0, 6.0, 0), '#4ade80', 26);
        return;
      }
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnRoadWave(diff);
      this.spawnTimer = Math.max(0.55, diff.spawnIntervalSec * 1.15);
    }

    for (const obj of this.roadObjects) {
      if (!obj.active) continue;
      obj.z += forwardSpeed * dt;
      obj.mesh.position.z = obj.z;
      for (const w of obj.wheels) w.rotation.x += forwardSpeed * dt * 0.6;

      if (!obj.passed && obj.z > -1.8 && obj.z < 3.4 && Math.abs(this.carX - obj.laneX) < (this.hyperCarActive ? 2.8 : 2.1)) {
        obj.passed = true;
        if (obj.isBoost) {
          this.boostCellsCollected += 1;
          this.weaponEnergy = 100;
          this.shieldEnergy = Math.min(100, this.shieldEnergy + 20);
          this.awardKill(new THREE.Vector3(obj.laneX, 1.5, 0), 200, 0.5, 'BOOST CELL +200');
        } else if (this.shieldActive || (this.hyperCarActive && this.nitroActive)) {
          this.spawnExplosion(new THREE.Vector3(obj.laneX, 1.2, 0), '#38bdf8', 18);
          this.jolt.spawnDebrisBurst(
            new THREE.Vector3(obj.laneX, 1.2, 0),
            new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.8, -1.6),
            34,
            '#ff5f30',
            7,
            0.48
          );
          this.awardKill(new THREE.Vector3(obj.laneX, 1.5, 0), 120, 0.8, 'RAM SHATTER +120');
        } else {
          obj.active = false; obj.mesh.visible = false;
          if (this.takeDamage(22, new THREE.Vector3(obj.laneX, 1.2, 0))) return;
          continue;
        }
        obj.active = false; obj.mesh.visible = false;
      }
      if (obj.z > 20) { obj.active = false; obj.mesh.visible = false; }
    }
  }

  private updateTitan(dt: number): void {
    this.titanBobPhase += dt * (this.titanPhase === 2 ? 2.1 : 1.35);
    this.titanPosX = Math.sin(this.titanBobPhase * 0.55) * (this.titanPhase === 2 ? 7.5 : 4.5);
    this.titanRig.position.x = this.titanPosX;
    this.titanRig.position.y = Math.abs(Math.sin(this.titanBobPhase)) * 1.15;
    this.titanLeftLeg.rotation.x = Math.sin(this.titanBobPhase) * 0.34;
    this.titanRightLeg.rotation.x = -Math.sin(this.titanBobPhase) * 0.34;

    // Open Palm = EMP Shield blocks sweeping boss lasers
    const wantShield = this.input.shield && this.shieldEnergy > (this.shieldActive ? 2 : 14);
    if (wantShield && !this.shieldActive) this.shieldActive = true;
    else if (!wantShield) this.shieldActive = false;
    this.audio.setShieldHum(this.shieldActive);
    if (this.shieldActive) this.shieldEnergy = Math.max(0, this.shieldEnergy - 24 * dt);
    else this.shieldEnergy = Math.min(100, this.shieldEnergy + 14 * dt);

    // Pinch / Click = Rapid plasma cannons (weapons 1-6)
    const spec = WEAPON_MAP[this.weapon];
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.input.firing && !this.shieldActive && this.weaponEnergy >= spec.energyCost && this.fireCooldown <= 0) {
      this.fireWeapon(false);
      this.fireCooldown = spec.cooldownSec;
    } else {
      this.weaponEnergy = Math.min(100, this.weaponEnergy + (this.input.firing ? 12 : 34) * dt);
    }

    // Sweeping Boss Laser State Machine (idle -> charge -> sweep)
    this.titanLaserHitCooldown = Math.max(0, this.titanLaserHitCooldown - dt);
    this.titanLaserCycle -= dt;
    if (this.titanLaserState === 'idle') {
      this.titanLaserMat.opacity = 0;
      this.titanLeftArm.rotation.y = Math.sin(this.titanBobPhase * 0.7) * 0.14;
      this.titanRightArm.rotation.y = -Math.sin(this.titanBobPhase * 0.7) * 0.14;
      this.titanLeftArm.rotation.x = Math.sin(this.titanBobPhase) * 0.08;
      this.titanRightArm.rotation.x = -Math.sin(this.titanBobPhase) * 0.08;
      this.titanVisorMat.color.set(this.titanPhase === 2 ? '#facc15' : '#ff1f4b');
      if (this.titanLaserCycle <= 0) {
        this.titanLaserState = 'charge';
        this.titanLaserTimer = this.titanPhase === 2 ? 0.85 : 1.15;
        this.titanSweepDir = Math.random() < 0.5 ? 1 : -1;
        this.titanSweepAngle = -0.58 * this.titanSweepDir;
        this.addPopup(new THREE.Vector3(this.titanPosX, 20, -42), 'BOSS LASER CHARGING!', '#facc15');
      }
    } else if (this.titanLaserState === 'charge') {
      this.titanLaserTimer -= dt;
      this.titanVisorMat.color.set('#facc15');
      this.titanLaserMat.color.set('#facc15');
      this.titanLaserMat.opacity = 0.25 + 0.2 * Math.sin(this.elapsedTotal * 32);
      this.titanLeftArm.rotation.y = this.titanSweepAngle;
      this.titanRightArm.rotation.y = -this.titanSweepAngle;
      if (this.titanLaserTimer <= 0) {
        this.titanLaserState = 'sweep';
        this.titanLaserTimer = this.titanPhase === 2 ? 1.85 : 1.55;
        this.audio.playEmpLauncher();
      }
    } else {
      this.titanLaserTimer -= dt;
      this.titanSweepAngle += this.titanSweepDir * dt * (this.titanPhase === 2 ? 0.72 : 0.62);
      this.titanVisorMat.color.set('#ff1f4b');
      this.titanLaserMat.color.set('#ff1f4b');
      this.titanLaserMat.opacity = 0.82;
      this.titanLeftArm.rotation.y = this.titanSweepAngle;
      this.titanRightArm.rotation.y = -this.titanSweepAngle;
      this.titanLeftArm.rotation.x = 0.09;
      this.titanRightArm.rotation.x = 0.09;

      // Sweeping beam passes player center line
      if (Math.abs(this.titanSweepAngle) < 0.26 && this.titanLaserHitCooldown <= 0) {
        this.titanLaserHitCooldown = 0.42;
        if (this.shieldActive) {
          this.spawnExplosion(new THREE.Vector3(0, 4.2, 4), '#38bdf8', 16);
          this.addPopup(new THREE.Vector3(0, 5.2, 0), 'EMP BLOCKED +100', '#38bdf8');
          this.score = Math.min(Number.MAX_SAFE_INTEGER, this.score + 100 * this.combo);
          this.audio.playHit();
        } else {
          if (this.takeDamage(14, new THREE.Vector3(0, 4.2, 4))) return;
        }
      }
      if (this.titanLaserTimer <= 0) {
        this.titanLaserState = 'idle';
        this.titanLaserMat.opacity = 0;
        this.titanLaserCycle = this.titanPhase === 2 ? 1.9 : 2.9;
      }
    }

    // Update Weak-Point Cores & Lock-On Boxes
    this.titanRig.updateMatrixWorld(true);
    let coresAlive = 0;
    for (const core of this.titanCores) {
      if (core.destroyed) continue;
      coresAlive += 1;
      core.ring.rotation.z += dt * 2.8;
      core.ring.rotation.x += dt * 1.4;
      core.mesh.getWorldPosition(core.worldPos);
      if (core.hitFlash > 0) {
        core.hitFlash = Math.max(0, core.hitFlash - dt * 5);
        core.mat.emissiveIntensity = 1.85 + core.hitFlash * 2.5;
      }
      const sp = this.projectToScreenPct(core.worldPos);
      if (sp.visible) {
        const distRay = this.raycaster.ray.distanceToPoint(core.worldPos);
        const locked = distRay < 3.6;
        if (locked) this.targetLocked = true;
        this.lockBoxes.push({
          id: 900 + (core.id === 'left' ? 1 : core.id === 'chest' ? 2 : 3),
          xPct: sp.xPct,
          yPct: sp.yPct,
          sizePx: core.id === 'chest' ? 62 : 48,
          locked,
          kind: 'core',
        });
      }
    }

    // Check plasma bolts against the 3 destructible weak-point cores (or exposed hull once all 3 shatter!)
    const hullCenter = new THREE.Vector3(this.titanPosX, 12.6, -42);
    for (const bolt of this.lasers) {
      if (!bolt.active) continue;
      bolt.mesh.position.addScaledVector(bolt.vel, dt);
      bolt.life -= dt;
      if (bolt.life <= 0 || bolt.mesh.position.z < -200) {
        bolt.active = false;
        bolt.mesh.visible = false;
        continue;
      }

      const boltDmg =
        bolt.weapon === 'sniper'
          ? 72
          : bolt.weapon === 'emp_launcher'
            ? 85
            : bolt.weapon === 'shotgun'
              ? 18
              : bolt.weapon === 'rifle'
                ? 28
                : bolt.weapon === 'smg'
                  ? 16
                  : 36;

      let hit = false;
      for (const core of this.titanCores) {
        if (core.destroyed) continue;
        const hitRadius = core.id === 'chest' ? 3.5 : 3.0;
        if (bolt.mesh.position.distanceTo(core.worldPos) < hitRadius) {
          hit = true;
          core.hp = Math.max(0, core.hp - boltDmg);
          core.hitFlash = 1;
          this.titanHp = Math.max(0, this.titanHp - boltDmg);
          this.shotsHit += 1;
          this.hitMarker = 1.0;
          this.audio.playHit();
          this.spawnExplosion(core.worldPos, '#facc15', 10);
          if (core.hp <= 0) {
            core.destroyed = true;
            core.mesh.visible = false;
            core.ring.visible = false;
            this.titanHp = Math.max(0, this.titanHp - 60);
            this.jolt.spawnDebrisBurst(
              core.worldPos.clone(),
              new THREE.Vector3(0, 0.4, 1.0),
              28,
              core.id === 'left' ? '#ff2a85' : core.id === 'chest' ? '#facc15' : '#00f5ff',
              12,
              0.85
            );
            this.spawnExplosion(core.worldPos, '#facc15', 34);
            this.awardKill(core.worldPos, 500, 1.15, `${core.label} SHATTERED! +500`);
            this.shakeIntensity = 0.65;
          }
          break;
        }
      }

      if (!hit && coresAlive === 0 && bolt.mesh.position.distanceTo(hullCenter) < 6.4) {
        hit = true;
        this.titanHp = Math.max(0, this.titanHp - boltDmg * 1.35);
        this.shotsHit += 1;
        this.hitMarker = 1.0;
        this.audio.playHit();
        this.spawnExplosion(bolt.mesh.position, '#ff2a85', 12);
      }

      if (hit) {
        bolt.active = false;
        bolt.mesh.visible = false;
      }
    }

    // Phase 2 transition at 50% Boss HP
    if (this.titanPhase === 1 && this.titanHp <= this.titanMaxHp * 0.5 && this.titanHp > 0) {
      this.titanPhase = 2;
      this.upgradeBanner = 'BOSS PHASE 2: OVERDRIVE!';
      this.upgradeBannerTimer = 2.6;
      this.spawnExplosion(hullCenter, '#f43f5e', 30);
      this.audio.playUpgrade();
    }

    // Defeating Cyber-Titan (all 3 cores shattered + Boss HP drained to 0)
    if (this.titanHp <= 0 && this.titanCores.every((c) => c.destroyed)) {
      this.spawnExplosion(hullCenter, '#facc15', 45);
      this.spawnExplosion(hullCenter, '#ff2a85', 45);
      this.jolt.spawnDebrisBurst(hullCenter, new THREE.Vector3(0, 0.7, 1.2), 34, '#f43f5e', 16, 1.1);
      this.awardKill(hullCenter, 1500, 1.5, 'CYBER-TITAN DESTROYED!');
      this.finishMission(true);
    }
  }

  private pushHud(force: boolean): void {
    if (!force && this.disposed) return;
    const obj = this.computeObjectives();
    const popupsOut: FloatingPopup[] = this.popups.map((p) => ({
      id: p.id,
      xPct: p.xPct,
      yPct: p.yPct,
      text: p.text,
      color: p.color,
      life: Math.max(0, p.life / p.maxLife),
    }));

    const radarBlips: RadarBlip[] = [];
    const bossHud =
      this.gameMode === 'titan' && this.gameState === 'PLAYING'
        ? {
            name: 'CYBER-TITAN MK-IV',
            hp: this.titanHp,
            maxHp: this.titanMaxHp,
            phase: this.titanPhase,
            laserCharging: this.titanLaserState === 'charge',
            laserSweeping: this.titanLaserState === 'sweep',
            cores: this.titanCores.map((c) => ({
              id: c.id,
              label: c.label,
              hp: c.hp,
              maxHp: c.maxHp,
              destroyed: c.destroyed,
            })),
          }
        : null;

    this.callbacks.onHudUpdate({
      gameState: this.gameState,
      gameMode: this.gameMode,
      weapon: this.weapon,
      weaponSkin: this.weaponSkin,
      levelTier: this.levelTier,
      levelCurrent: this.levelCurrent,
      themeId: this.themeId,
      inputMode: this.inputMode,
      trackerStatus: this.trackerStatus,
      voiceStatus: this.voiceStatus,
      lastVoiceCommand: this.lastVoiceCommand,
      activeGesture: this.activeGesture,
      launchHoldProgress: Math.min(1, this.launchHoldTime / FIST_HOLD_SEC),
      score: this.score,
      bestScore: this.bestScore,
      combo: this.combo,
      peakCombo: this.peakCombo,
      comboTimer: this.comboTimer,
      hp: Math.round(this.hp),
      shieldEnergy: Math.round(this.shieldEnergy),
      weaponEnergy: Math.round(this.weaponEnergy),
      medkitCharges: this.medkitCharges,
      medkitMax: this.playerProgress.medkitCapacity,
      shieldActive: this.shieldActive,
      nitroActive: this.nitroActive,
      cloakActive: this.cloakActive,
      slowMoActive: this.slowMoActive,
      thermalActive: this.thermalActive,
      slowMoEnergy: Math.round(this.slowMoEnergy),
      reloadFlash: this.reloadFlash,
      hyperCarActive: this.hyperCarActive,
      upgradeBanner: this.upgradeBanner,
      mapName: MODE_MAPS[this.gameMode][this.mapIndex].name,
      mapThumbnail: MODE_MAPS[this.gameMode][this.mapIndex].thumbnail,
      mapBanner: this.mapBanner,
      mapIndex: this.mapIndex,
      objectives: obj.items,
      missionProgress: obj.progress,
      kills: this.kills,
      speedKmh: this.speedKmh,
      targetLocked: this.targetLocked,
      hitMarker: this.hitMarker,
      fps: this.currentFps,
      joltReady: this.jolt.isReady(),
      activeDebris: this.jolt.getActiveCount(),
      assetProgress: this.assetProgress,
      assetsReady: this.assetsReady,
      loadedModels: this.kenneyAssets.getLoadedCount(),
      muted: this.audio.isMuted(),
      webglError: this.webglError,
      damageFlash: this.damageFlash,
      healFlash: this.healFlash,
      finishFlash: this.finishFlash,
      scopeZoom: this.gameState === 'PLAYING' && this.gameMode === 'canyon' && this.weapon === 'sniper',
      boss: bossHud,
      outcome: this.outcome,
      popups: popupsOut,
      lockBoxes: this.lockBoxes,
      radarBlips,
      playerProgress: this.playerProgress,
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) { cancelAnimationFrame(this.rafId); this.rafId = null; }
    this.resizeObserver?.disconnect();
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.renderer.dispose();
    }
    this.postProcessing?.dispose();
    this.canyonTerrain?.dispose();
    this.kenneyAssets.dispose();
    this.holoSignTextures.forEach((t) => t.dispose());
    this.customAssetTextures.forEach((t) => t.dispose());
    this.customAssetTextures = [];
    this.checkeredTex?.dispose();
    this.startBannerTex?.dispose();
    this.finishBannerTex?.dispose();
    this.jolt.dispose();
    this.windowTexture?.dispose();
    this.crateTexture?.dispose();
    this.roadBumpTexture?.dispose();
    this.empSphereGeo?.dispose();
    this.boltGeo?.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
