import { LegalDocId } from '../types/game';

interface LegalModalProps {
  doc: LegalDocId;
  onSelectDoc: (doc: LegalDocId) => void;
  onClose: () => void;
}

export function LegalModal({ doc, onSelectDoc, onClose }: LegalModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Legal & Privacy Documentation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14] p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden border border-slate-700 bg-[#0B1120] shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 px-5 py-3.5">
          <div className="flex gap-1.5">
            {(['privacy', 'terms', 'cookies'] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectDoc(id)}
                className="cursor-pointer px-3 py-1.5 text-xs font-bold uppercase tracking-wider"
                style={{
                  color: doc === id ? 'var(--accent-primary)' : 'var(--text-muted)',
                  borderBottom: doc === id ? '2px solid var(--accent-primary)' : '2px solid transparent',
                }}
              >
                {id === 'privacy' ? 'Privacy Policy' : id === 'terms' ? 'Terms of Use' : 'Cookie Policy'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] cursor-pointer border border-white/20 px-3 text-xs font-bold uppercase text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
          >
            Close
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-sm leading-relaxed text-[var(--text-muted)]">
          {doc === 'privacy' && (
            <>
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                Privacy Policy — GestureCraft 3D
              </h2>
              <p>
                GestureCraft 3D is a 100% client-side browser arcade hub. When you enable Hand
                Camera mode, webcam video frames are analyzed strictly inside your browser tab
                using MediaPipe Hands WebAssembly/GPU inference.
              </p>
              <p>
                <strong className="text-[var(--text-primary)]">Zero Uploads:</strong> No images,
                video streams, hand landmarks, audio, or personal identifiers are ever transmitted
                to any backend server, third-party API, or analytics service.
              </p>
              <p>
                Local data stored on your device (<code className="text-cyan-300">localStorage</code>) is limited strictly to high scores
                per game mode/level tier and your cookie consent choice.
              </p>
            </>
          )}

          {doc === 'terms' && (
            <>
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                Terms of Use — GestureCraft 3D
              </h2>
              <p>
                GestureCraft 3D is provided free as an interactive WebGL and computer-vision demo
                ("as is", without warranties of any kind).
              </p>
              <p>
                Ensure adequate physical space around your workstation when performing hand
                gestures, and take breaks during high-speed sessions. If you prefer seated
                navigation, Mouse and Keyboard fallback controls remain available in every mode.
              </p>
              <p>
                No accounts, payments, or external subscriptions are required or supported.
              </p>
            </>
          )}

          {doc === 'cookies' && (
            <>
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                Cookie & Local Storage Policy
              </h2>
              <p>
                GestureCraft 3D does not set tracking cookies, advertising beacons, or third-party
                session cookies.
              </p>
              <p>
                With your consent, the browser stores functional entries in <code className="text-cyan-300">localStorage</code>:
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <code className="text-cyan-300">gesturecraft3d_consent_v1</code> — Remembers
                  your Accept / Decline banner preference.
                </li>
                <li>
                  <code className="text-cyan-300">gesturecraft3d_best_v2_*</code> — Saves your
                  personal best score for each arcade mode and difficulty tier.
                </li>
              </ul>
              <p>
                Declining optional storage keeps gameplay 100% functional without persisting
                preferences across reloads.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
