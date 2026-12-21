import type { FastifyInstance } from 'fastify';
import { prisma } from '../../db/prisma.js';
import { authenticate } from '../../security/authenticate.js';
import { requirePermission } from '../../security/authorize.js';
import { TASK_STATUSES } from './task-policy.js';
import { ensureDefaultBoard, respondError, taskAudit, taskIncludes } from './tasks.service.js';

/** Rotas do quadro Kanban, separadas das rotas de tarefas (R2). */

export async function kanbanRoutes(app: FastifyInstance) {
  app.get(
    '/kanban/boards',
    { preHandler: [authenticate, requirePermission('task.read')] },
    async (req: any) => {
      await ensureDefaultBoard(req.auth.organizationId);
      return prisma.kanbanBoard.findMany({
        where: { organizationId: req.auth.organizationId },
        include: {
          columns: {
            orderBy: { position: 'asc' },
            include: {
              tasks: {
                where: { organizationId: req.auth.organizationId, status: { not: 'CANCELLED' } },
                include: taskIncludes,
                orderBy: { createdAt: 'desc' },
                take: 100,
              },
            },
          },
        },
        orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      });
    },
  );
  app.post(
    '/kanban/boards',
    { preHandler: [authenticate, requirePermission('task.manage')] },
    async (req: any, reply) => {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      if (name.length < 3 || name.length > 100)
        return reply.code(400).send({ error: 'INVALID_NAME' });
      const board = await prisma.$transaction(async (tx) => {
        const item = await tx.kanbanBoard.create({
          data: {
            name,
            organizationId: req.auth.organizationId,
            columns: {
              create: [
                { name: 'A fazer', position: 0, mappedStatus: 'TODO' },
                { name: 'Em andamento', position: 1, mappedStatus: 'IN_PROGRESS' },
                { name: 'Concluídas', position: 2, mappedStatus: 'DONE' },
              ],
            },
          },
          include: { columns: true },
        });
        await tx.auditEvent.create({
          data: {
            organizationId: req.auth.organizationId,
            userId: req.auth.userId,
            action: 'KANBAN_BOARD_CREATED',
            entityType: 'KanbanBoard',
            entityId: item.id,
            newValue: { name: item.name },
            source: 'WEB',
          },
        });
        return item;
      });
      return reply.code(201).send(board);
    },
  );
  app.post(
    '/kanban/boards/:id/columns',
    { preHandler: [authenticate, requirePermission('task.manage')] },
    async (req: any, reply) => {
      try {
        const board = await prisma.kanbanBoard.findFirst({
          where: { id: req.params.id, organizationId: req.auth.organizationId },
          include: { columns: true },
        });
        if (!board) throw new Error('NOT_FOUND');
        const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        if (name.length < 2 || name.length > 90) throw new Error('INVALID_NAME');
        const mappedStatus = req.body?.mappedStatus ?? null;
        if (mappedStatus !== null && !TASK_STATUSES.includes(mappedStatus))
          throw new Error('INVALID_STATUS');
        const position = Math.max(-1, ...board.columns.map((c) => c.position)) + 1;
        const column = await prisma.$transaction(async (tx) => {
          const item = await tx.kanbanColumn.create({
            data: { boardId: board.id, name, mappedStatus, position },
          });
          await tx.auditEvent.create({
            data: {
              organizationId: req.auth.organizationId,
              userId: req.auth.userId,
              action: 'KANBAN_COLUMN_CREATED',
              entityType: 'KanbanColumn',
              entityId: item.id,
              newValue: { boardId: board.id, name },
              source: 'WEB',
            },
          });
          return item;
        });
        return reply.code(201).send(column);
      } catch (e) {
        return respondError(reply, e);
      }
    },
  );
  app.patch(
    '/kanban/columns/:id',
    { preHandler: [authenticate, requirePermission('task.manage')] },
    async (req: any, reply) => {
      try {
        const column = await prisma.kanbanColumn.findFirst({
          where: { id: req.params.id, board: { organizationId: req.auth.organizationId } },
        });
        if (!column) throw new Error('NOT_FOUND');
        const name = req.body?.name === undefined ? column.name : String(req.body.name).trim();
        const mappedStatus =
          req.body?.mappedStatus === undefined ? column.mappedStatus : req.body.mappedStatus;
        if (name.length < 2 || name.length > 90) throw new Error('INVALID_NAME');
        if (mappedStatus !== null && !TASK_STATUSES.includes(mappedStatus))
          throw new Error('INVALID_STATUS');
        const updated = await prisma.$transaction(async (tx) => {
          const item = await tx.kanbanColumn.update({
            where: { id: column.id },
            data: { name, mappedStatus },
          });
          await tx.auditEvent.create({
            data: {
              organizationId: req.auth.organizationId,
              userId: req.auth.userId,
              action: 'KANBAN_COLUMN_UPDATED',
              entityType: 'KanbanColumn',
              entityId: item.id,
              previousValue: { name: column.name, mappedStatus: column.mappedStatus },
              newValue: { name, mappedStatus },
              source: 'WEB',
            },
          });
          return item;
        });
        return updated;
      } catch (e) {
        return respondError(reply, e);
      }
    },
  );
}
