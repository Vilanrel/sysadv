import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { authenticate } from '../../security/authenticate.js';
import { requirePermission } from '../../security/authorize.js';
import { dateOnly, dayString, validated } from '../office/office-policy.js';
import { recordCalendarChange, withDeadlineCalendar } from './calendar-coverage-validity.js';
import {
  apiError,
  brToday,
  audit,
  calendarChangeAuth,
  cityCode,
  courtCode,
  stateCode,
} from './deadlines.service.js';

/** Rotas de suspensões de prazos, separadas do calendário (R2). */

const suspensionSchema = z
  .object({
    tribunalCode: courtCode,
    state: stateCode,
    city: cityCode,
    from: dayString,
    to: dayString,
    reason: z.string().trim().min(5).max(200),
    evidence: z.string().trim().min(12).max(800),
    sourceUrl: z
      .string()
      .url()
      .max(600)
      .refine((x) => x.startsWith('https://')),
  })
  .strict()
  .refine(
    (x) =>
      x.to >= x.from &&
      new Date(`${x.to}T00:00:00Z`).getTime() - new Date(`${x.from}T00:00:00Z`).getTime() <=
        366 * 86400000,
    { message: 'INVALID_RANGE' },
  );
const revokeSuspensionSchema = z.object({ reason: z.string().trim().min(12).max(800) }).strict();

export async function deadlineSuspensionsRoutes(app: FastifyInstance) {
  app.get(
    '/deadlines/suspensions',
    { preHandler: [authenticate, requirePermission('calendar.read')] },
    async (req: any, reply) => {
      const parsed = z
        .object({ year: z.coerce.number().int().min(2000).max(2100).optional() })
        .strict()
        .safeParse(req.query ?? {});
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      const year = parsed.data.year ?? Number(brToday().slice(0, 4));
      const rows = await prisma.courtSuspension.findMany({
        where: {
          organizationId: req.auth.organizationId,
          from: { lte: dateOnly(year + '-12-31') },
          to: { gte: dateOnly(year + '-01-01') },
        },
        orderBy: [{ from: 'desc' }, { createdAt: 'desc' }],
        take: 500,
      });
      const revocations = rows.length
        ? await prisma.auditEvent.findMany({
            where: {
              organizationId: req.auth.organizationId,
              entityType: 'CourtSuspension',
              action: 'DEADLINE_SUSPENSION_REVOKED',
              entityId: { in: rows.map((row) => row.id) },
            },
            select: { entityId: true, createdAt: true, newValue: true },
          })
        : [];
      const revoked = new Map(revocations.map((item) => [item.entityId, item]));
      return {
        year,
        items: rows.map((row) => ({
          id: row.id,
          tribunalCode: row.tribunalCode,
          state: row.state,
          city: row.city,
          from: row.from.toISOString().slice(0, 10),
          to: row.to.toISOString().slice(0, 10),
          reason: row.reason,
          evidence: row.evidence,
          active: !revoked.has(row.id),
          revokedAt: revoked.get(row.id)?.createdAt.toISOString() ?? null,
        })),
      };
    },
  );
  app.post(
    '/deadlines/suspensions',
    { preHandler: [authenticate, requirePermission('calendar.manage')] },
    async (req: any, reply) => {
      const data = validated(reply, suspensionSchema, req.body);
      if (!data) return;
      try {
        const result = await withDeadlineCalendar(req.auth.organizationId, async (tx) => {
          const { sourceUrl, ...record } = data;
          const entry = await tx.courtSuspension.create({
            data: {
              ...record,
              city: data.city ?? '',
              from: dateOnly(data.from),
              to: dateOnly(data.to),
              evidence: 'Fonte HTTPS: ' + sourceUrl + '\n' + data.evidence,
              organizationId: req.auth.organizationId,
              approvedById: req.auth.userId,
            },
          });
          await audit(tx, req.auth, 'COURT_SUSPENSION_CREATED', 'CourtSuspension', entry.id, {
            scope: { tribunalCode: data.tribunalCode, state: data.state, city: data.city ?? '' },
            from: data.from,
            to: data.to,
            reason: data.reason,
            sourceUrl,
            evidence: data.evidence,
          });
          await recordCalendarChange(tx, calendarChangeAuth(req), 'CourtSuspension', entry.id, {
            reason: data.reason,
            from: data.from,
            to: data.to,
            state: data.state,
            tribunalCode: data.tribunalCode,
            city: data.city ?? null,
          });
          return entry;
        });
        return reply.code(201).send({
          id: result.id,
          active: true,
          tribunalCode: result.tribunalCode,
          state: result.state,
          city: result.city,
          from: data.from,
          to: data.to,
        });
      } catch (e) {
        return apiError(reply, e);
      }
    },
  );
  app.post(
    '/deadlines/suspensions/:id/revoke',
    { preHandler: [authenticate, requirePermission('calendar.manage')] },
    async (req: any, reply) => {
      const payload = validated(reply, revokeSuspensionSchema, req.body);
      if (!payload) return;
      const id = z.string().trim().min(1).max(120).safeParse(req.params?.id);
      if (!id.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      try {
        const result = await withDeadlineCalendar(req.auth.organizationId, async (tx) => {
          // Serialise concurrent revocation attempts, avoiding duplicate audit events.
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${id.data}))`;
          const row = await tx.courtSuspension.findFirst({
            where: { id: id.data, organizationId: req.auth.organizationId },
          });
          if (!row) return 'NOT_FOUND';
          const previous = await tx.auditEvent.findFirst({
            where: {
              organizationId: req.auth.organizationId,
              entityType: 'CourtSuspension',
              entityId: row.id,
              action: 'DEADLINE_SUSPENSION_REVOKED',
            },
          });
          if (previous) return 'ALREADY_REVOKED';
          await audit(tx, req.auth, 'DEADLINE_SUSPENSION_REVOKED', 'CourtSuspension', row.id, {
            reason: payload.reason,
            from: row.from.toISOString().slice(0, 10),
            to: row.to.toISOString().slice(0, 10),
            tribunalCode: row.tribunalCode,
            state: row.state,
            city: row.city,
          });
          await recordCalendarChange(tx, calendarChangeAuth(req), 'CourtSuspension', row.id, {
            reason: payload.reason,
            from: row.from.toISOString().slice(0, 10),
            to: row.to.toISOString().slice(0, 10),
            tribunalCode: row.tribunalCode,
            state: row.state,
            city: row.city || null,
          });
          return 'REVOKED';
        });
        if (result === 'NOT_FOUND') return reply.code(404).send({ error: 'NOT_FOUND' });
        if (result === 'ALREADY_REVOKED')
          return reply.code(409).send({ error: 'SUSPENSION_ALREADY_REVOKED' });
        return { id: id.data, active: false };
      } catch (e) {
        return apiError(reply, e);
      }
    },
  );
}
