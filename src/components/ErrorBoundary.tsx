import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F2E8CF] flex items-center justify-center p-6">
          <div className="bg-[#FAF4E4] border-[3px] border-[#3D2B1F] shadow-[6px_6px_0_#3D2B1F] rounded-2xl max-w-md w-full p-6 text-center space-y-4">
            <h1 className="text-2xl font-display font-extrabold text-[#3D2B1F]">
              Kitchen Mishap!
            </h1>
            <p className="text-sm text-[#5C4332] font-medium">
              Something went wrong while syncing the game. Reload to hop back onto the track.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="game-btn px-5 py-2.5 rounded-xl bg-[#D1495B] text-[#FAF4E4] font-extrabold text-sm cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
