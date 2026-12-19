import { forwardRef, useImperativeHandle, useRef } from 'react';
import { HudSnapshot } from '../types/game';

export interface CockpitHUDHandle {
  triggerRecoil: (side: -1 | 1, aimX: number, aimY: number, firing: boolean) => void;
}

interface CockpitHUDProps {
  hud: HudSnapshot;
  onTouchFire: (firing: boolean) => void;
  onTouchShield: (active: boolean) => void;
  onUseMedkit: () => void;
}

export const CockpitHUD = forwardRef<CockpitHUDHandle, CockpitHUDProps>(function CockpitHUD(
  { hud, onTouchFire, onTouchShield, onUseMedkit },
  ref
) {
  const leftCannonRef = useRef<HTMLDivElement>(null);
  const rightCannonRef = useRef<HTMLDivElement>(null);
  const leftFlashRef = useRef<SVGCircleElement>(null);
  const rightFlashRef = useRef<SVGCircleElement>(null);

  useImperativeHandle(ref, () => ({
    triggerRecoil: (side, aimX, aimY, firing) => {
      const leftEl = leftCannonRef.current;
      const rightEl = rightCannonRef.current;
      if (!leftEl || !rightEl) return;

      const tiltX = aimX * 14;
      const tiltY = aimY * 8;
      const isLeftKick = firing && side < 0;
      const isRightKick = firing && side > 0;

      leftEl.style.transform = `translate3d(${tiltX * 0.4}px, ${tiltY * 0.4 + (isLeftKick ? 14 : 0)}px, 0) rotate(${tiltX * 0.45}deg)`;
      rightEl.style.transform = `translate3d(${tiltX * 0.4}px, ${tiltY * 0.4 + (isRightKick ? 14 : 0)}px, 0) rotate(${tiltX * 0.45}deg)`;

      if (leftFlashRef.current) leftFlashRef.current.style.opacity = isLeftKick ? '0.95' : '0';
      if (rightFlashRef.current) rightFlashRef.current.style.opacity = isRightKick ? '0.95' : '0';
    },
  }));

  const hpHealthy = hud.hp > 45;
  const hpColor = hpHealthy ? '#22c55e' : '#ef4444';
  const hpGlow = hpHealthy ? 'rgba(34, 197, 94, 0.6)' : 'rgba(239, 68, 68, 0.72)';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col justify-end">
      {/* Twin Plasma Cannons (shown in Canyon Strike, Titan Mech Arena & Calibration) */}
      {(hud.gameMode === 'canyon' || hud.gameMode === 'titan' || hud.gameState === 'CALIBRATION') && (
        <div className="relative mx-auto flex w-full max-w-[1440px] items-end justify-between px-1 sm:px-6">
          <div
            ref={leftCannonRef}
            className="cannon-left -mb-10 w-28 origin-bottom sm:-mb-12 sm:w-44 md:w-52"
            aria-hidden="true"
          >
            <svg viewBox="0 0 220 190" fill="none" className="w-full">
              <circle
                ref={leftFlashRef}
                cx="148"
                cy="28"
                r="22"
                fill={hud.weapon === 'sniper' ? '#fef08a' : 'var(--accent-primary)'}
                opacity="0"
                style={{ filter: 'blur(6px)' }}
              />
              <path
                d="M36 190L96 36L164 24L188 46L134 190H36Z"
                fill="#0b1120"
                stroke={hud.playerProgress.unlocks.includes('golden_deagle') && hud.weapon === 'deagle' ? '#facc15' : 'var(--accent-primary)'}
                strokeWidth="2.5"
              />
              <path d="M108 46L66 154" stroke="var(--accent-primary)" strokeWidth="4" />
              <rect x="126" y="18" width="34" height="12" rx="2" transform="rotate(-12 126 18)" fill="var(--accent-primary)" />
            </svg>
          </div>

          <div
            ref={rightCannonRef}
            className="cannon-right -mb-10 w-28 origin-bottom sm:-mb-12 sm:w-44 md:w-52"
            aria-hidden="true"
          >
            <svg viewBox="0 0 220 190" fill="none" className="w-full">
              <circle
                ref={rightFlashRef}
                cx="72"
                cy="28"
                r="22"
                fill={hud.weapon === 'sniper' ? '#fef08a' : 'var(--accent-secondary)'}
                opacity="0"
                style={{ filter: 'blur(6px)' }}
              />
              <path
                d="M184 190L124 36L56 24L32 46L86 190H184Z"
                fill="#0b1120"
                stroke={hud.playerProgress.unlocks.includes('golden_deagle') && hud.weapon === 'deagle' ? '#facc15' : 'var(--accent-secondary)'}
                strokeWidth="2.5"
              />
              <path d="M112 46L154 154" stroke="var(--accent-secondary)" strokeWidth="4" />
              <rect x="60" y="11" width="34" height="12" rx="2" transform="rotate(12 60 11)" fill="var(--accent-secondary)" />
            </svg>
          </div>
        </div>
      )}

      {/* Bottom Dual-Bar Cockpit Console */}
      <div className="pointer-events-auto relative mx-auto w-full max-w-5xl px-2 pb-2 sm:px-4 sm:pb-3">
        <div className="grid grid-cols-1 gap-3 border border-slate-700 bg-[#0B1120] px-4 py-3 sm:grid-cols-3 sm:items-center sm:gap-5 sm:px-6">
          {/* Left: Health Bar (red/green glow) + EMP Shield Bar (blue glow) */}
          <div className="space-y-2">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold tracking-wider uppercase">
                <span style={{ color: hpColor }}>Health (HP)</span>
                <span className="tabular-nums text-[var(--text-primary)]">{hud.hp} / 100</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden bg-white/10">
                <div
                  className="h-full transition-[width] duration-150"
                  style={{
                    width: `${hud.hp}%`,
                    backgroundColor: hpColor,
                    boxShadow: `0 0 12px ${hpGlow}`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold tracking-wider uppercase">
                <span className="text-sky-400">
                  {hud.shieldActive ? 'EMP Shield Active' : 'EMP Shield'}
                </span>
                <span className="tabular-nums text-[var(--text-primary)]">{hud.shieldEnergy}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden bg-white/10">
                <div
                  className="h-full transition-[width] duration-100"
                  style={{
                    width: `${hud.shieldEnergy}%`,
                    background: 'linear-gradient(90deg, #0ea5e9, #38bdf8)',
                    boxShadow: '0 0 12px rgba(56, 189, 248, 0.65)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Center: Score, Multiplier, Weapon Switch / Vehicle Badge */}
          <div className="flex flex-col items-center text-center">
            <div className="flex items-baseline gap-2.5">
              <span className="tabular-nums text-2xl font-extrabold tracking-wide text-[var(--text-primary)] sm:text-3xl">
                {hud.score.toLocaleString()}
              </span>
              <span
                className="tabular-nums px-2 py-0.5 text-xs font-extrabold"
                style={{
                  color: hud.combo > 1 ? 'var(--accent-secondary)' : 'var(--text-muted)',
                  border: `1px solid ${hud.combo > 1 ? 'var(--accent-secondary)' : 'rgba(255,255,255,0.2)'}`,
                }}
              >
                x{hud.combo}
              </span>
            </div>

            <div className="mt-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {hud.gameMode === 'outrun'
                ? hud.hyperCarActive ? 'Vehicle: Neon Hyper-Car (L5+)' : 'Vehicle: Neon Racer (L5+ Hyper-Car)'
                : (hud.gameMode === 'canyon' || hud.gameMode === 'titan') && hud.gameState === 'PLAYING'
                  ? `Active: ${hud.weapon.replace('_', ' ').toUpperCase()}`
                  : `Best: ${hud.bestScore.toLocaleString()}`}
            </div>
          </div>

          {/* Right: Emergency Medkit Slot + Charge + Touch Controls */}
          <div className="space-y-2">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)]">
                <span>{hud.gameMode === 'outrun' ? 'Nitro Charge' : 'Weapon / Dash Energy'}</span>
                <span className="tabular-nums text-[var(--text-primary)]">{hud.weaponEnergy}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden bg-white/10">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${hud.weaponEnergy}%`,
                    backgroundColor: 'var(--accent-secondary)',
                  }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px]">
              {/* Emergency Medkit Slot */}
              <button
                type="button"
                onClick={onUseMedkit}
                disabled={hud.medkitCharges <= 0 || hud.hp >= 100 || hud.gameState !== 'PLAYING'}
                className="neu-btn flex min-h-[32px] cursor-pointer items-center gap-1.5 px-2.5 text-[10px] font-extrabold uppercase tracking-wider disabled:opacity-45"
                style={{ color: '#4ade80' }}
                title="Use Medkit (+35 HP) — Key H or voice 'Heal'"
              >
                <span>+HP</span>
                <span className="tabular-nums">
                  {hud.medkitCharges}/{hud.medkitMax} [H]
                </span>
              </button>

              {hud.gameState === 'PLAYING' && (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onPointerDown={() => onTouchFire(true)}
                    onPointerUp={() => onTouchFire(false)}
                    onPointerLeave={() => onTouchFire(false)}
                    className="neu-btn min-h-[32px] cursor-pointer px-2.5 text-[10px] font-extrabold uppercase text-[var(--accent-secondary)]"
                  >
                    {hud.gameMode === 'outrun' ? 'Nitro' : 'Fire'}
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => onTouchShield(true)}
                    onPointerUp={() => onTouchShield(false)}
                    onPointerLeave={() => onTouchShield(false)}
                    className="neu-btn min-h-[32px] cursor-pointer px-2.5 text-[10px] font-extrabold uppercase text-sky-400"
                  >
                    {hud.gameMode === 'outrun' ? 'Shield' : 'EMP'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
