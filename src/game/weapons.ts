import * as THREE from 'three';
import { WeaponId, WeaponSkinId } from '../types/game';
import { ProceduralPbrSet } from './textures';

export interface WeaponSpec {
  id: WeaponId;
  keyNum: number;
  name: string;
  shortName: string;
  category: string;
  description: string;
  stats: {
    damage: number; // 0..100
    recoil: number; // 0..100 (higher = sharper kick)
    fireRate: number; // 0..100
    range: number; // 0..100
  };
  cooldownSec: number;
  energyCost: number;
  pellets: number;
  spreadRad: number;
  damagePoints: number;
  knockbackImpulse: number;
  projectileSpeed: number;
  beamColor: string;
  unlockLevel: number;
  shakeKick: number;
}

export const WEAPON_LIST: WeaponSpec[] = [
  {
    id: 'deagle',
    keyNum: 1,
    name: 'Desert Eagle',
    shortName: 'Deagle',
    category: 'Heavy Pistol',
    description: 'High-punch semi-auto pistol with sharp recoil and crisp metallic crack.',
    stats: { damage: 64, recoil: 58, fireRate: 54, range: 68 },
    cooldownSec: 0.16,
    energyCost: 5,
    pellets: 1,
    spreadRad: 0.01,
    damagePoints: 1.5,
    knockbackImpulse: 22,
    projectileSpeed: 215,
    beamColor: '#facc15',
    unlockLevel: 1,
    shakeKick: 0.12,
  },
  {
    id: 'sniper',
    keyNum: 2,
    name: 'Rail-X Sniper',
    shortName: 'Rail-X',
    category: 'Precision Rail',
    description: 'Zoomed precision scope, piercing cyan beam, massive knockback, instant-kill headshots.',
    stats: { damage: 100, recoil: 82, fireRate: 24, range: 100 },
    cooldownSec: 0.56,
    energyCost: 16,
    pellets: 1,
    spreadRad: 0.001,
    damagePoints: 99,
    knockbackImpulse: 46,
    projectileSpeed: 390,
    beamColor: '#00f5ff',
    unlockLevel: 1,
    shakeKick: 0.24,
  },
  {
    id: 'shotgun',
    keyNum: 3,
    name: 'Neon Shotgun',
    shortName: 'Shotgun',
    category: 'Spread Cannon',
    description: 'Wide 7-pellet burst that blasts zombies tumbling backward via Jolt impulse.',
    stats: { damage: 90, recoil: 92, fireRate: 30, range: 36 },
    cooldownSec: 0.44,
    energyCost: 14,
    pellets: 7,
    spreadRad: 0.072,
    damagePoints: 1.2,
    knockbackImpulse: 52,
    projectileSpeed: 195,
    beamColor: '#ff5f30',
    unlockLevel: 1,
    shakeKick: 0.34,
  },
  {
    id: 'smg',
    keyNum: 4,
    name: 'Cyber SMG',
    shortName: 'SMG',
    category: 'Rapid Auto',
    description: 'Ultra-fast plasma stream with tight recoil ideal for clearing drone swarms.',
    stats: { damage: 34, recoil: 28, fireRate: 98, range: 52 },
    cooldownSec: 0.068,
    energyCost: 2.6,
    pellets: 1,
    spreadRad: 0.025,
    damagePoints: 0.75,
    knockbackImpulse: 10,
    projectileSpeed: 230,
    beamColor: '#a855f7',
    unlockLevel: 1,
    shakeKick: 0.06,
  },
  {
    id: 'rifle',
    keyNum: 5,
    name: 'Plasma AR',
    shortName: 'Plasma AR',
    category: 'Assault Rifle',
    description: 'Balanced energy auto-rifle with glowing capacitor magazine and steady accuracy.',
    stats: { damage: 56, recoil: 40, fireRate: 72, range: 78 },
    cooldownSec: 0.115,
    energyCost: 4.2,
    pellets: 1,
    spreadRad: 0.014,
    damagePoints: 1.15,
    knockbackImpulse: 18,
    projectileSpeed: 255,
    beamColor: '#38bdf8',
    unlockLevel: 1,
    shakeKick: 0.09,
  },
  {
    id: 'emp_launcher',
    keyNum: 6,
    name: 'EMP Rail Launcher',
    shortName: 'EMP Rail',
    category: 'Heavy Explosive',
    description: 'Unlock at Level 10+. Fires heavy plasma spheres that trigger AoE ragdoll blasts.',
    stats: { damage: 98, recoil: 96, fireRate: 22, range: 86 },
    cooldownSec: 0.68,
    energyCost: 24,
    pellets: 1,
    spreadRad: 0.005,
    damagePoints: 99,
    knockbackImpulse: 64,
    projectileSpeed: 120,
    beamColor: '#22d3ee',
    unlockLevel: 10,
    shakeKick: 0.42,
  },
];

export const WEAPON_MAP: Record<WeaponId, WeaponSpec> = Object.fromEntries(
  WEAPON_LIST.map((w) => [w.id, w])
) as Record<WeaponId, WeaponSpec>;

export const SKIN_PALETTE: Record<WeaponSkinId, { label: string; body: string; accent: string }> = {
  standard: { label: 'Obsidian Spec', body: '#12182b', accent: '#00f5ff' },
  golden: { label: 'Golden Forged', body: '#4a3512', accent: '#facc15' },
  chrome: { label: 'Neon Chrome', body: '#374151', accent: '#e0f2fe' },
  violet: { label: 'Void Violet', body: '#1e1038', accent: '#c084fc' },
};

/**
 * Builds distinct low-poly 3D weapon geometry with optional procedural brushed gun-metal
 * PBR texture maps for the Armory 3D preview viewport.
 */
export function buildWeaponModel(
  id: WeaponId,
  skin: WeaponSkinId,
  pbr?: ProceduralPbrSet
): THREE.Group {
  const pal = SKIN_PALETTE[skin];
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: pal.body,
    map: pbr?.map ?? null,
    roughnessMap: pbr?.roughnessMap ?? null,
    bumpMap: pbr?.bumpMap ?? null,
    bumpScale: pbr ? 0.025 : 0,
    roughness: skin === 'chrome' ? 0.14 : 0.32,
    metalness: skin === 'chrome' || skin === 'golden' ? 0.94 : 0.78,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: pal.accent });
  const trimMat = new THREE.MeshBasicMaterial({ color: WEAPON_MAP[id].beamColor });

  const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };

  if (id === 'deagle') {
    addBox(0.32, 0.34, 1.45, 0, 0.25, -0.15, bodyMat);
    addBox(0.28, 0.72, 0.34, 0, -0.25, 0.36, bodyMat).rotation.x = 0.22;
    addBox(0.34, 0.08, 1.1, 0, 0.44, -0.22, trimMat);
    addBox(0.35, 0.06, 0.75, 0, 0.12, -0.45, glowMat);
  } else if (id === 'sniper') {
    addBox(0.24, 0.34, 1.75, 0, 0.12, 0.25, bodyMat);
    addBox(0.11, 0.11, 2.35, 0, 0.2, -1.55, bodyMat);
    addBox(0.16, 0.05, 1.9, 0, 0.2, -1.4, glowMat);
    addBox(0.22, 0.24, 0.95, 0, 0.44, 0.0, trimMat);
    addBox(0.2, 0.52, 0.65, 0, -0.12, 1.1, bodyMat);
  } else if (id === 'shotgun') {
    addBox(0.34, 0.38, 1.95, 0, 0.14, 0.0, bodyMat);
    addBox(0.28, 0.16, 1.35, 0, 0.38, -0.35, trimMat);
    addBox(0.38, 0.2, 0.62, 0, -0.05, -0.48, glowMat);
    addBox(0.24, 0.55, 0.55, 0, -0.2, 0.95, bodyMat).rotation.x = 0.18;
  } else if (id === 'smg') {
    addBox(0.3, 0.44, 1.3, 0, 0.15, 0.0, bodyMat);
    addBox(0.18, 0.72, 0.24, 0, -0.35, -0.22, trimMat).rotation.x = -0.15;
    addBox(0.16, 0.14, 0.72, 0, 0.18, -0.88, bodyMat);
    addBox(0.32, 0.07, 1.0, 0, 0.4, -0.1, glowMat);
  } else if (id === 'rifle') {
    addBox(0.28, 0.38, 1.8, 0, 0.16, 0.05, bodyMat);
    addBox(0.14, 0.14, 1.15, 0, 0.2, -1.25, bodyMat);
    addBox(0.18, 0.58, 0.28, 0, -0.28, -0.22, glowMat).rotation.x = -0.18;
    addBox(0.24, 0.14, 0.72, 0, 0.42, 0.15, trimMat);
    addBox(0.22, 0.38, 0.65, 0, 0.06, 1.15, bodyMat);
  } else {
    // EMP Rail Launcher
    addBox(0.56, 0.56, 2.25, 0, 0.16, -0.1, bodyMat);
    const ringGeo = new THREE.TorusGeometry(0.36, 0.06, 8, 20);
    [-0.25, -0.7, -1.12].forEach((zPos) => {
      const ring = new THREE.Mesh(ringGeo, trimMat);
      ring.position.set(0, 0.16, zPos);
      group.add(ring);
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), glowMat);
    core.position.set(0, 0.16, -1.28);
    group.add(core);
  }

  return group;
}
