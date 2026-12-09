import { Component, type ErrorInfo, type ReactNode } from 'react';

export class ErrorBoundary extends Component<
  { children: ReactNode; scope: string },
  { error: Error | null }
> {
  override state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[${this.props.scope}]`, error, info.componentStack);
  }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        className="flex h-full min-h-60 flex-col items-center justify-center gap-3 p-6 text-center"
      >
        <p className="text-sm font-medium text-ink-100">Algo falló al mostrar esta sección.</p>
        <p className="max-w-md text-xs text-ink-400">{this.state.error.message}</p>
        <button
          type="button"
          className="text-sm text-accent-300 underline"
          onClick={() => window.location.reload()}
        >
          Recargar
        </button>
      </div>
    );
  }
}
