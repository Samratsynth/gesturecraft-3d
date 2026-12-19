import { GameModeId, PlayerProgress, UnlockId } from '../types/game';
import { UNLOCK_CATALOG } from './levelScaling';

const PROGRESS_KEY = 'gesturecraft3d_progress_v1';
const CONSENT_KEY = 'gesturecraft3d_consent_v1';

const DEFAULT_PROGRESS: PlayerProgress = {
  xp: 0,
  coins: 0,
  unlocks: [],
  medkitCapacity: 2,
};

function canStore(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) !== 'declined';
  } catch {
    return false;
  }
}

export function loadPlayerProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS, unlocks: [] };
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const unlocks = Array.isArray(parsed.unlocks)
      ? parsed.unlocks.filter((id): id is UnlockId => typeof id === 'string' && id in UNLOCK_CATALOG)
      : [];
    const xp = Number.isFinite(parsed.xp) ? Math.max(0, Math.min(99_999_999, Math.floor(parsed.xp!))) : 0;
    const coins = Number.isFinite(parsed.coins) ? Math.max(0, Math.min(99_999_999, Math.floor(parsed.coins!))) : 0;
    const medkitCapacity = unlocks.includes('medkit_plus_one') ? 3 : 2;
    return { xp, coins, unlocks, medkitCapacity };
  } catch {
    return { ...DEFAULT_PROGRESS, unlocks: [] };
  }
}

export function savePlayerProgress(progress: PlayerProgress): void {
  if (!canStore()) return;
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* ignore storage limits */
  }
}

export function grantMissionRewards(
  mode: GameModeId,
  victory: boolean,
  stars: 0 | 1 | 2 | 3,
  score: number
): {
  updated: PlayerProgress;
  xpEarned: number;
  coinsEarned: number;
  newUnlock: { id: UnlockId; label: string } | null;
} {
  const current = loadPlayerProgress();
  const baseXp = victory ? (mode === 'titan' ? 420 : 220) + stars * 120 : 60;
  const bonusXp = Math.min(800, Math.floor(Math.max(0, score) / 50));
  const xpEarned = baseXp + bonusXp;
  const coinsEarned = victory ? (mode === 'titan' ? 280 : 120) + stars * 95 : 25;

  let newUnlock: { id: UnlockId; label: string } | null = null;
  const nextUnlocks = new Set<UnlockId>(current.unlocks);

  if (victory) {
    const candidateOrder: UnlockId[] =
      mode === 'canyon'
        ? ['emp_rail_launcher', 'golden_deagle', 'medkit_plus_one', 'chrome_bike_trail', 'phantom_cloak']
        : mode === 'outrun'
          ? ['chrome_bike_trail', 'emp_rail_launcher', 'medkit_plus_one', 'golden_deagle', 'phantom_cloak']
          : ['phantom_cloak', 'emp_rail_launcher', 'medkit_plus_one', 'golden_deagle', 'chrome_bike_trail'];

    const pick = candidateOrder.find((id) => !nextUnlocks.has(id));
    if (pick) {
      nextUnlocks.add(pick);
      newUnlock = { id: pick, label: UNLOCK_CATALOG[pick].label };
    }
  }

  const unlocksArr = Array.from(nextUnlocks);
  const updated: PlayerProgress = {
    xp: Math.min(99_999_999, current.xp + xpEarned),
    coins: Math.min(99_999_999, current.coins + coinsEarned),
    unlocks: unlocksArr,
    medkitCapacity: unlocksArr.includes('medkit_plus_one') ? 3 : 2,
  };

  savePlayerProgress(updated);
  return { updated, xpEarned, coinsEarned, newUnlock };
}
