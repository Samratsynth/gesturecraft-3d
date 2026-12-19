import {
  GameModeId,
  GameModeMeta,
  LevelTierId,
  LevelTierMeta,
  MapZoneSpec,
  UnlockId,
} from '../types/game';

export const GAME_MODES: GameModeMeta[] = [
  {
    id: 'canyon',
    code: 'MODE 01',
    title: 'Canyon Strike AAA',
    genre: 'Zombies + 6 Weapons',
    description:
      'Physical Jolt knockback vs 3D Cyber-Zombies, drones, and destructible neon crates across 6 weapons.',
    controls: {
      gesture: 'Index = Aim · Pinch = Fire · Open Palm = EMP · Fist = Launch',
      fallback: 'Mouse = Aim · Click = Fire · 1-6 = Weapons · Shift = EMP · H = Heal',
    },
    maps: ['Neon Canyon', 'Bio-Hazard Quarantine Zone', 'Cyber Citadel'],
    accent: '#ff2a85',
    thumbnail: '/assets/11-35-01-842_720x720.webp',
  },
  {
    id: 'outrun',
    code: 'MODE 02',
    title: 'Cyber Drift Outrun',
    genre: 'Bike → Hyper-Car',
    description:
      'Suspension-tilting Neon Cyber Bike upgrading to Hyper-Car at Level 5+ with ricochet physics.',
    controls: {
      gesture: 'Index L/R = Steer · Pinch = Nitro · Open Palm = Brake/Shield',
      fallback: 'Mouse / A-D = Steer · Space = Nitro · Shift = Shield · H = Heal',
    },
    maps: ['London Circuit Highway', 'Desert Solar Canyon', 'Midnight Rain Tunnel'],
    accent: '#00f5ff',
    thumbnail: '/assets/game-level-london-circuit-03.jpg',
  },
  {
    id: 'titan',
    code: 'MODE 03',
    title: 'Titan Mech Arena',
    genre: '3D Boss Rush',
    description:
      'Confront a towering Cyber-Titan Boss with 3 destructible weak-point cores and sweeping laser beams.',
    controls: {
      gesture: '☝️ Aim Cores · 🤏 Fire · ✋ EMP Block · ✌️ Weapon · 🤟 Heal · 🖖 Slow-Mo',
      fallback: 'Mouse = Aim · Click = Fire · 1-6 = Weapons · Shift = EMP · H = Heal · V = Slow-Mo',
    },
    maps: ['Reactor Core Bay', 'Titan Foundry', 'Orbital Dreadnought'],
    accent: '#f43f5e',
    thumbnail: '/assets/maps/underground-vault.svg',
  },
];

export const LEVEL_TIERS: LevelTierMeta[] = [
  { id: 1, label: 'Level 1', rank: 'Rookie', tagline: 'Balanced pace, Cyber-Bike start', badgeColor: '#4ade80' },
  { id: 5, label: 'Level 5', rank: 'Apex', tagline: 'Unlocks Neon Hyper-Car', badgeColor: '#38bdf8' },
  { id: 10, label: 'Level 10', rank: 'Ordnance', tagline: 'Unlocks EMP Rail Launcher', badgeColor: '#22d3ee' },
  { id: 25, label: 'Level 25', rank: 'Titan', tagline: 'Titan Mech Arena recommended', badgeColor: '#f43f5e' },
  { id: 50, label: 'Level 50', rank: 'Pro', tagline: 'Dense waves & fast patrols', badgeColor: '#00f5ff' },
  { id: 1000, label: 'Level 1000', rank: 'Nightmare', tagline: 'Brutal volleys & rapid spawns', badgeColor: '#ffb347' },
  { id: 100000, label: 'Level 100000', rank: 'GODMODE', tagline: 'Hyper-velocity maximum chaos', badgeColor: '#ff2a85' },
];

export const UNLOCK_CATALOG: Record<UnlockId, { label: string; description: string }> = {
  golden_deagle: {
    label: 'Golden Desert Eagle Skin',
    description: 'Forged gold finish across Armory weapons.',
  },
  chrome_bike_trail: {
    label: 'Chrome Cyber-Bike Trail',
    description: 'High-sheen chrome plasma ribbon in Cyber Drift Outrun.',
  },
  phantom_cloak: {
    label: 'Aegis Shield Matrix',
    description: 'Reinforced EMP capacitor finish across all arenas.',
  },
  medkit_plus_one: {
    label: '+1 Medkit Capacity',
    description: 'Raises emergency medkit slots from 2 to 3 across all modes.',
  },
  emp_rail_launcher: {
    label: 'EMP Rail Launcher',
    description: 'AoE physics-explosive sphere launcher for Canyon Strike.',
  },
};

export const MODE_MAPS: Record<GameModeId, MapZoneSpec[]> = {
  canyon: [
    {
      name: 'Neon Canyon',
      thumbnail: '/assets/11-35-01-842_720x720.webp',
      skyTop: '#070b14', skyBottom: '#160d30', fogColor: '#070b14', fogDensity: 0.0082,
      gridPrimary: '#00f5ff', gridSecondary: '#ff2a85', gridFloor: '#070b14',
      pillarBase: '#0b1120', pillarEmissiveA: '#00f5ff', pillarEmissiveB: '#8b5cf6',
      ringColor: '#00f5ff', dustColor: '#88f9ff', sunTop: '#ff2a85', sunBottom: '#8b5cf6', sunGlow: '#2b154f',
      musicPitchShift: 1.0,
    },
    {
      name: 'Bio-Hazard Quarantine Zone',
      thumbnail: '/assets/maps/bio-hazard.svg',
      skyTop: '#040f09', skyBottom: '#11291b', fogColor: '#071810', fogDensity: 0.0094,
      gridPrimary: '#4ade80', gridSecondary: '#facc15', gridFloor: '#05120a',
      pillarBase: '#0a1911', pillarEmissiveA: '#4ade80', pillarEmissiveB: '#facc15',
      ringColor: '#22c55e', dustColor: '#bbf7d0', sunTop: '#facc15', sunBottom: '#22c55e', sunGlow: '#1b3d25',
      musicPitchShift: 1.12,
    },
    {
      name: 'Cyber Citadel',
      thumbnail: '/assets/0001.jpg',
      skyTop: '#0b0418', skyBottom: '#2e0b3a', fogColor: '#130624', fogDensity: 0.0074,
      gridPrimary: '#ff2a85', gridSecondary: '#8b5cf6', gridFloor: '#0c0519',
      pillarBase: '#130926', pillarEmissiveA: '#ff2a85', pillarEmissiveB: '#38bdf8',
      ringColor: '#e879f9', dustColor: '#f5d0fe', sunTop: '#38bdf8', sunBottom: '#ff2a85', sunGlow: '#3d155c',
      musicPitchShift: 1.24,
    },
  ],
  outrun: [
    {
      name: 'London Circuit Highway',
      thumbnail: '/assets/game-level-london-circuit-03.jpg',
      skyTop: '#070b14', skyBottom: '#1c123d', fogColor: '#0b0c22', fogDensity: 0.0075,
      gridPrimary: '#00f5ff', gridSecondary: '#ff2a85', gridFloor: '#060918',
      pillarBase: '#0d1329', pillarEmissiveA: '#00f5ff', pillarEmissiveB: '#ff2a85',
      ringColor: '#00f5ff', dustColor: '#bae6fd', sunTop: '#ffe366', sunBottom: '#ff2a85', sunGlow: '#3d1952',
      musicPitchShift: 1.0,
    },
    {
      name: 'Desert Solar Canyon',
      thumbnail: '/assets/0001.jpg',
      skyTop: '#16080f', skyBottom: '#4f1e21', fogColor: '#291015', fogDensity: 0.0068,
      gridPrimary: '#ffb347', gridSecondary: '#ff5d6c', gridFloor: '#1a0a0e',
      pillarBase: '#291316', pillarEmissiveA: '#ffb347', pillarEmissiveB: '#ff5d6c',
      ringColor: '#fb923c', dustColor: '#fde68a', sunTop: '#fef08a', sunBottom: '#f97316', sunGlow: '#59201a',
      musicPitchShift: 1.14,
    },
    {
      name: 'Midnight Rain Tunnel',
      thumbnail: '/assets/maps/rain-tunnel.svg',
      skyTop: '#020612', skyBottom: '#0b1e3b', fogColor: '#040c1f', fogDensity: 0.0088,
      gridPrimary: '#38bdf8', gridSecondary: '#818cf8', gridFloor: '#030816',
      pillarBase: '#081229', pillarEmissiveA: '#38bdf8', pillarEmissiveB: '#818cf8',
      ringColor: '#60a5fa', dustColor: '#e0f2fe', sunTop: '#93c5fd', sunBottom: '#4f46e5', sunGlow: '#172554',
      musicPitchShift: 1.26,
    },
  ],
  titan: [
    {
      name: 'Reactor Core Bay',
      thumbnail: '/assets/maps/underground-vault.svg',
      skyTop: '#0b040a', skyBottom: '#2d0b1a', fogColor: '#12060d', fogDensity: 0.0068,
      gridPrimary: '#f43f5e', gridSecondary: '#fbbf24', gridFloor: '#0e060b',
      pillarBase: '#1b0b14', pillarEmissiveA: '#f43f5e', pillarEmissiveB: '#fbbf24',
      ringColor: '#f43f5e', dustColor: '#fecdd3', sunTop: '#fde047', sunBottom: '#e11d48', sunGlow: '#4c0519',
      musicPitchShift: 1.05,
    },
    {
      name: 'Titan Foundry',
      thumbnail: '/assets/game-level-london-circuit-03.jpg',
      skyTop: '#060714', skyBottom: '#2b1238', fogColor: '#0b0a1f', fogDensity: 0.0066,
      gridPrimary: '#f97316', gridSecondary: '#00f5ff', gridFloor: '#07081a',
      pillarBase: '#10122a', pillarEmissiveA: '#f97316', pillarEmissiveB: '#00f5ff',
      ringColor: '#fb923c', dustColor: '#fed7aa', sunTop: '#fde047', sunBottom: '#ea580c', sunGlow: '#431407',
      musicPitchShift: 1.15,
    },
    {
      name: 'Orbital Dreadnought',
      thumbnail: '/assets/11-35-01-842_720x720.webp',
      skyTop: '#03080d', skyBottom: '#1c1936', fogColor: '#050b14', fogDensity: 0.0072,
      gridPrimary: '#e11d48', gridSecondary: '#38bdf8', gridFloor: '#040a14',
      pillarBase: '#0a1626', pillarEmissiveA: '#e11d48', pillarEmissiveB: '#38bdf8',
      ringColor: '#f43f5e', dustColor: '#fecdd3', sunTop: '#fb7185', sunBottom: '#38bdf8', sunGlow: '#172554',
      musicPitchShift: 1.25,
    },
  ],
};

export interface MissionTargets {
  zombieTarget: number;
  droneTarget: number;
  surviveSec: number;
  boostCellTarget: number;
  takedownTarget: number;
  bossHp: number;
  bossCoreHp: number;
}

export function getMissionTargets(tier: LevelTierId): MissionTargets {
  if (tier >= 100000) {
    return { zombieTarget: 22, droneTarget: 8, surviveSec: 50, boostCellTarget: 8, takedownTarget: 8, bossHp: 2400, bossCoreHp: 620 };
  }
  if (tier >= 1000) {
    return { zombieTarget: 16, droneTarget: 6, surviveSec: 45, boostCellTarget: 7, takedownTarget: 6, bossHp: 1800, bossCoreHp: 460 };
  }
  if (tier >= 50) {
    return { zombieTarget: 14, droneTarget: 4, surviveSec: 40, boostCellTarget: 6, takedownTarget: 5, bossHp: 1350, bossCoreHp: 340 };
  }
  return { zombieTarget: 12, droneTarget: 3, surviveSec: 36, boostCellTarget: 5, takedownTarget: 4, bossHp: 1000, bossCoreHp: 250 };
}

export function getNextLevelTier(current: LevelTierId): LevelTierId {
  const order: LevelTierId[] = [1, 5, 10, 25, 50, 1000, 100000];
  const idx = order.indexOf(current);
  if (idx < 0 || idx === order.length - 1) return current;
  return order[idx + 1];
}

export interface DifficultyParams {
  effectiveLevel: number;
  speedMultiplier: number;
  spawnIntervalSec: number;
  enemyFireRate: number;
  scoreMultiplier: number;
  obstacleDensity: number;
  speedKmhBase: number;
}

export function computeDifficulty(tier: LevelTierId, elapsedSec: number): DifficultyParams {
  const safeElapsed = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const climbRate =
    tier === 1 ? 0.25 : tier === 5 ? 0.55 : tier === 10 ? 0.75 : tier === 25 ? 1.0 : tier === 50 ? 1.5 : tier === 1000 ? 18 : 650;
  const effectiveLevel = Math.min(9999999, Math.floor(tier + safeElapsed * climbRate));
  const norm = Math.min(1.15, Math.log10(Math.max(1, effectiveLevel)) / 5);

  return {
    effectiveLevel,
    speedMultiplier: 1.0 + norm * 1.55,
    spawnIntervalSec: Math.max(0.28, 1.15 - norm * 0.82),
    enemyFireRate: 0.08 + Math.pow(norm, 1.2) * 0.8,
    scoreMultiplier: Math.round(1 + norm * 9),
    obstacleDensity: norm > 0.72 ? 3 : norm > 0.34 ? 2 : 1,
    speedKmhBase: Math.round(240 + norm * 620),
  };
}
