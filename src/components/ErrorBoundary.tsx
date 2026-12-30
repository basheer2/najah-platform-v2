import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function detectIsEnglish(): boolean {
  try {
    if (typeof document !== 'undefined' && document.documentElement.lang === 'en') return true;
    if (typeof window !== 'undefined' && window.localStorage.getItem('najah_lang') === 'en') return true;
  } catch {
    // ignore storage access issues
  }
  return false;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || '',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      const isEn = detectIsEnglish();
      return (
        <div
          dir={isEn ? 'ltr' : 'rtl'}
          className={`min-h-screen flex items-center justify-center bg-light-surface p-6 ${
            isEn ? 'text-left' : 'text-right'
          }`}
        >
          <div className="max-w-lg w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-4">
            <div className="flex items-center gap-3 text-error">
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                error
              </span>
              <h1 className="font-headline text-headline-sm">
                {isEn ? 'Something went wrong' : 'تعذر إتمام العملية الحالية'}
              </h1>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
              {isEn
                ? 'A temporary display error occurred. You can retry safely or reload the page without losing your saved data.'
                : 'حدث خلل تقني مؤقت أثناء معالجة العرض. يمكنك إعادة المحاولة أو تحديث الصفحة دون فقدان بياناتك المحفوظة.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 rounded-xl bg-light-primary hover:bg-light-secondary text-light-on-primary font-label text-label-md cursor-pointer transition-colors"
              >
                {isEn ? 'Reload Page' : 'تحديث الصفحة (Reload)'}
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-5 py-2.5 rounded-xl border border-light-outline-variant hover:bg-light-surface-container-low text-light-on-surface font-label text-label-md cursor-pointer transition-colors"
              >
                {isEn ? 'Try Again' : 'إعادة المحاولة'}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
