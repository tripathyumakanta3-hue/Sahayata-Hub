import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, RotateCcw } from 'lucide-react';
import type { Language } from '../../types';

interface TeacherPortalErrorBoundaryProps {
  lang: Language;
  resetKey: string;
  onReturnToStudents: () => void;
  children: ReactNode;
}

interface TeacherPortalErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class TeacherPortalErrorBoundary extends Component<
  TeacherPortalErrorBoundaryProps,
  TeacherPortalErrorBoundaryState
> {
  state: TeacherPortalErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: unknown): TeacherPortalErrorBoundaryState {
    const message =
      error instanceof Error && error.message ? error.message : 'Unexpected module error';
    return {
      hasError: true,
      errorMessage: message,
    };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    // Keep console diagnostics for debugging without crashing the app UI
    console.error('Teacher Portal module error caught by boundary:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: TeacherPortalErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isOr = this.props.lang === 'or';

    return (
      <div
        role="alert"
        className="rounded-2xl border border-amber-200 bg-white p-6 sm:p-8 shadow-sm space-y-5"
      >
        <div className="flex items-start gap-4">
          <span className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 inline-flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" strokeWidth={2.2} />
          </span>
          <div className="space-y-1.5 min-w-0">
            <h3 className="text-lg font-extrabold text-slate-950">
              {isOr
                ? 'ଶିକ୍ଷକ ସାଧନ ଲୋଡ୍ କରିବାରେ ଅସୁବିଧା ହେଲା'
                : 'Teacher Dashboard Tool Recovery'}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isOr
                ? 'ଅଫଲାଇନ୍ କିମ୍ବା ଡିଭାଇସ୍ ଷ୍ଟୋରେଜ୍ ସମସ୍ୟା ଯୋଗୁଁ ଏହି ଶିକ୍ଷକ ସାଧନ ଅସ୍ଥାୟୀ ଭାବେ ବନ୍ଦ ହୋଇଛି। ଆପଣଙ୍କର ଅନଲକ୍ ସ୍ଥିତି ସୁରକ୍ଷିତ ଅଛି — ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ କିମ୍ବା ଅନ୍ୟ ଶିକ୍ଷକ ସାଧନ ବାଛନ୍ତୁ।'
                : 'This teacher tool encountered a temporary issue while loading (for example, offline cache or device storage limits). Your Teacher Portal session remains unlocked — retry below or pick another tool above.'}
            </p>
            {this.state.errorMessage && (
              <p className="text-xs font-mono-tabular text-slate-500 pt-1 break-words">
                {this.state.errorMessage}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white px-5 py-3 text-sm font-bold cursor-pointer min-h-[44px] whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'ପୁନଃ ଲୋଡ୍ କରନ୍ତୁ' : 'Retry Tool'}</span>
          </button>

          <button
            type="button"
            onClick={this.props.onReturnToStudents}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-5 py-3 text-sm font-bold cursor-pointer min-h-[44px] whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'ଛାତ୍ର ପୋର୍ଟାଲ୍‌କୁ ଫେରନ୍ତୁ' : 'Return to Student Portal'}</span>
          </button>
        </div>
      </div>
    );
  }
}
