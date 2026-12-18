import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';

/**
 * Contexto de organização para o RLS (I2).
 *
 * Executa `fn` numa transação com `app.organization_id` definido
 * (set_config local à transação). As políticas `org_isolation` das
 * tabelas com organizationId passam a filtrar no próprio banco —
 * segunda camada além dos filtros da aplicação.
 *
 * Sem contexto definido, as políticas têm fallback permissivo (fase
 * atual); ver docs/operations/RLS.md para o endurecimento completo.
 */
export async function withOrganizationContext<T>(
  organizationId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.organization_id', ${organizationId}, true)`;
    return fn(tx);
  });
}
