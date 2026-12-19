import { forwardRef } from 'react';

/**
 * High-frequency glowing cyan/magenta targeting reticle.
 * Positioned imperatively via CSS transform ref from ThreeSceneEngine (60 FPS, zero React re-renders).
 */
export const Reticle = forwardRef<HTMLDivElement>(function Reticle(_, ref) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-20 -ml-10 -mt-10 h-20 w-20 will-change-transform"
      style={{ transform: 'translate3d(50vw, 45vh, 0)' }}
    >
      <svg
        viewBox="0 0 80 80"
        fill="none"
        className="h-full w-full"
        style={{
          filter:
            'drop-shadow(0 0 8px var(--accent-primary)) drop-shadow(0 0 14px color-mix(in srgb, var(--accent-secondary) 55%, transparent))',
        }}
      >
        {/* Outer rotating frame brackets */}
        <path
          d="M18 10H10V18M62 10H70V18M70 62V70H62M18 70H10V62"
          stroke="var(--accent-primary)"
          strokeWidth="2.4"
          strokeLinecap="square"
        />
        {/* Inner lock ring */}
        <circle
          cx="40"
          cy="40"
          r="19"
          stroke="var(--accent-secondary)"
          strokeWidth="1.6"
          strokeDasharray="10 6"
          opacity="0.92"
        />
        {/* Crosshair ticks */}
        <path
          d="M40 12V24M40 56V68M12 40H24M56 40H68"
          stroke="var(--accent-primary)"
          strokeWidth="2"
        />
        {/* Center aiming pip */}
        <circle cx="40" cy="40" r="2.6" fill="var(--accent-secondary)" />
      </svg>
    </div>
  );
});
