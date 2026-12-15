import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: unknown): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#266341] p-6">
          <div className="w-full max-w-md rounded-[12px] border border-[#dcd2be] bg-[#f5f2ea] p-6 text-[#1f1c18] shadow-xl">
            <h1 className="font-condensed text-2xl font-extrabold tracking-wide text-[#17234d]">
              PASSPORT VIEW INTERRUPTED
            </h1>
            <p className="mt-2 text-sm text-[#575045]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 cursor-pointer rounded-[7px] bg-[#22357a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#19285e]"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
