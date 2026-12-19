import { ObjectiveItem } from '../types/game';

interface ObjectiveTrackerProps {
  mapName: string;
  mapThumbnail: string;
  objectives: ObjectiveItem[];
  mapBanner: string | null;
  upgradeBanner: string | null;
  visible: boolean;
}

export function ObjectiveTracker({
  mapName,
  mapThumbnail,
  objectives,
  mapBanner,
  upgradeBanner,
  visible,
}: ObjectiveTrackerProps) {
  if (!visible) return null;

  return (
    <>
      {/* Sleek Top-Left Mission Objective Tracker */}
      <aside
        aria-label="Mission Objectives"
        className="pointer-events-none fixed left-3 top-24 z-20 w-56 border border-slate-700 bg-[#0B1120] px-3.5 py-2.5 shadow-xl sm:left-5 sm:w-64"
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
          <span
            className="text-[10px] font-extrabold uppercase tracking-widest"
            style={{ color: 'var(--accent-primary)' }}
          >
            Mission Task
          </span>
          <span className="truncate text-[10px] font-semibold text-[var(--text-muted)]">
            {mapName}
          </span>
        </div>

        <div className="mt-2 space-y-2">
          {objectives.map((item) => {
            const pct = Math.min(100, Math.round((item.current / Math.max(1, item.target)) * 100));
            return (
              <div key={item.label}>
                <div className="flex items-center justify-between text-[11px]">
                  <span
                    className="truncate font-semibold"
                    style={{ color: item.done ? '#4ade80' : 'var(--text-primary)' }}
                  >
                    {item.done ? '✓ ' : ''}
                    {item.label}
                  </span>
                  <span className="tabular-nums ml-2 font-bold text-[var(--text-muted)]">
                    {item.current}/{item.target}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden bg-white/10">
                  <div
                    className="h-full transition-[width] duration-150"
                    style={{
                      width: `${pct}%`,
                      background: item.done
                        ? '#4ade80'
                        : 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Seamless Auto Map-Transition Preview Card */}
      {mapBanner && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-24 z-30 flex justify-center px-4"
        >
          <div className="panel-enter flex max-w-md items-center gap-3 border border-cyan-500/60 bg-[#0B1120] p-2 pr-5 shadow-xl">
            <img
              src={mapThumbnail}
              alt={`${mapName} transition preview`}
              className="h-12 w-20 shrink-0 border border-white/20 bg-[#050914] object-cover"
              onError={(e) => {
                const img = e.currentTarget;
                if (img.dataset.fallbackApplied) return;
                img.dataset.fallbackApplied = '1';
                img.src = '/assets/maps/neon-canyon.svg';
              }}
            />
            <div className="text-left">
              <div className="text-[9px] font-bold uppercase tracking-widest text-cyan-300/85">
                Zone Transition
              </div>
              <div
                className="text-xs font-black uppercase tracking-[0.18em] sm:text-sm"
                style={{
                  color: 'var(--accent-primary)',
                  textShadow: '0 0 18px rgba(0, 245, 255, 0.55)',
                }}
              >
                {mapBanner}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bike -> Hyper-Car Cinematic Upgrade Banner */}
      {upgradeBanner && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-44 z-30 flex justify-center px-4"
        >
          <div className="panel-enter border border-pink-500/80 bg-[#0B1120] px-7 py-2.5 text-center shadow-xl">
            <div
              className="text-sm font-black uppercase tracking-[0.2em] sm:text-base"
              style={{
                color: '#facc15',
                textShadow: '0 0 18px rgba(250, 204, 21, 0.6)',
              }}
            >
              {upgradeBanner}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
