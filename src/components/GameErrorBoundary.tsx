import React from 'react';
import { NinjaPlayLogo } from '../assets/svg/BrandAndIcons';

interface GameErrorBoundaryProps {
  resetKey?: string | number;
  gameName?: string;
  onReturnToLobby: () => void;
  children: React.ReactNode;
}

interface GameErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class GameErrorBoundary extends React.Component<
  GameErrorBoundaryProps,
  GameErrorBoundaryState
> {
  constructor(props: GameErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: unknown): GameErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'Unexpected match state error.',
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('[GameErrorBoundary]', error, info);
  }

  componentDidUpdate(prevProps: GameErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  private handleReturn = () => {
    this.setState({ hasError: false, errorMessage: null });
    this.props.onReturnToLobby();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-[50] max-w-[430px] mx-auto w-full h-[100dvh] bg-[#0B0F17] flex items-center justify-center p-5 select-none">
          <div className="w-full max-w-[340px] rounded-3xl bg-[#121722] border border-[#DAB36C]/65 p-6 text-center shadow-[0_20px_48px_rgba(0,0,0,0.75)] space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#1A2130] border border-[#DAB36C]/45 p-1.5 flex items-center justify-center">
              <NinjaPlayLogo className="w-full h-full rounded-xl" />
            </div>

            <div className="space-y-1.5">
              <h2 className="font-display font-black text-2xl tracking-wider text-embossed-gold uppercase">
                Match Interrupted
              </h2>
              <p className="text-xs font-semibold text-slate-300 leading-relaxed">
                {this.props.gameName
                  ? `${this.props.gameName} encountered a temporary sync hiccup.`
                  : 'A temporary sync hiccup interrupted this match.'}
              </p>
              {this.state.errorMessage && (
                <p className="text-[10px] font-medium text-amber-200/70 break-words pt-0.5">
                  {this.state.errorMessage}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={this.handleReturn}
              className="btn-3d btn-gold w-full py-3 rounded-xl font-display font-black text-sm tracking-wider uppercase"
            >
              Return to Lobby
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
