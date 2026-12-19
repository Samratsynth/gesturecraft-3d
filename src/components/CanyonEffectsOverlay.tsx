import { FloatingPopup, LockBox } from '../types/game';

interface CanyonEffectsOverlayProps {
  lockBoxes: LockBox[];
  popups: FloatingPopup[];
  hitMarker: number;
  visible: boolean;
}

export function CanyonEffectsOverlay({
  lockBoxes,
  popups,
  hitMarker,
  visible,
}: CanyonEffectsOverlayProps) {
  if (!visible) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {lockBoxes.map((box) => {
        const half = box.sizePx * 0.5;
        const borderCol =
          box.kind === 'medkit'
            ? '#4ade80'
            : box.kind === 'core'
              ? box.locked
                ? '#facc15'
                : '#fb7185'
              : box.kind === 'crate'
                ? '#00f5ff'
                : box.kind === 'guard'
                  ? '#a855f7'
                  : box.kind === 'orb'
                    ? '#ff6a33'
                    : box.locked
                      ? '#ff1f4b'
                      : '#ff3b6b';
        const tag =
          box.kind === 'medkit'
            ? '+35 HP'
            : box.kind === 'core'
              ? box.locked
                ? 'LOCK CORE'
                : 'CORE'
              : box.kind === 'crate'
                ? 'CRATE'
                : box.kind === 'guard' && box.locked
                  ? 'STRIKE'
                  : box.locked
                    ? 'LOCK'
                    : '';

        return (
          <div
            key={box.id}
            className="absolute"
            style={{
              left: `${box.xPct}%`,
              top: `${box.yPct}%`,
              width: `${box.sizePx}px`,
              height: `${box.sizePx}px`,
              marginLeft: `-${half}px`,
              marginTop: `-${half}px`,
              border: `1.5px solid ${borderCol}`,
              boxShadow: box.locked || box.kind === 'medkit'
                ? `0 0 14px ${borderCol}, inset 0 0 8px ${borderCol}55`
                : `0 0 6px ${borderCol}88`,
            }}
          >
            {tag && (
              <span
                className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] font-extrabold uppercase tracking-wider"
                style={{ color: borderCol }}
              >
                {tag}
              </span>
            )}
          </div>
        );
      })}

      {hitMarker > 0.08 && (
        <div
          className="fixed left-1/2 top-1/2 -ml-5 -mt-5 h-10 w-10"
          style={{ opacity: hitMarker }}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full">
            <path
              d="M6 6L15 15M34 6L25 15M6 34L15 25M34 34L25 25"
              stroke="#ffffff"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}

      {popups.map((p) => (
        <div
          key={p.id}
          className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-sm font-black tracking-wide sm:text-base"
          style={{
            left: `${p.xPct}%`,
            top: `${p.yPct}%`,
            color: p.color,
            opacity: p.life,
            textShadow: `0 0 12px ${p.color}, 0 2px 6px rgba(0,0,0,0.85)`,
          }}
        >
          {p.text}
        </div>
      ))}
    </div>
  );
}
