import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { authenticate } from '../../security/authenticate.js';
import { requirePermission } from '../../security/authorize.js';
import { validated } from '../office/office-policy.js';
import { DEFAULT_DEADLINE_RULES } from './deadline-presets.js';
import { apiError, audit, fromRecord, ruleCode } from './deadlines.service.js';

/** Rotas de regras de prazos, separadas do módulo principal (R2). */

const createRuleSchema = z
  .object({
    code: ruleCode,
    label: z.string().trim().min(5).max(160),
    branch: z.enum([
      'CIVIL',
      'BUSINESS',
      'CRIMINAL',
      'LABOR',
      'SOCIAL_SECURITY_ADMIN',
      'INSOLVENCY',
    ]),
    nature: z.enum(['PROCESSUAL', 'MATERIAL', 'ADMINISTRATIVE']),
    countMode: z.enum(['BUSINESS_DAYS', 'CALENDAR_DAYS', 'YEARS', 'FIXED_EVENT']),
    quantity: z.number().int().min(0).max(5000),
    endRoll: z.enum(['NONE', 'NEXT_BUSINESS']),
    recess: z.boolean(),
    doubleEligible: z.boolean(),
    trigger: z.string().trim().min(12).max(500),
    sourceUrl: z.string().url().max(600),
    caveat: z.string().trim().min(12).max(800),
    active: z.boolean().default(true),
  })
  .strict();

export async function deadlineRulesRoutes(app: FastifyInstance) {
  app.get(
    '/deadlines/rules',
    { preHandler: [authenticate, requirePermission('calendar.read')] },
    async (req: any) => {
      const rows = await prisma.deadlineRule.findMany({
        where: { organizationId: req.auth.organizationId },
        orderBy: [{ code: 'asc' }, { version: 'desc' }],
      });
      const codes = new Set(rows.map((x) => x.code));
      return {
        rules: [
          ...DEFAULT_DEADLINE_RULES.filter((x) => !codes.has(x.code)).map((x) => ({
            ...x,
            approved: true,
            preset: true,
          })),
          ...rows.map((x) => ({
            ...fromRecord(x),
            approved: Boolean(x.approvedAt),
            preset: false,
            id: x.id,
          })),
        ],
      };
    },
  );
  app.post(
    '/deadlines/rules',
    { preHandler: [authenticate, requirePermission('calendar.manage')] },
    async (req: any, reply) => {
      const data = validated(reply, createRuleSchema, req.body);
      if (!data) return;
      try {
        const previous = await prisma.deadlineRule.findFirst({
          where: { organizationId: req.auth.organizationId, code: data.code },
          orderBy: { version: 'desc' },
          select: { version: true },
        });
        const row = await prisma.$transaction(async (tx) => {
          const created = await tx.deadlineRule.create({
            data: {
              ...data,
              organizationId: req.auth.organizationId,
              version: (previous?.version ?? 0) + 1,
            },
          });
          await audit(tx, req.auth, 'DEADLINE_RULE_VERSION_CREATED', 'DeadlineRule', created.id, {
            code: data.code,
            version: created.version,
          });
          return created;
        });
        return reply
          .code(201)
          .send({ id: row.id, code: row.code, version: row.version, approved: false });
      } catch (e) {
        return apiError(reply, e);
      }
    },
  );
  app.post(
    '/deadlines/rules/:id/approve',
    { preHandler: [authenticate, requirePermission('calendar.manage')] },
    async (req: any, reply) => {
      const item = await prisma.deadlineRule.findFirst({
        where: { id: req.params.id, organizationId: req.auth.organizationId },
      });
      if (!item) return reply.code(404).send({ error: 'NOT_FOUND' });
      if (item.approvedAt) return reply.code(409).send({ error: 'ALREADY_REVIEWED' });
      const done = await prisma.$transaction(async (tx) => {
        const updated = await tx.deadlineRule.update({
          where: { id: item.id },
          data: { approvedAt: new Date(), approvedById: req.auth.userId },
        });
        await audit(tx, req.auth, 'DEADLINE_RULE_APPROVED', 'DeadlineRule', item.id, {
          code: item.code,
          version: item.version,
        });
        return updated;
      });
      return { id: done.id, approved: true };
    },
  );
}
