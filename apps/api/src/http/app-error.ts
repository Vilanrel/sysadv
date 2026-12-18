import type { FastifyReply } from 'fastify';
import { safeOperationError } from '../modules/operations/operation-errors.js';

/**
 * Erro de aplicação com código público seguro.
 * Mensagens internas (Prisma, filesystem, credenciais) nunca vão ao cliente:
 * só códigos da allowlist de `safeOperationError` são expostos.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly extra?: Record<string, unknown>;

  constructor(code: string, status = 400, extra?: Record<string, unknown>) {
    super(code);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}

/** Responde um erro capturado sem vazar mensagem interna. */
export function sendError(reply: FastifyReply, error: unknown) {
  if (error instanceof AppError) {
    return reply.code(error.status).send({ error: error.code, ...(error.extra ?? {}) });
  }
  const result = safeOperationError(error);
  const unresolved =
    typeof error === 'object' && error !== null && 'unresolved' in error
      ? (error as { unresolved?: unknown }).unresolved
      : undefined;
  return reply
    .code(result.status)
    .send({ error: result.error, ...(unresolved ? { unresolved } : {}) });
}
