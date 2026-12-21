import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { authenticate } from '../../security/authenticate.js';
import { requirePermission } from '../../security/authorize.js';
import { dateOnly, dayString, validated } from '../office/office-policy.js';
import {
  annotateCalendarCoverage,
  findActiveHoliday,
  recordCalendarChange,
  recordHolidayCalendarChange,
  withDeadlineCalendar,
} from './calendar-coverage-validity.js';
import { forensicCalendarTribunals, importForensicCalendars } from './forensic-calendars.js';
import {
  apiError,
  brToday,
  audit,
  calendarChangeAuth,
  cityCode,
  courtCode,
  deactivateHolidaySchema,
  holidaySchema,
  stateCode,
} from './deadlines.service.js';

/** Rotas de calendário de prazos (cobertura, feriados, suspensões), separadas das rotas de prazos (R2). */

const coverageSchema = z
  .object({
    tribunalCode: courtCode,
    state: stateCode,
    city: cityCode,
    year: z.number().int().min(2000).max(2100),
    sourceUrl: z
      .string()
      .url()
      .max(600)
      .refine((x) => x.startsWith('https://')),
    evidence: z.string().trim().min(12).max(800),
    reviewAcknowledged: z.literal(true),
  })
  .strict();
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
      new Date(x.to + 'T00:00:00Z').getTime() - new Date(x.from + 'T00:00:00Z').getTime() <=
        366 * 86400000,
    { message: 'INVALID_RANGE' },
  );
const revokeSuspensionSchema = z.object({ reason: z.string().trim().min(12).max(800) }).strict();

export async function deadlineCalendarRoutes(app: FastifyInstance) {
  app.get(
    '/deadlines/calendar-coverage',
    { preHandler: [authenticate, requirePermission('calendar.read')] },
    async (req: any) => {
      const items = await prisma.courtCalendarCoverage.findMany({
        where: { organizationId: req.auth.organizationId },
        orderBy: [{ year: 'desc' }, { tribunalCode: 'asc' }],
        take: 500,
      });
      return { items: await annotateCalendarCoverage(req.auth.organizationId, items) };
    },
  );
  app.post(
    '/deadlines/calendar-coverage',
    { preHandler: [authenticate, requirePermission('calendar.manage')] },
    async (req: any, reply) => {
      const data = validated(reply, coverageSchema, req.body);
      if (!data) return;
      const entry = await withDeadlineCalendar(req.auth.organizationId, async (tx) => {
        // Zod accepts an omitted municipality for broad calendar coverage, while the
        // database always requires a stable string scope ('' = no city specified).
        const city = data.city ?? '';
        const { reviewAcknowledged: _, ...record } = data;
        const result = await tx.courtCalendarCoverage.upsert({
          where: {
            organizationId_tribunalCode_state_city_year: {
              organizationId: req.auth.organizationId,
              tribunalCode: data.tribunalCode,
              state: data.state,
              city,
              year: data.year,
            },
          },
          create: {
            ...record,
            city,
            verifiedAt: new Date(),
            organizationId: req.auth.organizationId,
            verifiedById: req.auth.userId,
          },
          update: {
            sourceUrl: data.sourceUrl,
            evidence: data.evidence,
            verifiedAt: new Date(),
            verifiedById: req.auth.userId,
          },
        });
        await audit(
          tx,
          req.auth,
          'DEADLINE_CALENDAR_VERIFIED',
          'CourtCalendarCoverage',
          result.id,
          {
            tribunalCode: result.tribunalCode,
            state: result.state,
            city: result.city,
            year: result.year,
          },
        );
        return result;
      });
      return reply.code(201).send(entry);
    },
  );

  // Calendars are entered by authorized staff against an external source.
  // This does not assert that an entire year or tribunal calendar is verified.
  app.get(
    '/deadlines/holidays',
    { preHandler: [authenticate, requirePermission('calendar.read')] },
    async (req: any, reply) => {
      const parsed = z
        .object({ year: z.coerce.number().int().min(2000).max(2100).optional() })
        .strict()
        .safeParse(req.query ?? {});
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      const year = parsed.data.year ?? Number(brToday().slice(0, 4));
      const rows = await prisma.courtHoliday.findMany({
        where: {
          organizationId: req.auth.organizationId,
          date: { gte: dateOnly(year + '-01-01'), lt: dateOnly(year + 1 + '-01-01') },
        },
        select: {
          id: true,
          name: true,
          date: true,
          tribunalCode: true,
          state: true,
          city: true,
          notes: true,
          active: true,
        },
        orderBy: [{ date: 'asc' }, { name: 'asc' }],
        take: 500,
      });
      return {
        year,
        items: rows.map((row) => ({ ...row, date: row.date.toISOString().slice(0, 10) })),
        notice:
          'Registros informados pelo escritorio; valide a fonte oficial e a cobertura de cada tribunal/ano antes de aprovar prazos.',
      };
    },
  );
  app.post(
    '/deadlines/holidays',
    { preHandler: [authenticate, requirePermission('calendar.manage')] },
    async (req: any, reply) => {
      const parsed = holidaySchema.safeParse(req.body);
      if (!parsed.success)
        return reply.code(400).send({ error: 'INVALID_INPUT', details: parsed.error.flatten() });
      const data = parsed.data;
      const scope = {
        tribunalCode:
          data.scope === 'TRIBUNAL' || data.scope === 'CITY' ? data.tribunalCode! : null,
        state: data.scope === 'NATIONAL' ? null : data.state!,
        city: data.scope === 'CITY' ? data.city! : null,
      };
      const identity = {
        organizationId: req.auth.organizationId,
        date: dateOnly(data.date),
        name: data.name,
        ...scope,
      };
      const item = await withDeadlineCalendar(req.auth.organizationId, async (tx) => {
        const existing = await findActiveHoliday(tx, identity);
        if (existing) return null;
        const created = await tx.courtHoliday.create({
          data: {
            ...identity,
            active: true,
            notes: JSON.stringify({
              scope: data.scope,
              sourceUrl: data.sourceUrl,
              evidence: data.evidence,
            }),
          },
        });
        await audit(tx, req.auth, 'DEADLINE_HOLIDAY_CREATED', 'CourtHoliday', created.id, {
          name: data.name,
          date: data.date,
          scope: data.scope,
          tribunalCode: created.tribunalCode,
          state: created.state,
          city: created.city,
          sourceUrl: data.sourceUrl,
          evidence: data.evidence,
        });
        await recordHolidayCalendarChange(
          tx,
          req.auth.userId,
          created,
          data.name + ' — ' + data.evidence,
        );
        return created;
      });
      if (!item) return reply.code(409).send({ error: 'HOLIDAY_ALREADY_EXISTS' });
      return reply
        .code(201)
        .send({ id: item.id, active: item.active, date: data.date, scope: data.scope });
    },
  );
  app.post(
    '/deadlines/holidays/import-forensic',
    { preHandler: [authenticate, requirePermission('calendar.manage')] },
    async (req: any, reply) => {
      const parsed = z
        .object({
          tribunals: z
            .array(z.enum(forensicCalendarTribunals as [string, ...string[]]))
            .max(20)
            .optional(),
          years: z.array(z.number().int().min(2026).max(2027)).max(4).optional(),
        })
        .strict()
        .safeParse(req.body ?? {});
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      try {
        const result = await withDeadlineCalendar(req.auth.organizationId, async (tx) => {
          const imported = await importForensicCalendars(tx, calendarChangeAuth(req), parsed.data);
          await audit(
            tx,
            req.auth,
            'DEADLINE_CALENDAR_IMPORTED',
            'CourtHoliday',
            'forensic-calendars',
            imported,
          );
          return imported;
        });
        return reply.code(201).send(result);
      } catch (e) {
        return apiError(reply, e);
      }
    },
  );
  app.post(
    '/deadlines/holidays/:id/deactivate',
    { preHandler: [authenticate, requirePermission('calendar.manage')] },
    async (req: any, reply) => {
      const parsed = deactivateHolidaySchema.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      const id = z.string().trim().min(1).max(120).safeParse(req.params?.id);
      if (!id.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      try {
        const updated = await withDeadlineCalendar(req.auth.organizationId, async (tx) => {
          const row = await tx.courtHoliday.findFirst({
            where: { id: id.data, organizationId: req.auth.organizationId },
            select: {
              id: true,
              active: true,
              name: true,
              date: true,
              tribunalCode: true,
              state: true,
              city: true,
            },
          });
          if (!row) return { result: 'NOT_FOUND' };
          if (!row.active) return { result: 'ALREADY_INACTIVE' };
          const result = await tx.courtHoliday.updateMany({
            where: { id: row.id, organizationId: req.auth.organizationId, active: true },
            data: { active: false },
          });
          if (result.count !== 1) return { result: 'ALREADY_INACTIVE' };
          await audit(tx, req.auth, 'DEADLINE_HOLIDAY_DEACTIVATED', 'CourtHoliday', row.id, {
            name: row.name,
            date: row.date.toISOString().slice(0, 10),
            tribunalCode: row.tribunalCode,
            state: row.state,
            city: row.city,
            reason: parsed.data.reason,
          });
          await recordHolidayCalendarChange(
            tx,
            req.auth.userId,
            { ...row, organizationId: req.auth.organizationId },
            parsed.data.reason,
          );
          return { result: 'OK' };
        });
        if (updated.result === 'NOT_FOUND') return reply.code(404).send({ error: 'NOT_FOUND' });
        if (updated.result === 'ALREADY_INACTIVE')
          return reply.code(409).send({ error: 'HOLIDAY_ALREADY_INACTIVE' });
        return { id: id.data, active: false };
      } catch (e) {
        return apiError(reply, e);
      }
    },
  );
  // A revoked suspension remains stored for documentary purposes.
  // Its revocation is recorded in an immutable AuditEvent and excluded from calculations.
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
