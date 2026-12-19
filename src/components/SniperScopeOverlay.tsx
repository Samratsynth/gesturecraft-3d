interface SniperScopeOverlayProps {
  visible: boolean;
}

export function SniperScopeOverlay({ visible }: SniperScopeOverlayProps) {
  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center"
      style={{
        background:
          'radial-gradient(circle at 50% 50%, transparent 28%, rgba(4, 7, 16, 0.88) 46%)',
      }}
    >
      <div className="relative h-[56vmin] w-[56vmin] rounded-full border-2 border-cyan-300/70 shadow-[0_0_32px_rgba(0,245,255,0.35)]">
        <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-cyan-300/55" />
        <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-cyan-300/55" />
        <div className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-rose-400" />
        <span className="absolute bottom-5 left-1/2 -translate-x-1/2 text-[10px] font-extrabold uppercase tracking-[0.25em] text-cyan-200/80">
          2.2x Precision Scope · Headshot Bonus
        </span>
      </div>
    </div>
  );
}
