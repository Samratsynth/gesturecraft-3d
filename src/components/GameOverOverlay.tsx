import { GAME_MODES } from '../game/levelScaling';
import { MissionOutcome } from '../types/game';
import { FistProgressRing } from './FistProgressRing';

interface GameOverOverlayProps {
  outcome: MissionOutcome;
  fistHoldProgress: number;
  onNextLevel: () => void;
  onReplay: () => void;
  onSwitchGame: () => void;
}

export function GameOverOverlay({
  outcome,
  fistHoldProgress,
  onNextLevel,
  onReplay,
  onSwitchGame,
}: GameOverOverlayProps) {
  const modeMeta = GAME_MODES.find((m) => m.id === outcome.gameMode);

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="outcome-title"
      className="fixed inset-0 z-20 flex items-start justify-center overflow-y-auto px-4 pb-32 pt-24"
    >
      <div className="panel-enter my-auto w-full max-w-xl rounded-sm border border-slate-700 bg-[#0B1120] p-6 text-center shadow-2xl sm:p-7">
        <div
          className="text-xs font-bold uppercase tracking-widest"
          style={{
            color: outcome.victory ? '#4ade80' : 'var(--accent-secondary)',
          }}
        >
          {modeMeta?.title ?? 'Arcade'} · {outcome.victory ? 'Objectives Complete' : 'Run Terminated'}
        </div>

        <h2
          id="outcome-title"
          className="mt-1 text-3xl font-extrabold uppercase tracking-wide text-[var(--text-primary)]"
          style={{
            textShadow: outcome.victory ? '0 0 24px rgba(74, 222, 128, 0.5)' : undefined,
          }}
        >
          {outcome.victory ? 'Mission Accomplished' : 'Game Over'}
        </h2>

        {/* 3D Rotating Reward Badge + 1-3 Stars Celebration Row */}
        {outcome.victory && (
          <div className="mt-3 flex flex-col items-center gap-2">
            <div
              aria-hidden="true"
              className="reward-badge-3d flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-300 bg-gradient-to-br from-amber-400/40 via-cyan-400/30 to-pink-500/40 text-2xl shadow-[0_0_24px_rgba(250,204,21,0.45)]"
            >
              ★
            </div>
            <div className="flex items-center justify-center gap-2 text-3xl" aria-label={`${outcome.stars} out of 3 stars`}>
              {[1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  style={{
                    color: idx <= outcome.stars ? '#facc15' : 'rgba(255,255,255,0.18)',
                    textShadow: idx <= outcome.stars ? '0 0 18px rgba(250, 204, 21, 0.7)' : 'none',
                  }}
                >
                  ★
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5 text-left sm:grid-cols-3">
          <StatBox label="Final Score" value={outcome.score.toLocaleString()} accent />
          <StatBox label="Accuracy" value={`${outcome.accuracy}%`} />
          <StatBox label="Remaining HP" value={`${outcome.remainingHp}%`} />
          <StatBox label="Max Combo" value={`x${outcome.peakCombo}`} />
          <StatBox label="Level Reached" value={`LVL ${outcome.levelReached.toLocaleString()}`} />
          <StatBox label="Time" value={`${outcome.timeSeconds}s`} />
        </div>

        {/* Rewards Unlocked */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 border-y border-slate-700 py-3 text-xs font-bold">
          <span className="border border-cyan-500/50 bg-[#0F172A] px-3 py-1 text-cyan-300">
            +{outcome.rewards.xpEarned} XP
          </span>
          <span className="border border-amber-500/50 bg-[#0F172A] px-3 py-1 text-amber-300">
            +{outcome.rewards.coinsEarned} Neon Coins
          </span>
          {outcome.rewards.newUnlock && (
            <span className="border border-emerald-500/60 bg-[#0F172A] px-3 py-1 text-emerald-300">
              Unlocked: {outcome.rewards.newUnlock.label}
            </span>
          )}
        </div>

        {/* Fist 0.8s Hold Ring */}
        <div className="mt-4 flex items-center justify-center gap-3 text-xs font-bold text-[var(--accent-primary)]">
          <FistProgressRing progress={fistHoldProgress} size={50} label="✊" />
          <span className="text-left">
            {outcome.victory
              ? `Hold Fist ✊ (0.8s) for Next Level (LVL ${outcome.nextLevelTier.toLocaleString()})`
              : 'Hold Fist ✊ (0.8s) to Replay Mission'}
          </span>
        </div>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          {outcome.victory && (
            <button
              type="button"
              onClick={onNextLevel}
              className="neu-cta min-h-[46px] flex-1 cursor-pointer px-5 py-3 text-sm font-extrabold uppercase tracking-wider"
            >
              Next Level
            </button>
          )}
          <button
            type="button"
            onClick={onReplay}
            className={
              outcome.victory
                ? 'neu-btn min-h-[46px] cursor-pointer px-5 py-3 text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]'
                : 'neu-cta min-h-[46px] flex-1 cursor-pointer px-5 py-3 text-sm font-extrabold uppercase tracking-wider'
            }
          >
            Replay
          </button>
          <button
            type="button"
            onClick={onSwitchGame}
            className="neu-btn min-h-[46px] cursor-pointer px-5 py-3 text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]"
          >
            Switch Game
          </button>
        </div>
      </div>
    </section>
  );
}

function StatBox({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="border border-slate-700 bg-[#0F172A] px-3 py-2">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {label}
      </div>
      <div
        className="tabular-nums mt-0.5 text-base font-extrabold"
        style={{ color: accent ? 'var(--accent-primary)' : 'var(--text-primary)' }}
      >
        {value}
      </div>
    </div>
  );
}
