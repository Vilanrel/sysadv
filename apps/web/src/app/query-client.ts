import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from '../features/auth/api';
import { showGlobalToast } from '../components/feedback';

/** Mensagem amigável para o usuário a partir do erro da API. */
export function friendlyApiError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
    if (error.status === 403) return 'Você não tem permissão para esta ação.';
    if (error.status === 404) return 'Registro não encontrado.';
    if (error.status === 409) return 'Conflito com o estado atual do registro. Recarregue e tente de novo.';
    if (error.status === 422 || error.status === 400) return 'Dados inválidos. Confira os campos e tente de novo.';
    if (error.status >= 500) return 'Erro no servidor. Tente novamente em instantes.';
    return `Erro inesperado (${error.code}).`;
  }
  return 'Falha de conexão. Verifique sua internet e tente de novo.';
}

// Evita enxurrada de toasts idênticos quando várias consultas falham juntas.
let lastShown = { message: '', at: 0 };
function reportGlobalError(error: unknown) {
  const message = friendlyApiError(error);
  const now = Date.now();
  if (message === lastShown.message && now - lastShown.at < 5000) return;
  lastShown = { message, at: now };
  showGlobalToast(message, 'error');
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: reportGlobalError }),
  mutationCache: new MutationCache({ onError: reportGlobalError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      // Não insiste em erros de permissão/validação; repete uma vez falhas de rede/servidor.
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 1,
    },
  },
});
