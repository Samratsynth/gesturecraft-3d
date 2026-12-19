import { useEffect, useRef } from 'react';
import { GesturePipeline } from '../gesture/GesturePipeline';
import { GestureType, InputMode, TrackerEngineStatus } from '../types/game';

interface HandPreviewProps {
  pipeline: GesturePipeline;
  inputMode: InputMode;
  status: TrackerEngineStatus;
  activeGesture: GestureType;
  launchHoldProgress: number; // 0..1 circular cyan progress ring for Fist ✊ to Launch
  visible: boolean;
  onToggleMode: () => void;
}

const STATUS_LABEL: Record<TrackerEngineStatus, string> = {
  OFFLINE: 'Camera Off',
  REQUESTING_CAMERA: 'Requesting Cam',
  LOADING_MODEL: 'Loading Hands',
  MEDIAPIPE_CDN: 'MediaPipe Live',
  MEDIAPIPE_LOCAL: 'MediaPipe Local',
  CAMERA_MOTION: 'Motion Fallback',
  DENIED: 'Cam Denied',
  UNSUPPORTED: 'No Cam API',
};

const GESTURE_BADGE: Record<GestureType, { label: string; color: string }> = {
  NONE: { label: 'SCAN', color: 'var(--text-muted)' },
  AIM: { label: '☝️ AIM', color: 'var(--accent-primary)' },
  FIRE: { label: '🤏 PINCH', color: 'var(--accent-secondary)' },
  SHIELD: { label: '✋ PALM', color: '#38bdf8' },
  SWITCH: { label: '✌️ SWITCH', color: '#facc15' },
  MEDKIT: { label: '🤟 MEDKIT', color: '#22c55e' },
  SLOWMO: { label: '🖖 SLOW-MO', color: '#c084fc' },
  LAUNCH: { label: '✊ FIST', color: '#4ade80' },
};

export function HandPreview({
  pipeline,
  inputMode,
  status,
  activeGesture,
  launchHoldProgress,
  visible,
  onToggleMode,
}: HandPreviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (visible) {
      pipeline.attachPreviewElements(videoRef.current, canvasRef.current);
    } else {
      pipeline.attachPreviewElements(null, null);
    }
    return () => {
      pipeline.attachPreviewElements(null, null);
    };
  }, [pipeline, visible]);

  if (!visible) return null;

  const badge = GESTURE_BADGE[activeGesture];
  const isLive =
    status === 'MEDIAPIPE_CDN' || status === 'MEDIAPIPE_LOCAL' || status === 'CAMERA_MOTION';

  const ringSize = 186;
  const stroke = 5;
  const r = (ringSize - stroke * 2) / 2;
  const circumference = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, launchHoldProgress));
  const dashOffset = circumference * (1 - clamped);

  return (
    <aside
      aria-label="Live webcam hand tracking Picture-in-Picture"
      className="pip-glass fixed bottom-16 right-3 z-30 flex flex-col items-center rounded-2xl p-2.5 sm:bottom-16 sm:right-5"
    >
      {/* Top status bar */}
      <div className="mb-1.5 flex w-full items-center justify-between gap-2 px-1 text-[9px] font-bold uppercase tracking-wider">
        <div className="flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{
              backgroundColor: isLive ? '#4ade80' : 'var(--accent-primary)',
              boxShadow: isLive ? '0 0 8px #4ade80' : 'none',
            }}
          />
          <span className="text-[var(--text-primary)]">{STATUS_LABEL[status]}</span>
        </div>
        <span
          className="rounded px-1.5 py-0.5 text-[9px] font-extrabold"
          style={{ color: badge.color, border: `1px solid ${badge.color}` }}
        >
          {badge.label}
        </span>
      </div>

      {/* Circular Cyan Progress Ring framing the Live Hand Skeleton Webcam Feed */}
      <div
        className="relative flex items-center justify-center"
        style={{ width: ringSize, height: ringSize }}
      >
        <div className="absolute inset-2 overflow-hidden rounded-full bg-[#0B1120]">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="h-full w-full object-cover opacity-80"
            style={{ transform: 'scaleX(-1)' }}
          />
          <canvas
            ref={canvasRef}
            width={240}
            height={240}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          {!isLive && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#0B1120] px-4 text-center text-[10px] font-medium text-[var(--text-muted)]">
              {status === 'LOADING_MODEL'
                ? 'Loading MediaPipe Hands...'
                : status === 'REQUESTING_CAMERA'
                  ? 'Allow webcam access...'
                  : 'Webcam inactive'}
            </div>
          )}
        </div>

        {/* Circular Cyan Progress Ring for Fist ✊ to Launch */}
        <svg
          width={ringSize}
          height={ringSize}
          className="pointer-events-none relative z-10 -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={r}
            fill="none"
            stroke="rgba(0, 245, 255, 0.22)"
            strokeWidth={stroke}
          />
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={r}
            fill="none"
            stroke={clamped >= 0.99 ? '#4ade80' : '#00f5ff'}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              filter: 'drop-shadow(0 0 8px rgba(0, 245, 255, 0.75))',
              transition: 'stroke-dashoffset 0.08s linear',
            }}
          />
        </svg>
      </div>

      {/* Footer caption + fallback toggle */}
      <div className="mt-1.5 flex w-full items-center justify-between gap-2 px-1 text-[9px] font-bold uppercase tracking-wider">
        <span className="text-cyan-300">
          {clamped > 0.02
            ? `Fist Hold ${Math.round(clamped * 100)}%`
            : 'Fist ✊ to Launch'}
        </span>
        <button
          type="button"
          onClick={onToggleMode}
          className="cursor-pointer text-[var(--accent-primary)] hover:underline"
        >
          {inputMode === 'gesture' ? 'Use Mouse' : 'Use Cam'}
        </button>
      </div>
    </aside>
  );
}
