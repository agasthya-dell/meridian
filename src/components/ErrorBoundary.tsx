import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error handled gracefully by fallback UI without leaking internal stack traces
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#080424] px-6 text-white">
          <div className="w-full max-w-[440px] rounded-[6px] border border-white/20 bg-gradient-to-br from-[#5d4cf0] to-[#4332cf] p-8 text-center shadow-[0_32px_70px_-24px_rgba(67,50,207,0.65)]">
            <h1 className="font-display text-[28px] font-normal tracking-[-0.02em]">
              Something interrupted the view.
            </h1>
            <p className="mt-3 text-[14px] leading-[1.6] text-white/85">
              Your saved articles and study plan are safe. Reload to jump right back in.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-[2px] bg-white px-6 py-2.5 text-[14px] font-medium text-[#110c34] hover:bg-[#f0efff] transition-colors cursor-pointer"
            >
              Reload Meridian
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
