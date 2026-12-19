interface NotFoundPageProps {
  path: string;
  onReturnHome: () => void;
}

export function NotFoundPage({ path, onReturnHome }: NotFoundPageProps) {
  return (
    <main className="flex min-h-screen w-screen flex-col items-center justify-center bg-[#05060f] px-4 text-center text-slate-100">
      <div className="w-full max-w-lg border border-slate-700 bg-[#0B1120] p-8 shadow-2xl">
        <div
          className="text-xs font-extrabold uppercase tracking-widest"
          style={{ color: 'var(--accent-secondary)' }}
        >
          Signal Lost · Sector Offline
        </div>
        <h1
          className="mt-2 text-6xl font-black tracking-tight sm:text-7xl"
          style={{
            color: 'var(--accent-primary)',
            textShadow: '0 0 28px rgba(0, 240, 255, 0.45)',
          }}
        >
          404
        </h1>
        <h2 className="mt-2 text-xl font-bold uppercase tracking-wide text-white">
          Route Not Found
        </h2>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          The requested sector <code className="text-cyan-300">{path}</code> does not exist in this
          arcade hub.
        </p>
        <button
          type="button"
          onClick={onReturnHome}
          className="mt-6 min-h-[46px] cursor-pointer px-6 py-3 text-sm font-extrabold uppercase tracking-wider text-[#05060f] transition-opacity hover:opacity-90"
          style={{
            background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
          }}
        >
          Return to Base
        </button>
      </div>
    </main>
  );
}
