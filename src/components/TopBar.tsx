import { THEME_ORDER, THEME_PRESETS } from '../themes/presets';
import { GameState, InputMode, ThemeId } from '../types/game';

interface TopBarProps {
  themeId: ThemeId;
  gameState: GameState;
  inputMode: InputMode;
  voiceStatus: 'OFF' | 'LISTENING' | 'UNSUPPORTED' | 'DENIED';
  muted: boolean;
  fps: number;
  joltReady: boolean;
  levelCurrent: number;
  onSelectTheme: (id: ThemeId) => void;
  onToggleInput: () => void;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onOpenHub: () => void;
  onOpenArmory: () => void;
  onOpenCalibration: () => void;
  onLaunchMissions: () => void;
}

export function TopBar({
  themeId,
  gameState,
  inputMode,
  voiceStatus,
  muted,
  fps,
  joltReady,
  levelCurrent,
  onSelectTheme,
  onToggleInput,
  onToggleVoice,
  onToggleMute,
  onTogglePause,
  onOpenHub,
  onOpenArmory,
  onOpenCalibration,
  onLaunchMissions,
}: TopBarProps) {
  const navItems: Array<{ label: string; active: boolean; onClick: () => void }> = [
    { label: 'Command Hub', active: gameState === 'HUB', onClick: onOpenHub },
    { label: 'Armory', active: gameState === 'ARMORY', onClick: onOpenArmory },
    { label: 'Calibration', active: gameState === 'CALIBRATION', onClick: onOpenCalibration },
    { label: 'Missions', active: gameState === 'PLAYING' || gameState === 'PAUSED', onClick: onLaunchMissions },
  ];

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 min-h-[56px] px-3 py-2.5 sm:px-5 sm:py-3">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3">
        {/* Left: Brand Identity */}
        <button
          type="button"
          onClick={onOpenHub}
          className="pointer-events-auto flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap border border-slate-700 bg-[#0B1120] px-3 py-1.5 text-left"
        >
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 shrink-0 rotate-45"
            style={{
              background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
              boxShadow: '0 0 10px var(--accent-primary)',
            }}
          />
          <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)] sm:text-sm">
            GestureCraft <span style={{ color: 'var(--accent-primary)' }}>3D</span>
          </span>
          {gameState === 'PLAYING' && (
            <span
              className="tabular-nums hidden border-l border-white/15 pl-2 text-[10px] font-bold uppercase 2xl:inline"
              style={{ color: 'var(--accent-secondary)' }}
            >
              LVL {levelCurrent.toLocaleString()}
            </span>
          )}
        </button>

        {/* Center: Theme Pills + Page Navigation */}
        <div className="pointer-events-auto flex min-w-0 items-center justify-center gap-1.5">
          <nav
            aria-label="Visual Theme Presets"
            className="hidden shrink-0 items-center gap-0.5 border border-slate-700 bg-[#0B1120] p-1 sm:flex"
          >
            {THEME_ORDER.map((id, idx) => {
              const preset = THEME_PRESETS[id];
              const active = themeId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTheme(id)}
                  aria-pressed={active}
                  title={`Switch to ${preset.label} (Key ${idx + 1})`}
                  className="neu-btn min-h-[28px] cursor-pointer whitespace-nowrap px-2 py-1 text-[10px] font-bold tracking-wide"
                  style={{
                    color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                  }}
                >
                  <span className="hidden xl:inline">{preset.label}</span>
                  <span className="xl:hidden">{preset.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          <nav
            aria-label="Page Navigation"
            className="hidden shrink-0 items-center gap-0.5 border border-slate-700 bg-[#0B1120] p-1 lg:flex"
          >
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                aria-current={item.active ? 'page' : undefined}
                className="cursor-pointer whitespace-nowrap px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider transition-colors"
                style={{
                  color: item.active ? 'var(--accent-primary)' : 'var(--text-muted)',
                  background: item.active ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Right: Green 60 FPS // JOLT PHYSICS Badge + Compact Utility Toggles */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          <div
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap border border-emerald-500/60 bg-[#0B1120] px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-400 md:flex"
            aria-label={`${fps} FPS, Jolt Physics ${joltReady ? 'Active' : 'Initializing'}`}
          >
            <span
              className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-400"
              style={{ boxShadow: '0 0 8px #4ade80' }}
            />
            <span className="tabular-nums">{Math.max(1, fps)} FPS</span>
            <span className="hidden text-emerald-300/75 2xl:inline">// JOLT PHYSICS</span>
          </div>

          <div className="flex shrink-0 items-center gap-0.5 border border-slate-700 bg-[#0B1120] p-1">
            <button
              type="button"
              onClick={onToggleInput}
              className="min-h-[28px] cursor-pointer whitespace-nowrap px-2 text-[10px] font-bold uppercase transition-colors hover:text-[var(--text-primary)]"
              style={{
                color: inputMode === 'gesture' ? 'var(--accent-primary)' : 'var(--text-muted)',
                background: inputMode === 'gesture' ? 'var(--accent-soft)' : 'transparent',
              }}
              aria-pressed={inputMode === 'gesture'}
              title="Toggle Webcam Hand Tracking"
            >
              {inputMode === 'gesture' ? 'Cam On' : 'Cam'}
            </button>
            <button
              type="button"
              onClick={onToggleVoice}
              className="min-h-[28px] cursor-pointer whitespace-nowrap border-l border-white/15 px-2 text-[10px] font-bold uppercase transition-colors hover:text-[var(--text-primary)]"
              style={{
                color:
                  voiceStatus === 'LISTENING'
                    ? '#4ade80'
                    : voiceStatus === 'DENIED'
                      ? 'var(--accent-secondary)'
                      : 'var(--text-muted)',
              }}
              aria-pressed={voiceStatus === 'LISTENING'}
              title="Web Speech API Voice Commands"
            >
              {voiceStatus === 'LISTENING' ? 'Mic On' : 'Mic'}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="min-h-[28px] cursor-pointer whitespace-nowrap border-l border-white/15 px-2 text-[10px] font-bold uppercase transition-colors hover:text-[var(--text-primary)]"
              style={{ color: muted ? 'var(--accent-secondary)' : 'var(--text-primary)' }}
              title="Toggle Audio Synth (Key M)"
            >
              {muted ? 'Mute' : 'SFX'}
            </button>
            {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
              <button
                type="button"
                onClick={onTogglePause}
                className="min-h-[28px] cursor-pointer whitespace-nowrap border-l border-white/15 px-2 text-[10px] font-bold uppercase text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                title="Pause or Resume (P / Esc)"
              >
                {gameState === 'PAUSED' ? 'Resume' : 'Pause'}
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
