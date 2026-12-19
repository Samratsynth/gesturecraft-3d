interface FistProgressRingProps {
  progress: number; // 0..1
  size?: number;
  label?: string;
}

export function FistProgressRing({
  progress,
  size = 64,
  label = '✊',
}: FistProgressRingProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const stroke = 4.5;
  const radius = (size - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={`Fist hold progress ${Math.round(clamped * 100)}%`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="rgba(7, 11, 20, 0.7)"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={clamped >= 0.99 ? '#4ade80' : 'var(--accent-primary)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.08s linear' }}
        />
      </svg>
      <span className="absolute text-xl" aria-hidden="true">
        {label}
      </span>
    </div>
  );
}
