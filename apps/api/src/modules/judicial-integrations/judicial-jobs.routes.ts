import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { cnjNpuDigits } from '@sysadv/contracts';
import { prisma } from '../../db/prisma.js';
import { authenticate } from '../../security/authenticate.js';
import { requirePermission } from '../../security/authorize.js';
import { audit } from '../audit/audit.service.js';
import { publicJob } from './jobs.js';
import { JudicialPolicyError, requireReadyConnection } from './policy.js';
import { sendError } from './judicial.service.js';

/** Rotas de jobs, quarentena, triagem e publicações, separadas das rotas judiciais (R2). */

export async function judicialJobsRoutes(app: FastifyInstance) {
  app.get(
    '/integracoes/jobs',
    { preHandler: [authenticate, requirePermission('publication.read')] },
    async (req: any) => {
      const take = Math.min(100, Math.max(1, Number(req.query?.limit) || 30));
      const rows = await prisma.judicialJob.findMany({
        where: { organizationId: req.auth.organizationId },
        orderBy: { createdAt: 'desc' },
        take,
      });
      return { jobs: rows.map((row) => publicJob(row)) };
    },
  );
  app.get(
    '/integracoes/jobs/:id',
    { preHandler: [authenticate, requirePermission('publication.read')] },
    async (req: any, reply) => {
      const job = await prisma.judicialJob.findFirst({
        where: { id: req.params.id, organizationId: req.auth.organizationId },
      });
      return job ? publicJob(job) : reply.code(404).send({ error: 'JOB_NOT_FOUND' });
    },
  );
  app.post(
    '/integracoes/jobs/:id/retomar',
    { preHandler: [authenticate, requirePermission('publication.sync')] },
    async (req: any, reply) => {
      try {
        const job = await prisma.judicialJob.findFirst({
          where: { id: req.params.id, organizationId: req.auth.organizationId },
          include: { connection: true },
        });
        if (!job) throw new JudicialPolicyError('JOB_NOT_FOUND', 404);
        if (!['partial', 'failed', 'blocked'].includes(job.status))
          throw new JudicialPolicyError('JOB_NOT_RESUMABLE', 409);
        requireReadyConnection(job.connection, 'searchPublications');
        const updated = await prisma.judicialJob.update({
          where: { id: job.id },
          data: { status: 'queued', attempts: 0, lastErrorCode: null, completeness: 'unknown' },
        });
        return reply.code(202).send(publicJob(updated));
      } catch (e) {
        return sendError(reply, e);
      }
    },
  );
  app.get(
    '/integracoes/quarentena',
    { preHandler: [authenticate, requirePermission('source.manage')] },
    async (req: any) => ({
      items: await prisma.judicialQuarantine.findMany({
        where: { organizationId: req.auth.organizationId },
        select: { id: true, jobId: true, errorCode: true, occurredAt: true },
        orderBy: { occurredAt: 'desc' },
        take: 100,
      }),
    }),
  );
  app.get(
    '/integracoes/triagem',
    { preHandler: [authenticate, requirePermission('publication.read')] },
    async (req: any) => {
      const publications = await prisma.officialPublication.findMany({
        where: {
          organizationId: req.auth.organizationId,
          processId: null,
          sourceId: { not: null },
        },
        select: {
          id: true,
          npu: true,
          tribunal: true,
          title: true,
          actType: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      const missingNpu = await prisma.judicialRecordVersion.count({
        where: { organizationId: req.auth.organizationId, namespace: 'DJEN', publicationId: null },
      });
      return {
        publications,
        withoutProcessNumber: missingNpu,
        notice:
          'Registros sem numero CNJ ficam no historico de captura; nao e feita vinculacao por nome.',
      };
    },
  );
  app.post(
    '/publicacoes/:id/vincular',
    { preHandler: [authenticate, requirePermission('publication.sync')] },
    async (req: any, reply) => {
      try {
        const body = z
          .object({ processId: z.string().min(1), expectedUpdatedAt: z.string().datetime() })
          .strict()
          .parse(req.body);
        const [process, publication] = await Promise.all([
          prisma.legalProcess.findFirst({
            where: { id: body.processId, organizationId: req.auth.organizationId, deletedAt: null },
          }),
          prisma.officialPublication.findFirst({
            where: { id: req.params.id, organizationId: req.auth.organizationId },
          }),
        ]);
        if (!process || !publication) throw new JudicialPolicyError('NOT_FOUND', 404);
        const number = cnjNpuDigits(process.npu);
        if (!number || number !== cnjNpuDigits(publication.npu))
          throw new JudicialPolicyError('PROCESS_NUMBER_MISMATCH', 409);
        const updated = await prisma.officialPublication.updateMany({
          where: {
            id: publication.id,
            organizationId: req.auth.organizationId,
            updatedAt: new Date(body.expectedUpdatedAt),
          },
          data: { processId: process.id },
        });
        if (updated.count !== 1) throw new JudicialPolicyError('PUBLICATION_VERSION_CONFLICT', 409);
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          processId: process.id,
          action: 'JUDICIAL_PUBLICATION_LINKED',
          entityType: 'OfficialPublication',
          entityId: publication.id,
          source: 'JUDICIAL',
        });
        return { ok: true, publicationId: publication.id, processId: process.id };
      } catch (e) {
        return sendError(reply, e);
      }
    },
  );
  app.post(
    '/publicacoes/:id/leitura',
    { preHandler: [authenticate, requirePermission('publication.read')] },
    async (req: any, reply) => {
      try {
        const publication = await prisma.officialPublication.findFirst({
          where: { id: req.params.id, organizationId: req.auth.organizationId },
        });
        if (!publication) throw new JudicialPolicyError('NOT_FOUND', 404);
        const read = await prisma.judicialInternalRead.create({
          data: {
            organizationId: req.auth.organizationId,
            publicationId: publication.id,
            userId: req.auth.userId,
          },
        });
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          processId: publication.processId ?? undefined,
          action: 'PUBLICATION_INTERNAL_READ_ONLY',
          entityType: 'OfficialPublication',
          entityId: publication.id,
          source: 'JUDICIAL',
        });
        return reply
          .code(201)
          .send({ readId: read.id, readAt: read.readAt, officialAcknowledgement: false });
      } catch (e) {
        return sendError(reply, e);
      }
    },
  );
}
