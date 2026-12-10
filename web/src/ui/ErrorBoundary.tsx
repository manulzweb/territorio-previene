import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';
import styles from './shared.module.css';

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
      <div role="alert" className={styles.state}>
        <p className={styles.stateTitle}>Algo falló al mostrar esta sección.</p>
        <p className={styles.stateDescription}>{this.state.error.message}</p>
        <Button onClick={() => window.location.reload()}>Recargar</Button>
      </div>
    );
  }
}
