import { WEAPON_LIST } from '../game/weapons';
import { BossHudState, GameModeId, WeaponId } from '../types/game';

interface ArenaWidgetsProps {
  gameMode: GameModeId;
  speedKmh: number;
  hyperCarActive: boolean;
  boss: BossHudState | null;
  activeWeapon: WeaponId;
  empUnlocked: boolean;
  joltReady: boolean;
  activeDebris: number;
  onSelectWeapon: (w: WeaponId) => void;
  visible: boolean;
}

export function ArenaWidgets({
  gameMode,
  speedKmh,
  hyperCarActive,
  boss,
  activeWeapon,
  empUnlocked,
  joltReady,
  activeDebris,
  onSelectWeapon,
  visible,
}: ArenaWidgetsProps) {
  if (!visible) return null;

  return (
    <>
      {/* Jolt Physics Live Telemetry Chip (subtle bottom-left) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-3 bottom-36 z-20 hidden border border-slate-700 bg-[#0B1120] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] sm:left-5 md:block"
      >
        <span style={{ color: joltReady ? '#4ade80' : '#ffb347' }}>●</span>{' '}
        {joltReady ? `Jolt WASM · ${activeDebris} Bodies` : 'Physics Loading'}
      </div>

      {/* Mode 1 & Mode 3: 6-Weapon Quick-Switch Visor Strip */}
      {(gameMode === 'canyon' || gameMode === 'titan') && (
        <div
          aria-label="Weapon quick switch"
          className="fixed bottom-32 left-1/2 z-20 flex -translate-x-1/2 flex-wrap justify-center gap-1 sm:bottom-36"
        >
          {WEAPON_LIST.map((w) => {
            const locked = w.id === 'emp_launcher' && !empUnlocked;
            const active = activeWeapon === w.id;
            return (
              <button
                key={w.id}
                type="button"
                disabled={locked}
                onClick={() => onSelectWeapon(w.id)}
                aria-pressed={active}
                className="neu-btn cursor-pointer px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider disabled:opacity-35"
                style={{
                  color: active ? w.beamColor : 'var(--text-muted)',
                  borderColor: active ? w.beamColor : undefined,
                }}
                title={locked ? 'Unlock at Level 10+' : `Switch to ${w.name} (${w.keyNum})`}
              >
                [{w.keyNum}] {w.shortName}
              </button>
            );
          })}
        </div>
      )}

      {/* Mode 2: Cyber Drift Outrun Sleek Curved Speedometer / Tachometer */}
      {gameMode === 'outrun' && (
        <aside
          aria-label="Speedometer and Tachometer"
          className="pointer-events-none fixed right-3 top-24 z-20 w-44 border border-slate-700 bg-[#0B1120] p-3 text-center shadow-xl sm:right-5"
        >
          <svg viewBox="0 0 120 72" className="mx-auto w-full">
            <path
              d="M14 62 A48 48 0 0 1 106 62"
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <path
              d="M14 62 A48 48 0 0 1 106 62"
              fill="none"
              stroke={hyperCarActive ? '#ff2a85' : '#00f5ff'}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray="152"
              strokeDashoffset={Math.max(0, 152 - Math.min(1, speedKmh / 1000) * 152)}
            />
            <text
              x="60"
              y="52"
              textAnchor="middle"
              fill="#eef6ff"
              fontSize="20"
              fontWeight="900"
            >
              {speedKmh}
            </text>
            <text x="60" y="66" textAnchor="middle" fill="#9ab3cc" fontSize="8" fontWeight="700">
              KM/H
            </text>
          </svg>
          <div
            className="mt-1 text-[10px] font-extrabold uppercase tracking-wider"
            style={{ color: hyperCarActive ? '#facc15' : '#00f5ff' }}
          >
            {hyperCarActive ? 'Hyper-Car · Ram Shield' : 'Neon Racer · L5+ Upgrade'}
          </div>
        </aside>
      )}

      {/* Mode 3: Titan Mech Arena Sleek Top-Center BOSS HP Bar */}
      {gameMode === 'titan' && boss && (
        <aside
          aria-label="Cyber-Titan Boss Health"
          className="pointer-events-none fixed left-1/2 top-20 z-20 w-[min(92vw,540px)] -translate-x-1/2 border border-rose-500/70 bg-[#0B1120] px-4 py-2.5 shadow-2xl"
        >
          <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-widest">
            <span className="text-rose-400">
              {boss.name} · Phase {boss.phase}
            </span>
            <span className="tabular-nums text-[var(--text-primary)]">
              {Math.max(0, Math.round(boss.hp)).toLocaleString()} / {boss.maxHp.toLocaleString()} HP
            </span>
          </div>

          <div className="h-3 w-full overflow-hidden border border-slate-700 bg-[#0F172A]">
            <div
              className="h-full transition-[width] duration-100"
              style={{
                width: `${Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100))}%`,
                background:
                  boss.phase === 2
                    ? 'linear-gradient(90deg, #e11d48, #facc15)'
                    : 'linear-gradient(90deg, #f43f5e, #fb7185)',
              }}
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
            <div className="flex flex-wrap items-center gap-1.5">
              {boss.cores.map((core) => (
                <span
                  key={core.id}
                  className="border px-2 py-0.5 tabular-nums"
                  style={{
                    borderColor: core.destroyed ? '#334155' : '#f43f5e',
                    backgroundColor: '#0F172A',
                    color: core.destroyed ? '#64748b' : '#fda4af',
                  }}
                >
                  {core.destroyed ? `✕ ${core.label}` : `● ${core.label} ${Math.max(0, Math.round((core.hp / Math.max(1, core.maxHp)) * 100))}%`}
                </span>
              ))}
            </div>
            {(boss.laserCharging || boss.laserSweeping) && (
              <span
                className="border px-2 py-0.5 font-black"
                style={{
                  borderColor: boss.laserSweeping ? '#ef4444' : '#facc15',
                  backgroundColor: '#0F172A',
                  color: boss.laserSweeping ? '#f87171' : '#fde047',
                }}
              >
                {boss.laserSweeping ? 'LASER SWEEP · HOLD EMP ✋' : 'CHARGING LASER!'}
              </span>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
