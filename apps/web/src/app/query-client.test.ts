import { describe, expect, it } from 'vitest';
import { ApiError } from '../features/auth/api';
import { friendlyApiError } from './query-client';

describe('friendlyApiError', () => {
  it('traduz status conhecidos', () => {
    expect(friendlyApiError(new ApiError('UNAUTHORIZED', 401))).toContain('sessão expirou');
    expect(friendlyApiError(new ApiError('FORBIDDEN', 403))).toContain('permissão');
    expect(friendlyApiError(new ApiError('NOT_FOUND', 404))).toContain('não encontrado');
    expect(friendlyApiError(new ApiError('BOOM', 500))).toContain('servidor');
  });
  it('erro de rede vira mensagem de conexão', () => {
    expect(friendlyApiError(new TypeError('fetch failed'))).toContain('conexão');
  });
});
