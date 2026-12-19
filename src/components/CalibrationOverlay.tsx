import { CalibrationChecks, GestureType, InputMode, TrackerEngineStatus } from '../types/game';
import { FistProgressRing } from './FistProgressRing';

interface CalibrationOverlayProps {
  inputMode: InputMode;
  trackerStatus: TrackerEngineStatus;
  activeGesture: GestureType;
  checks: CalibrationChecks;
  currentStep: 1 | 2 | 3 | 4;
  fistHoldProgress: number;
  targetPos: { xPct: number; yPct: number };
  launching: boolean;
  onEnableCamera: () => void;
  onSwitchMouse: () => void;
  onTriggerLaunch: () => void;
}

const STEPS = [
  { id: 1, key: 'aim', title: 'Aim Check', pose: 'Point Index Finger ☝️ at the target' },
  { id: 2, key: 'fire', title: 'Fire Check', pose: 'Pinch Thumb + Index 🤏 to fire a test laser' },
  { id: 3, key: 'shield', title: 'Shield Check', pose: 'Show Open Palm ✋ for EMP Shield' },
  { id: 4, key: 'launch', title: 'Lock-In', pose: 'Hold Closed Fist ✊ (0.8s) to Launch · ✌️ Switch · 🤟 Heal · 🖖 Slow-Mo' },
] as const;

export function CalibrationOverlay({
  inputMode,
  trackerStatus,
  activeGesture,
  checks,
  currentStep,
  fistHoldProgress,
  targetPos,
  launching,
  onEnableCamera,
  onSwitchMouse,
  onTriggerLaunch,
}: CalibrationOverlayProps) {
  const activeSpec = STEPS[currentStep - 1];

  const statusNote =
    trackerStatus === 'DENIED'
      ? 'Camera blocked. Mouse/Keyboard fallback active.'
      : trackerStatus === 'UNSUPPORTED'
        ? 'No webcam API detected. Using Mouse/Keyboard.'
        : trackerStatus === 'LOADING_MODEL'
          ? 'Initializing @mediapipe/hands model...'
          : trackerStatus === 'MEDIAPIPE_CDN'
            ? 'MediaPipe Hands active. Follow the steps below.'
            : trackerStatus === 'CAMERA_MOTION'
              ? 'Motion fallback active. You can also test steps with Mouse/Keyboard.'
              : 'Enable webcam for hand gestures or complete steps with Mouse/Keyboard.';

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="calib-heading"
      className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 pb-44 pt-24 sm:pb-48 sm:pt-24"
    >
      <div className="pointer-events-auto flex w-full max-w-3xl flex-col items-center gap-2.5">
        <div className="panel-enter w-full border border-slate-700 bg-[#0B1120] px-4 py-3 text-center shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1
              id="calib-heading"
              className="text-sm font-extrabold uppercase tracking-widest text-[var(--text-primary)] sm:text-base"
            >
              Interactive Gesture Calibration
            </h1>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">{statusNote}</span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STEPS.map((step) => {
              const done = checks[step.key];
              const isCurrent = step.id === currentStep && !done;
              return (
                <div
                  key={step.key}
                  className="flex items-center justify-between px-2.5 py-2 text-left transition-colors"
                  style={{
                    background: done
                      ? '#0F172A'
                      : isCurrent
                        ? '#0F172A'
                        : '#0B1120',
                    border: `1px solid ${
                      done ? '#4ade80' : isCurrent ? 'var(--accent-primary)' : '#334155'
                    }`,
                  }}
                >
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Step {step.id}
                    </div>
                    <div className="text-xs font-bold text-[var(--text-primary)]">{step.title}</div>
                  </div>
                  <span
                    aria-label={done ? 'Completed' : 'Pending'}
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold"
                    style={{
                      background: done ? '#4ade80' : 'rgba(255,255,255,0.12)',
                      color: done ? '#04120a' : 'var(--text-muted)',
                    }}
                  >
                    {done ? '✓' : step.id}
                  </span>
                </div>
              );
            })}
          </div>

          <div
            className="mt-3 flex flex-wrap items-center justify-center gap-3 border-t border-white/10 pt-2.5 text-sm font-bold sm:text-base"
            style={{
              color: launching
                ? '#4ade80'
                : currentStep === 3
                  ? '#38bdf8'
                  : 'var(--accent-primary)',
            }}
          >
            <span>{launching ? 'LOCKED IN. Launching into mission...' : activeSpec.pose}</span>
            {currentStep === 4 && (
              <FistProgressRing progress={fistHoldProgress} size={46} label="✊" />
            )}
            {activeGesture !== 'NONE' && (
              <span className="border border-white/20 px-2 py-0.5 text-[10px] uppercase tracking-wider text-[var(--text-primary)]">
                Live: {activeGesture === 'LAUNCH' ? 'FIST' : activeGesture}
              </span>
            )}
          </div>
        </div>
      </div>

      {currentStep === 1 && !checks.aim && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-10 -ml-14 -mt-14 h-28 w-28"
          style={{ left: `${targetPos.xPct}%`, top: `${targetPos.yPct}%` }}
        >
          <div
            className="calib-target-pulse flex h-full w-full items-center justify-center rounded-full"
            style={{
              border: '2px solid var(--accent-primary)',
              boxShadow:
                '0 0 28px color-mix(in srgb, var(--accent-primary) 70%, transparent), inset 0 0 20px color-mix(in srgb, var(--accent-secondary) 45%, transparent)',
            }}
          >
            <div className="h-12 w-12 rounded-full" style={{ border: '2px dashed var(--accent-secondary)' }} />
          </div>
        </div>
      )}

      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5">
        {inputMode !== 'gesture' ? (
          <button
            type="button"
            onClick={onEnableCamera}
            disabled={trackerStatus === 'REQUESTING_CAMERA' || trackerStatus === 'LOADING_MODEL'}
            className="neu-cta min-h-[44px] cursor-pointer px-5 py-2 text-xs font-extrabold uppercase tracking-wider disabled:opacity-60"
          >
            {trackerStatus === 'REQUESTING_CAMERA'
              ? 'Requesting Cam...'
              : trackerStatus === 'LOADING_MODEL'
                ? 'Loading MediaPipe...'
                : 'Enable Hand Camera'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onSwitchMouse}
            className="neu-btn min-h-[44px] cursor-pointer px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]"
          >
            Switch to Mouse / Keys
          </button>
        )}

        <button
          type="button"
          onClick={onTriggerLaunch}
          disabled={launching}
          className="neu-btn min-h-[44px] cursor-pointer px-5 py-2 text-xs font-extrabold uppercase tracking-wider disabled:opacity-60"
          style={{
            color: currentStep === 4 ? '#4ade80' : 'var(--text-primary)',
            borderColor: currentStep === 4 ? '#4ade80' : undefined,
          }}
        >
          {currentStep === 4 ? 'Fist ✊ / Launch Now' : 'Skip & Launch Mission'}
        </button>
      </div>
    </section>
  );
}
