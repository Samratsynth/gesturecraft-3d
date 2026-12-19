import { LegalDocId } from '../types/game';

interface ConsentBannerProps {
  visible: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onOpenLegal: (doc: LegalDocId) => void;
}

export function ConsentBanner({ visible, onAccept, onDecline, onOpenLegal }: ConsentBannerProps) {
  if (!visible) return null;

  return (
    <footer
      role="region"
      aria-label="Cookie Consent and Local Privacy"
      className="fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-2.5"
    >
      <div className="flex w-full max-w-5xl flex-col gap-2 border border-slate-700 bg-[#0B1120] px-4 py-2.5 text-[11px] text-[var(--text-muted)] shadow-xl sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 leading-snug">
          <span className="font-bold text-[var(--text-primary)]">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#4ade80]" />
            100% Local Camera Processing — Zero Server Uploads
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="cursor-pointer font-semibold text-[var(--accent-primary)] hover:underline"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="cursor-pointer font-semibold text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:underline"
            >
              Terms of Use
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('cookies')}
              className="cursor-pointer font-semibold text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:underline"
            >
              Cookie Policy
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onDecline}
            className="min-h-[32px] cursor-pointer border border-white/25 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-primary)] hover:bg-white/10"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="min-h-[32px] cursor-pointer px-3.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#05060f] hover:opacity-90"
            style={{ background: 'var(--accent-primary)' }}
          >
            Accept
          </button>
        </div>
      </div>
    </footer>
  );
}
