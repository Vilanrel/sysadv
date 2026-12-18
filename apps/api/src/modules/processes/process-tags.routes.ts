import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { sendError } from '../../http/app-error.js';
import { authenticate } from '../../security/authenticate.js';
import { requirePermission } from '../../security/authorize.js';
import { audit } from '../audit/audit.service.js';

/**
 * Etiquetas coloridas de processos, catálogo por organização.
 * Ideia reimplementada a partir do Gestão Legal (LabP²/UFMG, AGPL):
 * nenhum código copiado.
 */

const tagInput = z
  .object({
    name: z.string().trim().min(2).max(60),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default('#64748b'),
  })
  .strict();

const assignInput = z
  .object({
    tagIds: z.array(z.string().trim().min(1).max(120)).max(50),
  })
  .strict();

export async function processTagsRoutes(app: FastifyInstance) {
  app.get(
    '/processes/tags',
    { preHandler: [authenticate, requirePermission('process.read')] },
    async (req: any) =>
      prisma.processTag.findMany({
        where: { organizationId: req.auth.organizationId },
        orderBy: { name: 'asc' },
        take: 200,
        select: {
          id: true,
          name: true,
          color: true,
          _count: { select: { processes: true } },
        },
      }),
  );

  app.post(
    '/processes/tags',
    { preHandler: [authenticate, requirePermission('process.update')] },
    async (req: any, reply) => {
      const parsed = tagInput.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      try {
        const tag = await prisma.processTag.create({
          data: { organizationId: req.auth.organizationId, ...parsed.data },
          select: { id: true, name: true, color: true },
        });
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          action: 'PROCESS_TAG_CREATED',
          entityType: 'ProcessTag',
          entityId: tag.id,
          newValue: parsed.data,
          source: 'WEB',
        });
        return reply.code(201).send(tag);
      } catch (e: any) {
        if (e?.code === 'P2002') return reply.code(409).send({ error: 'TAG_ALREADY_EXISTS' });
        return sendError(reply, e);
      }
    },
  );

  app.delete(
    '/processes/tags/:id',
    { preHandler: [authenticate, requirePermission('process.update')] },
    async (req: any, reply) => {
      const tag = await prisma.processTag.findFirst({
        where: { id: req.params.id, organizationId: req.auth.organizationId },
        select: { id: true, name: true },
      });
      if (!tag) return reply.code(404).send({ error: 'NOT_FOUND' });
      await prisma.processTag.delete({ where: { id: tag.id } });
      await audit.record({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        action: 'PROCESS_TAG_DELETED',
        entityType: 'ProcessTag',
        entityId: tag.id,
        previousValue: { name: tag.name },
        source: 'WEB',
      });
      return reply.code(204).send();
    },
  );

  app.put(
    '/processes/:id/tags',
    { preHandler: [authenticate, requirePermission('process.update')] },
    async (req: any, reply) => {
      const parsed = assignInput.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      const organizationId = req.auth.organizationId as string;
      const process = await prisma.legalProcess.findFirst({
        where: { id: req.params.id, organizationId, deletedAt: null },
        select: { id: true },
      });
      if (!process) return reply.code(404).send({ error: 'NOT_FOUND' });
      const tagIds = [...new Set(parsed.data.tagIds)];
      const tags = tagIds.length
        ? await prisma.processTag.findMany({
            where: { id: { in: tagIds }, organizationId },
            select: { id: true, name: true, color: true },
          })
        : [];
      if (tags.length !== tagIds.length) {
        return reply.code(400).send({ error: 'INVALID_REFERENCE' });
      }
      await prisma.$transaction([
        prisma.legalProcessTag.deleteMany({
          where: { processId: process.id, organizationId },
        }),
        ...(tagIds.length
          ? [
              prisma.legalProcessTag.createMany({
                data: tagIds.map((tagId) => ({
                  processId: process.id,
                  tagId,
                  organizationId,
                })),
              }),
            ]
          : []),
      ]);
      await audit.record({
        organizationId,
        userId: req.auth.userId,
        processId: process.id,
        action: 'PROCESS_TAGS_UPDATED',
        entityType: 'LegalProcess',
        entityId: process.id,
        newValue: { tagIds },
        source: 'WEB',
      });
      return { processId: process.id, tags };
    },
  );
}
