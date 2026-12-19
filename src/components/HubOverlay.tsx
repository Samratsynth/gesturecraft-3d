import { PointerEvent, useState } from 'react';
import { GAME_MODES, LEVEL_TIERS } from '../game/levelScaling';
import { GameModeId, GameModeMeta, LegalDocId, LevelTierId } from '../types/game';

interface HubOverlayProps {
  selectedMode: GameModeId;
  selectedLevel: LevelTierId;
  xp: number;
  coins: number;
  unlockCount: number;
  lastVoiceCommand: string;
  onSelectMode: (mode: GameModeId) => void;
  onSelectLevel: (tier: LevelTierId) => void;
  onOpenArmory: () => void;
  onStartCalibration: () => void;
  onInstantPlay: () => void;
  onOpenLegal: (doc: LegalDocId) => void;
}

function TiltModeCard({
  mode,
  active,
  onSelect,
}: {
  mode: GameModeMeta;
  active: boolean;
  onSelect: () => void;
}) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMove = (e: PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 7, ry: x * 8 });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  return (
    <button
      type="button"
      onClick={onSelect}
      onPointerMove={handleMove}
      onPointerLeave={resetTilt}
      aria-pressed={active}
      className="neu-card flex cursor-pointer flex-col justify-between p-4 text-left"
      style={{
        borderColor: active ? mode.accent : 'rgba(255,255,255,0.1)',
        transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) ${
          active ? 'translateY(1px)' : ''
        }`,
      }}
    >
      <div>
        <div
          className="relative -mx-4 -mt-4 mb-3 overflow-hidden border-b border-white/10"
          style={{
            background:
              'radial-gradient(circle at 50% 30%, rgba(56, 189, 248, 0.22), rgba(7, 11, 20, 0.96) 72%)',
          }}
        >
          <img
            src={mode.thumbnail}
            alt={`${mode.title} map preview`}
            className="block h-24 w-full object-cover"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fallbackApplied) return;
              img.dataset.fallbackApplied = '1';
              img.src =
                mode.id === 'outrun'
                  ? '/assets/maps/neon-highway.svg'
                  : mode.id === 'titan'
                    ? '/assets/maps/underground-vault.svg'
                    : '/assets/maps/neon-canyon.svg';
            }}
          />
          <span
            className="absolute left-2.5 top-2 border border-slate-700 bg-[#0B1120] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-widest"
            style={{ color: mode.accent }}
          >
            {mode.code}
          </span>
          <span className="absolute right-2.5 top-2 border border-slate-700 bg-[#0B1120] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-200">
            {mode.genre}
          </span>
        </div>
        <h2 className="text-base font-extrabold uppercase tracking-wide text-[var(--text-primary)]">
          {mode.title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{mode.description}</p>
      </div>

      <div className="mt-3 border-t border-white/10 pt-2 text-[10px] leading-snug text-[var(--text-muted)]">
        <div>
          <strong className="text-[var(--text-primary)]">Hand:</strong> {mode.controls.gesture}
        </div>
        <div className="mt-0.5">
          <strong className="text-[var(--text-primary)]">Keys:</strong> {mode.controls.fallback}
        </div>
      </div>
    </button>
  );
}

export function HubOverlay({
  selectedMode,
  selectedLevel,
  xp,
  coins,
  unlockCount,
  lastVoiceCommand,
  onSelectMode,
  onSelectLevel,
  onOpenArmory,
  onStartCalibration,
  onInstantPlay,
  onOpenLegal,
}: HubOverlayProps) {
  return (
    <section
      aria-label="GestureCraft 3D Arcade Hub"
      className="fixed inset-0 z-20 flex flex-col items-center justify-start overflow-y-auto px-3 pb-16 pt-24 sm:px-6 sm:pb-14 sm:pt-24"
    >
      <div className="panel-enter my-auto w-full max-w-5xl border border-slate-700 bg-[#0B1120] p-4 shadow-2xl sm:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div
              className="text-[11px] font-bold uppercase tracking-widest"
              style={{ color: 'var(--accent-primary)' }}
            >
              3-Game Gesture Arcade Hub
            </div>
            <h1 className="text-2xl font-extrabold uppercase tracking-wide text-[var(--text-primary)] sm:text-3xl">
              Select Mission & Threat Level
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="border border-cyan-500/50 bg-[#0F172A] px-2.5 py-1 text-cyan-300 tabular-nums">
              {xp.toLocaleString()} XP
            </span>
            <span className="border border-amber-500/50 bg-[#0F172A] px-2.5 py-1 text-amber-300 tabular-nums">
              {coins.toLocaleString()} Coins
            </span>
            <span className="border border-violet-500/50 bg-[#0F172A] px-2.5 py-1 text-violet-300 tabular-nums">
              {unlockCount}/5 Unlocks
            </span>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span>
            7-Gesture Engine: ✊ Fist Launch/Reload · ☝️ Aim · 🤏 Pinch Fire · ✋ Palm Shield/Swipe ·
            ✌️ Switch/Shuriken · 🤟 Medkit · 🖖 Slow-Mo/Thermal
          </span>
          {lastVoiceCommand && (
            <span className="text-emerald-400">Heard: &quot;{lastVoiceCommand}&quot;</span>
          )}
        </div>

        {/* 3 Game Modes with 3D Tilt / Parallax Perspective */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {GAME_MODES.map((mode) => (
            <TiltModeCard
              key={mode.id}
              mode={mode}
              active={selectedMode === mode.id}
              onSelect={() => onSelectMode(mode.id)}
            />
          ))}
        </div>

        {/* Solid Matte Difficulty / Level Tier Selector */}
        <div className="relative mt-5 overflow-hidden border border-slate-700 bg-[#0F172A] p-3">
          <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-200">
            <span>Select Level · Difficulty / Starting Tier</span>
            <span className="hidden text-[10px] font-semibold text-cyan-300/90 sm:inline">
              London Circuit · Canyon Ruins · Cyber Variant
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {LEVEL_TIERS.map((tier) => {
              const active = selectedLevel === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => onSelectLevel(tier.id)}
                  aria-pressed={active}
                  className="neu-btn cursor-pointer p-3 text-left"
                  style={{
                    borderColor: active ? tier.badgeColor : undefined,
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="tabular-nums text-xs font-extrabold text-[var(--text-primary)]">
                      {tier.label}
                    </span>
                    <span
                      className="text-[9px] font-extrabold uppercase tracking-wider"
                      style={{ color: tier.badgeColor }}
                    >
                      {tier.rank}
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] leading-tight text-[var(--text-muted)]">
                    {tier.tagline}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tactile Launch Actions */}
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onStartCalibration}
            className="neu-cta min-h-[48px] flex-1 cursor-pointer px-5 py-3 text-sm font-extrabold uppercase tracking-wider"
          >
            Calibrate & Launch
          </button>
          <button
            type="button"
            onClick={onOpenArmory}
            className="neu-btn min-h-[48px] cursor-pointer px-5 py-3 text-sm font-extrabold uppercase tracking-wider text-cyan-300"
          >
            3D Armory & Loadout
          </button>
          <button
            type="button"
            onClick={onInstantPlay}
            className="neu-btn min-h-[48px] cursor-pointer px-5 py-3 text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]"
          >
            Instant Play
          </button>
        </div>

        {/* Slim Legal Links Footer */}
        <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[11px] text-[var(--text-muted)]">
          <span>GestureCraft 3D · #DeployWithEmbarko</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="cursor-pointer hover:text-[var(--accent-primary)] hover:underline"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="cursor-pointer hover:text-[var(--accent-primary)] hover:underline"
            >
              Terms of Use
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('cookies')}
              className="cursor-pointer hover:text-[var(--accent-primary)] hover:underline"
            >
              Cookie Policy
            </button>
          </div>
        </footer>
      </div>
    </section>
  );
}
