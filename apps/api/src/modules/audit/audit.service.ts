import { prisma } from '../../db/prisma.js';

/**
 * Sanitização da auditoria: nunca gravar segredo, mesmo que um chamador
 * passe o objeto inteiro da entidade. A denylist antiga comparava a chave
 * exata; agora qualquer chave que contenha um marcador sensível é removida,
 * em qualquer profundidade, com teto de profundidade e de tamanho de texto.
 */
const SENSITIVE_MARKERS = [
  'password',
  'token',
  'secret',
  'apikey',
  'api_key',
  'authorization',
  'cookie',
  'credential',
  'privatekey',
  'private_key',
];

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return SENSITIVE_MARKERS.some((marker) => normalized.includes(marker));
}

const MAX_DEPTH = 6;
const MAX_STRING = 2000;

export function sanitizeAuditValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') {
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…[truncado]` : value;
  }
  if (Array.isArray(value)) {
    return depth >= MAX_DEPTH
      ? '[profundidade máxima]'
      : value.map((item) => sanitizeAuditValue(item, depth + 1));
  }
  if (!value || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return '[profundidade máxima]';
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !isSensitiveKey(key))
      .map(([key, val]) => [key, sanitizeAuditValue(val, depth + 1)]),
  );
}

export const audit = {
  async record(input: {
    organizationId: string;
    userId?: string;
    processId?: string;
    action: string;
    entityType: string;
    entityId?: string;
    previousValue?: unknown;
    newValue?: unknown;
    source: string;
    ipAddress?: string;
    userAgent?: string;
  }) {
    return prisma.auditEvent.create({
      data: {
        ...input,
        previousValue: sanitizeAuditValue(input.previousValue) as never,
        newValue: sanitizeAuditValue(input.newValue) as never,
      },
    });
  },
};
