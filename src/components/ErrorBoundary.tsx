import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    errorStack: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected runtime crash occurred.',
      errorStack: error.stack || '',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[GestureCraft 3D ErrorBoundary]', error, info.componentStack);
  }

  private handleReload = (): void => {
    window.location.assign('/');
  };

  private handleMouseSafeRestart = (): void => {
    try {
      localStorage.setItem('gesturecraft3d_safe_mouse', '1');
    } catch {
      /* ignore */
    }
    this.setState({ hasError: false, errorMessage: '', errorStack: '' });
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen w-screen items-center justify-center bg-[#05060f] p-6 text-slate-100">
          <div className="w-full max-w-lg border border-rose-500/60 bg-[#0B1120] p-6 shadow-2xl">
            <div className="text-xs font-extrabold uppercase tracking-widest text-rose-400">
              Runtime Fault Detected
            </div>
            <h1 className="mt-1 text-2xl font-extrabold uppercase text-white">
              Cockpit Systems Crashed
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Something went wrong inside the app. Exact diagnostic message:
            </p>
            <pre className="mt-3 max-h-32 overflow-auto border border-slate-700 bg-[#0F172A] p-3 text-xs text-rose-300">
              {this.state.errorMessage}
            </pre>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={this.handleReload}
                className="min-h-[44px] flex-1 cursor-pointer bg-cyan-400 px-5 py-2.5 text-sm font-extrabold uppercase tracking-wider text-[#05060f] hover:opacity-90"
              >
                Reload App
              </button>
              <button
                type="button"
                onClick={this.handleMouseSafeRestart}
                className="min-h-[44px] flex-1 cursor-pointer border border-white/25 px-5 py-2.5 text-sm font-bold uppercase tracking-wider text-white hover:bg-white/10"
              >
                Switch to Mouse Mode
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
