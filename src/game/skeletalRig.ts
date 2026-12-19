import * as THREE from 'three';

/**
 * Ozz-Animation Equivalent — Procedural Hierarchical Skeletal Rigging.
 * Drives smooth sine/IK-inspired joint animations (walk, sprint, recoil stagger, collapse)
 * for Cyber-Zombies and Shadow Strike patrolling guards without heavy skeletal FBX/GLTF files.
 */

export type RigPoseState = 'walk' | 'sprint' | 'stagger' | 'collapse';

export interface HumanoidRig {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshBasicMaterial;
}

export function createHumanoidRig(
  bodyColor: string,
  emissiveColor: string,
  visorColor: string,
  variant: 'zombie' | 'guard'
): HumanoidRig {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.0;
  root.add(hips);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    emissive: emissiveColor,
    emissiveIntensity: variant === 'zombie' ? 1.25 : 1.05,
    roughness: 0.34,
    metalness: 0.72,
  });

  const visorMat = new THREE.MeshBasicMaterial({ color: visorColor });

  // Spine pivot
  const spine = new THREE.Group();
  spine.position.y = 0.1;
  hips.add(spine);

  const torsoMesh = new THREE.Mesh(
    new THREE.BoxGeometry(variant === 'zombie' ? 1.38 : 1.2, 1.48, 0.78),
    bodyMat
  );
  torsoMesh.position.y = 0.74;
  spine.add(torsoMesh);

  // Chest armor plate
  const chestPlate = new THREE.Mesh(
    new THREE.BoxGeometry(variant === 'zombie' ? 1.1 : 1.28, 0.62, 0.16),
    visorMat
  );
  chestPlate.position.set(0, 1.02, 0.44);
  spine.add(chestPlate);

  // Head pivot
  const head = new THREE.Group();
  head.position.set(0, 1.56, 0);
  spine.add(head);

  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.86, 0.86), bodyMat);
  headMesh.position.y = 0.42;
  head.add(headMesh);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.18, 0.14), visorMat);
  visor.position.set(0, 0.48, 0.46);
  head.add(visor);

  // Shoulders & Arms
  const armGeo = new THREE.BoxGeometry(0.36, 1.15, 0.36);
  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(-0.88, 1.34, 0);
  const armL = new THREE.Mesh(armGeo, bodyMat);
  armL.position.y = -0.5;
  leftShoulder.add(armL);
  spine.add(leftShoulder);

  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(0.88, 1.34, 0);
  const armR = new THREE.Mesh(armGeo, bodyMat);
  armR.position.y = -0.5;
  rightShoulder.add(armR);
  spine.add(rightShoulder);

  // Hips & Legs
  const legGeo = new THREE.BoxGeometry(0.42, 1.35, 0.42);
  const leftHip = new THREE.Group();
  leftHip.position.set(-0.38, 0.0, 0);
  const legL = new THREE.Mesh(legGeo, bodyMat);
  legL.position.y = -0.68;
  leftHip.add(legL);
  hips.add(leftHip);

  const rightHip = new THREE.Group();
  rightHip.position.set(0.38, 0.0, 0);
  const legR = new THREE.Mesh(legGeo, bodyMat);
  legR.position.y = -0.68;
  rightHip.add(legR);
  hips.add(rightHip);

  return {
    root,
    hips,
    spine,
    head,
    leftShoulder,
    rightShoulder,
    leftHip,
    rightHip,
    bodyMat,
    visorMat,
  };
}

export function updateHumanoidRig(
  rig: HumanoidRig,
  phase: number,
  pose: RigPoseState,
  staggerAmount = 0,
  isZombie = true
): void {
  if (pose === 'collapse') {
    rig.hips.rotation.x = THREE.MathUtils.lerp(rig.hips.rotation.x, -1.45, 0.22);
    rig.spine.rotation.x = THREE.MathUtils.lerp(rig.spine.rotation.x, -0.35, 0.22);
    rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, -0.8, 0.2);
    rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, -0.95, 0.2);
    return;
  }

  const freq = pose === 'sprint' ? 1.85 : 1.15;
  const stride = Math.sin(phase * freq);
  const opp = Math.sin(phase * freq + Math.PI);
  const bob = Math.abs(Math.cos(phase * freq)) * (pose === 'sprint' ? 0.22 : 0.1);

  // Legs
  rig.leftHip.rotation.x = stride * (pose === 'sprint' ? 0.72 : 0.45);
  rig.rightHip.rotation.x = opp * (pose === 'sprint' ? 0.72 : 0.45);

  // Pelvis bob & tilt
  rig.hips.position.y = bob;
  rig.hips.rotation.z = stride * (isZombie ? 0.08 : 0.04);
  rig.hips.rotation.x = 0;

  // Spine forward lean + recoil stagger kickback
  const leanBase = isZombie ? 0.2 : 0.06;
  const staggerKick = pose === 'stagger' ? -0.58 * staggerAmount : -staggerAmount * 0.4;
  rig.spine.rotation.x = leanBase + staggerKick;
  rig.spine.rotation.y = stride * 0.14;

  // Arms: zombies reach hungrily forward; guards swing tactically
  if (isZombie) {
    rig.leftShoulder.rotation.x = -1.32 + stride * 0.25 - staggerAmount * 0.5;
    rig.rightShoulder.rotation.x = -1.32 + opp * 0.25 - staggerAmount * 0.5;
    rig.leftShoulder.rotation.z = -0.14 + Math.sin(phase * 0.8) * 0.08;
    rig.rightShoulder.rotation.z = 0.14 - Math.sin(phase * 0.8) * 0.08;
  } else {
    rig.leftShoulder.rotation.x = opp * 0.42;
    rig.rightShoulder.rotation.x = stride * 0.42;
    rig.leftShoulder.rotation.z = -0.05;
    rig.rightShoulder.rotation.z = 0.05;
  }

  // Head subtle stabilization & twitch
  rig.head.rotation.y = Math.sin(phase * 0.7) * (isZombie ? 0.22 : 0.12);
  rig.head.rotation.z = Math.cos(phase * 0.9) * (isZombie ? 0.12 : 0.03);
  rig.head.rotation.x = -staggerAmount * 0.35;
}
