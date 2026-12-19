import { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { safeOperationError } from '../operations/operation-errors.js';

/** Serviço de tarefas extraído das rotas (R2): validação de referências, quadro padrão e auditoria. */

export function respondError(reply: any, error: unknown) {
  const result = safeOperationError(error);
  return reply.code(result.status).send({ error: result.error });
}
export const taskIncludes = {
  checklist: { orderBy: { position: 'asc' as const } },
  assignedTo: { select: { id: true, name: true } },
  process: { select: { id: true, npu: true } },
  person: { select: { id: true, name: true } },
  boardColumn: { select: { id: true, name: true } },
};
export async function validateRefs(
  organizationId: string,
  input: { assignedToId?: string | null; processId?: string | null; personId?: string | null },
) {
  if (
    input.assignedToId &&
    !(await prisma.user.findFirst({
      where: { id: input.assignedToId, organizationId, status: 'ACTIVE' },
    }))
  )
    throw new Error('INVALID_ASSIGNEE');
  if (
    input.processId &&
    !(await prisma.legalProcess.findFirst({
      where: { id: input.processId, organizationId, deletedAt: null },
    }))
  )
    throw new Error('INVALID_PROCESS');
  if (
    input.personId &&
    !(await prisma.person.findFirst({
      where: { id: input.personId, organizationId, active: true },
    }))
  )
    throw new Error('INVALID_PERSON');
}
export async function ensureDefaultBoard(organizationId: string) {
  const id = `${organizationId}-sysadv-kanban-default`;
  const board = await prisma.kanbanBoard.upsert({
    where: { id },
    update: {},
    create: { id, organizationId, name: 'Fluxo geral de tarefas', isDefault: true },
  });
  await prisma.kanbanColumn.createMany({
    data: [
      { boardId: id, name: 'A fazer', position: 0, mappedStatus: 'TODO' },
      { boardId: id, name: 'Em andamento', position: 1, mappedStatus: 'IN_PROGRESS' },
      { boardId: id, name: 'Em revisão', position: 2, mappedStatus: 'REVIEW' },
      { boardId: id, name: 'Concluídas', position: 3, mappedStatus: 'DONE' },
    ],
    skipDuplicates: true,
  });
  return board;
}
export async function defaultColumn(organizationId: string, status: string) {
  const board = await ensureDefaultBoard(organizationId);
  return prisma.kanbanColumn.findFirst({
    where: { boardId: board.id, mappedStatus: status as any },
  });
}
export async function findTask(organizationId: string, id: string) {
  return prisma.workTask.findFirst({ where: { id, organizationId }, include: { checklist: true } });
}
export const taskAudit = (
  organizationId: string,
  userId: string,
  action: string,
  entityId: string,
  previousValue?: unknown,
  newValue?: unknown,
  processId?: string | null,
) => ({
  organizationId,
  userId,
  processId: processId ?? undefined,
  action,
  entityType: 'WorkTask',
  entityId,
  previousValue: previousValue as Prisma.InputJsonValue | undefined,
  newValue: newValue as Prisma.InputJsonValue | undefined,
  source: 'WEB',
});
