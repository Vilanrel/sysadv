import { prisma } from '../../db/prisma.js';
import { safeOperationError } from '../operations/operation-errors.js';
import { validateCalendarRange } from './agenda-policy.js';

/** Serviço da agenda extraído das rotas (R2): erro, vínculos e período. */

export function fail(reply: any, error: unknown) {
  if (error instanceof Error && error.message === 'CALENDAR_BUSY')
    return reply.code(503).send({ error: 'CALENDAR_BUSY' });
  const result = safeOperationError(error);
  return reply.code(result.status).send({ error: result.error });
}
export async function checkLinks(
  organizationId: string,
  input: { processId?: string | null; responsibleId?: string | null },
) {
  if (
    input.processId &&
    !(await prisma.legalProcess.findFirst({
      where: { id: input.processId, organizationId, deletedAt: null },
    }))
  )
    throw new Error('INVALID_PROCESS');
  if (
    input.responsibleId &&
    !(await prisma.user.findFirst({
      where: { id: input.responsibleId, organizationId, status: 'ACTIVE' },
    }))
  )
    throw new Error('INVALID_RESPONSIBLE');
}
export function selectedRange(query: any) {
  const today = new Date();
  const from =
    query?.from ?? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)).toISOString();
  const to =
    query?.to ??
    new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1) - 1).toISOString();
  return validateCalendarRange(from, to);
}
