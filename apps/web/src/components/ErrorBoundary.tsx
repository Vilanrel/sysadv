import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/**
 * Rede de segurança global: erro de render ou chunk antigo pós-deploy
 * mostra mensagem com recarregar, em vez de tela branca.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro de interface', error, info.componentStack);
    const chunkError =
      /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module/i.test(
        error.message,
      );
    if (chunkError && !sessionStorage.getItem('sysadv-chunk-reloaded')) {
      sessionStorage.setItem('sysadv-chunk-reloaded', '1');
      window.location.reload();
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="error-boundary" role="alert">
        <h1>Algo não carregou</h1>
        <p>
          A tela encontrou um erro inesperado. Recarregue para continuar; se persistir, avise o
          administrador.
        </p>
        <button
          type="button"
          className="primary"
          onClick={() => {
            sessionStorage.removeItem('sysadv-chunk-reloaded');
            window.location.reload();
          }}
        >
          Recarregar
        </button>
      </main>
    );
  }
}
