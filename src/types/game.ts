export type GameState = 'HUB' | 'ARMORY' | 'CALIBRATION' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type GameModeId = 'canyon' | 'outrun' | 'titan';

export type WeaponId = 'deagle' | 'sniper' | 'shotgun' | 'smg' | 'rifle' | 'emp_launcher';

export type WeaponSkinId = 'standard' | 'golden' | 'chrome' | 'violet';

export type LevelTierId = 1 | 5 | 10 | 25 | 50 | 1000 | 100000;

export type LegalDocId = 'privacy' | 'terms' | 'cookies';

export type ThemeId = 'cyberpunk' | 'synthwave' | 'cosmic';

export type InputMode = 'mouse' | 'gesture';

export type GestureType =
  | 'NONE'
  | 'AIM'
  | 'FIRE'
  | 'SHIELD'
  | 'SWITCH'
  | 'MEDKIT'
  | 'SLOWMO'
  | 'LAUNCH';

export type TrackerEngineStatus =
  | 'OFFLINE'
  | 'REQUESTING_CAMERA'
  | 'LOADING_MODEL'
  | 'MEDIAPIPE_CDN'
  | 'MEDIAPIPE_LOCAL'
  | 'CAMERA_MOTION'
  | 'DENIED'
  | 'UNSUPPORTED';

export type VoiceStatus = 'OFF' | 'LISTENING' | 'UNSUPPORTED' | 'DENIED';

export type UnlockId =
  | 'golden_deagle'
  | 'chrome_bike_trail'
  | 'phantom_cloak'
  | 'medkit_plus_one'
  | 'emp_rail_launcher';

export interface PlayerProgress {
  xp: number;
  coins: number;
  unlocks: UnlockId[];
  medkitCapacity: number;
}

export interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

export interface CalibrationChecks {
  aim: boolean;
  fire: boolean;
  shield: boolean;
  launch: boolean;
}

export interface MapZoneSpec {
  name: string;
  thumbnail: string;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  gridPrimary: string;
  gridSecondary: string;
  gridFloor: string;
  pillarBase: string;
  pillarEmissiveA: string;
  pillarEmissiveB: string;
  ringColor: string;
  dustColor: string;
  sunTop: string;
  sunBottom: string;
  sunGlow: string;
  musicPitchShift: number;
}

export interface GameModeMeta {
  id: GameModeId;
  code: string;
  title: string;
  genre: string;
  description: string;
  controls: {
    gesture: string;
    fallback: string;
  };
  maps: string[];
  accent: string;
  thumbnail: string;
  minSuggestedLevel?: number;
}

export interface LevelTierMeta {
  id: LevelTierId;
  label: string;
  rank: string;
  tagline: string;
  badgeColor: string;
}

export interface ObjectiveItem {
  label: string;
  current: number;
  target: number;
  done: boolean;
}

export interface MissionRewards {
  xpEarned: number;
  coinsEarned: number;
  newUnlock: { id: UnlockId; label: string } | null;
}

export interface MissionOutcome {
  victory: boolean;
  gameMode: GameModeId;
  levelStart: LevelTierId;
  levelReached: number;
  nextLevelTier: LevelTierId;
  score: number;
  bestScore: number;
  peakCombo: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  accuracy: number;
  timeSeconds: number;
  remainingHp: number;
  stars: 0 | 1 | 2 | 3;
  rewards: MissionRewards;
}

export interface FloatingPopup {
  id: number;
  xPct: number;
  yPct: number;
  text: string;
  color: string;
  life: number;
}

export interface LockBox {
  id: number;
  xPct: number;
  yPct: number;
  sizePx: number;
  locked: boolean;
  kind: 'zombie' | 'drone' | 'orb' | 'medkit' | 'guard' | 'crate' | 'core';
}

export interface RadarBlip {
  id: number;
  xNorm: number; // -1..1 relative to arena
  zNorm: number; // -1..1 relative to arena
  facingDir: 1 | -1;
  kind: 'player' | 'guard' | 'medkit';
}

export interface BossCoreStatus {
  id: 'left' | 'chest' | 'right';
  label: string;
  hp: number;
  maxHp: number;
  destroyed: boolean;
}

export interface BossHudState {
  name: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  laserCharging: boolean;
  laserSweeping: boolean;
  cores: BossCoreStatus[];
}

export interface HudSnapshot {
  gameState: GameState;
  gameMode: GameModeId;
  weapon: WeaponId;
  weaponSkin: WeaponSkinId;
  levelTier: LevelTierId;
  levelCurrent: number;
  themeId: ThemeId;
  inputMode: InputMode;
  trackerStatus: TrackerEngineStatus;
  voiceStatus: VoiceStatus;
  lastVoiceCommand: string;
  activeGesture: GestureType;
  launchHoldProgress: number;
  score: number;
  bestScore: number;
  combo: number;
  peakCombo: number;
  comboTimer: number;
  hp: number;
  shieldEnergy: number;
  weaponEnergy: number;
  medkitCharges: number;
  medkitMax: number;
  shieldActive: boolean;
  nitroActive: boolean;
  cloakActive: boolean;
  slowMoActive: boolean;
  thermalActive: boolean;
  slowMoEnergy: number;
  reloadFlash: number;
  hyperCarActive: boolean;
  upgradeBanner: string | null;
  mapName: string;
  mapThumbnail: string;
  mapBanner: string | null;
  mapIndex: number;
  objectives: ObjectiveItem[];
  missionProgress: number;
  kills: number;
  speedKmh: number;
  targetLocked: boolean;
  hitMarker: number;
  fps: number;
  joltReady: boolean;
  activeDebris: number;
  assetProgress: number;
  assetsReady: boolean;
  loadedModels: number;
  muted: boolean;
  webglError: string | null;
  damageFlash: number;
  healFlash: number;
  finishFlash: number;
  scopeZoom: boolean;
  boss: BossHudState | null;
  outcome: MissionOutcome | null;
  popups: FloatingPopup[];
  lockBoxes: LockBox[];
  radarBlips: RadarBlip[];
  playerProgress: PlayerProgress;
}

export interface ReticleUpdate {
  nx: number;
  ny: number;
  firing: boolean;
  shieldActive: boolean;
  targetLocked: boolean;
  hitMarker: number;
  lastShotSide: -1 | 1;
  recoilPulse: number;
  weapon: WeaponId;
  scopeZoom: boolean;
}

export interface ThemePreset {
  id: ThemeId;
  label: string;
  shortLabel: string;
  tagline: string;
  three: {
    skyTop: string;
    skyBottom: string;
    fogColor: string;
    fogDensity: number;
    gridPrimary: string;
    gridSecondary: string;
    gridFloor: string;
    pillarBase: string;
    pillarEmissiveA: string;
    pillarEmissiveB: string;
    ringColor: string;
    dustColor: string;
    sunTop: string;
    sunBottom: string;
    sunGlow: string;
    laserLeft: string;
    laserRight: string;
    ambientColor: string;
    keyLightColor: string;
    accentLightColor: string;
  };
  css: {
    accentPrimary: string;
    accentSecondary: string;
    accentSoft: string;
    hudSurface: string;
    hudBorder: string;
    textPrimary: string;
    textMuted: string;
    horizonTint: string;
  };
}
