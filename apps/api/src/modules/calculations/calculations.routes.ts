import type { FastifyInstance } from 'fastify';
import { sendError } from '../../http/app-error.js';
import { parsePagination } from '../../http/pagination.js';
import { prisma } from '../../db/prisma.js';
import { authenticate } from '../../security/authenticate.js';
import { requirePermission } from '../../security/authorize.js';
import { audit } from '../audit/audit.service.js';
import { canTransitionCalculation } from './pjecalc-policy.js';
import { PjeCalcService } from './pjecalc.service.js';
const pje = new PjeCalcService();
const ALLOWED = new Set([
  'DRAFT',
  'DATA_PENDING',
  'READY_FOR_REVIEW',
  'VALIDATED',
  'PJC_GENERATED',
  'QUEUED',
  'PROCESSING',
  'COMPLETED',
  'COMPLETED_WITH_WARNINGS',
  'FAILED',
  'CANCELLED',
]);
const fail = (reply: any, e: any) => sendError(reply, e);
export async function calculationsRoutes(app: FastifyInstance) {
  app.get(
    '/calculations',
    { preHandler: [authenticate, requirePermission('process.read')] },
    (req: any) => {
      const { skip, take } = parsePagination(req.query);
      return prisma.calculation.findMany({
        where: { organizationId: req.auth.organizationId },
        orderBy: { updatedAt: 'desc' },
        skip,
        take,
        include: {
          process: { select: { id: true, npu: true, claimant: true, defendant: true } },
          _count: { select: { versions: true, artifacts: true, executions: true } },
        },
      });
    },
  );
  app.get(
    '/calculations/:id',
    { preHandler: [authenticate, requirePermission('process.read')] },
    async (req: any, reply) => {
      const c = await pje.get(req.params.id, req.auth.organizationId);
      return c ?? reply.code(404).send({ error: 'NOT_FOUND' });
    },
  );
  app.post(
    '/processes/:id/calculations',
    { preHandler: [authenticate, requirePermission('process.update')] },
    async (req: any, reply) => {
      const process = await prisma.legalProcess.findFirst({
        where: { id: req.params.id, organizationId: req.auth.organizationId, deletedAt: null },
      });
      if (!process) return reply.code(404).send({ error: 'NOT_FOUND' });
      const calculation = await prisma.calculation.create({
        data: {
          organizationId: req.auth.organizationId,
          processId: process.id,
          parameters: req.body?.parameters ?? {},
          notes: req.body?.notes ? String(req.body.notes) : null,
        },
      });
      await audit.record({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        processId: process.id,
        action: 'CALCULATION_CREATED',
        entityType: 'Calculation',
        entityId: calculation.id,
        newValue: { status: calculation.status },
        source: 'WEB',
      });
      return reply.code(201).send(calculation);
    },
  );
  app.patch(
    '/calculations/:id',
    { preHandler: [authenticate, requirePermission('process.update')] },
    async (req: any, reply) => {
      const existing = await prisma.calculation.findFirst({
        where: { id: req.params.id, organizationId: req.auth.organizationId },
      });
      if (!existing) return reply.code(404).send({ error: 'NOT_FOUND' });
      const status = req.body?.status ? String(req.body.status) : undefined;
      if (
        status &&
        (!ALLOWED.has(status) || !canTransitionCalculation(existing.status as any, status as any))
      )
        return reply.code(400).send({ error: 'INVALID_STATUS_TRANSITION' });
      const updated = await prisma.calculation.update({
        where: { id: existing.id },
        data: {
          ...(status ? { status: status as any } : {}),
          ...(req.body?.parameters !== undefined
            ? { parameters: req.body.parameters, status: 'READY_FOR_REVIEW' as any }
            : {}),
          ...(req.body?.notes !== undefined ? { notes: String(req.body.notes ?? '') || null } : {}),
        },
      });
      await audit.record({
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        processId: existing.processId,
        action: 'CALCULATION_UPDATED',
        entityType: 'Calculation',
        entityId: existing.id,
        previousValue: existing,
        newValue: updated,
        source: 'WEB',
      });
      return updated;
    },
  );
  app.post(
    '/calculations/:id/validate',
    { preHandler: [authenticate, requirePermission('process.update')] },
    async (req: any, reply) => {
      try {
        const v = await pje.validate(req.params.id, req.auth.organizationId, req.auth.userId);
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          action: 'CALCULATION_VALIDATED',
          entityType: 'Calculation',
          entityId: req.params.id,
          newValue: { version: v.version },
          source: 'WEB',
        });
        return v;
      } catch (e) {
        return fail(reply, e);
      }
    },
  );
  app.post(
    '/calculations/:id/pjecalc/package',
    { preHandler: [authenticate, requirePermission('process.update')] },
    async (req: any, reply) => {
      try {
        return await pje.generatePreparationPackage(req.params.id, req.auth.organizationId);
      } catch (e) {
        return fail(reply, e);
      }
    },
  );
  app.post(
    '/calculations/:id/pjecalc/import',
    { preHandler: [authenticate, requirePermission('process.update')] },
    async (req: any, reply) => {
      try {
        const fileName = String(req.body?.fileName ?? '');
        const bytes = Buffer.from(String(req.body?.contentBase64 ?? ''), 'base64');
        return await pje.importPjc(req.params.id, req.auth.organizationId, fileName, bytes);
      } catch (e) {
        return fail(reply, e);
      }
    },
  );
  app.post(
    '/calculations/:id/pjecalc/executions',
    { preHandler: [authenticate, requirePermission('process.update')] },
    async (req: any, reply) => {
      try {
        return reply.code(202).send(await pje.queue(req.params.id, req.auth.organizationId));
      } catch (e) {
        return fail(reply, e);
      }
    },
  );
  app.get(
    '/calculations/:id/compare',
    { preHandler: [authenticate, requirePermission('process.read')] },
    async (req: any, reply) => {
      try {
        return await pje.compare(
          req.params.id,
          req.auth.organizationId,
          Number(req.query.from),
          Number(req.query.to),
        );
      } catch (e) {
        return fail(reply, e);
      }
    },
  );
  app.get(
    '/calculations/:id/artifacts',
    { preHandler: [authenticate, requirePermission('process.read')] },
    async (req: any, reply) => {
      const c = await prisma.calculation.findFirst({
        where: { id: req.params.id, organizationId: req.auth.organizationId },
      });
      if (!c) return reply.code(404).send({ error: 'NOT_FOUND' });
      return prisma.pjeCalcArtifact.findMany({
        where: { calculationId: c.id },
        orderBy: { createdAt: 'desc' },
      });
    },
  );
}
