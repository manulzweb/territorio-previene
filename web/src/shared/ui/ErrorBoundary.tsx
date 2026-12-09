import { Component, type ReactNode } from 'react';
import { Button, Result } from 'antd';

interface Props {
  children: ReactNode;
  scope?: string;
}
interface State {
  failed: boolean;
}

/** Logging sin datos sensibles: solo ámbito y nombre del error, nunca props ni respuestas. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error): void {
    console.error(`[ui] error en ${this.props.scope ?? 'app'}: ${error.name}`);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Result
        status="500"
        title="Algo salió mal en esta vista"
        subTitle="El resto de la aplicación sigue disponible."
        extra={<Button onClick={() => this.setState({ failed: false })}>Reintentar</Button>}
      />
    );
  }
}
