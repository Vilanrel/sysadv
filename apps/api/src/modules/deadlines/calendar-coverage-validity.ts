import type { Prisma, CourtCalendarCoverage, CourtHoliday } from '@prisma/client';
import { prisma } from '../../db/prisma.js';

export type CalendarChange = {
  from: string;
  to: string;
  reason?: string;
  state: string | null;
  tribunalCode: string | null;
  city: string | null;
};
type Coverage = Pick<
  CourtCalendarCoverage,
  'year' | 'verifiedAt' | 'tribunalCode' | 'state' | 'city'
>;
const validDay = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
function readChange(value: unknown): CalendarChange | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const obj = value as Record<string, unknown>;
  if (!validDay(obj.from) || !validDay(obj.to) || obj.from > obj.to) return null;
  const asScope = (v: unknown) => (v === null ? null : typeof v === 'string' ? v : null);
  return {
    from: obj.from as string,
    to: obj.to as string,
    tribunalCode: asScope(obj.tribunalCode),
    state: asScope(obj.state),
    city: asScope(obj.city),
  };
}
export function changeImpactsCoverage(coverage: Coverage, change: CalendarChange): boolean {
  const y = coverage.year;
  if (change.from > y + '-12-31' || change.to < y + '-01-01') return false;
  if (change.state && change.state !== coverage.state) return false;
  if (change.tribunalCode && change.tribunalCode !== coverage.tribunalCode) return false;
  // Municipal changes invalidate the precise municipality and the general
  // tribunal scope, which otherwise incorrectly implies municipality coverage.
  if (change.city && coverage.city !== '' && change.city !== coverage.city) return false;
  return true;
}
/** A recorded verification is stale if the underlying calendar has changed since.
 * No persisted record or historical verification evidence is deleted. */
export async function annotateCalendarCoverage<T extends Coverage>(
  organizationId: string,
  coverages: T[],
  db: Prisma.TransactionClient = prisma,
): Promise<Array<T & { verified: boolean; needsRevalidation: boolean }>> {
  if (!coverages.length) return [];
  const earliest = coverages.reduce(
    (date, row) => (row.verifiedAt < date ? row.verifiedAt : date),
    coverages[0].verifiedAt,
  );
  const changes = await db.auditEvent.findMany({
    where: { organizationId, action: 'DEADLINE_CALENDAR_CHANGED', createdAt: { gte: earliest } },
    select: { createdAt: true, newValue: true },
    orderBy: { createdAt: 'desc' },
    take: 10001,
  });
  // Fail closed if the audit history exceeds the inspection budget.
  if (changes.length > 10000)
    return coverages.map((row) => ({ ...row, verified: false, needsRevalidation: true }));
  const events = changes.map((row) => ({ at: row.createdAt, change: readChange(row.newValue) }));
  return coverages.map((row) => {
    const stale = events.some(
      (event) =>
        event.at >= row.verifiedAt && (!event.change || changeImpactsCoverage(row, event.change)),
    );
    return { ...row, verified: !stale, needsRevalidation: stale };
  });
}
// Allow a preceding 15-second provider call to finish, then reserve enough time
// for our own dispatch or calendar write. PostgreSQL releases the lock at commit.
export async function withDeadlineCalendar<T>(
  organizationId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SET LOCAL lock_timeout = '25s'`;
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(73121, hashtext(${organizationId}))`;
        return work(tx);
      },
      { maxWait: 30000, timeout: 60000 },
    );
  } catch (error) {
    const dbError = error as { code?: string; meta?: { code?: string } };
    if (dbError.code === 'P2024' || dbError.code === 'P2028' || dbError.meta?.code === '55P03') {
      throw Object.assign(new Error('CALENDAR_BUSY'), { statusCode: 503 });
    }
    throw error;
  }
}
type HolidayIdentity = Pick<
  CourtHoliday,
  'organizationId' | 'name' | 'date' | 'state' | 'tribunalCode' | 'city'
>;
const upper = (value: string | null) => value?.trim().toLocaleUpperCase('pt-BR') || null;

// Old Agenda entries retained the spelling supplied by the user. Compare with the
// same casing rules as the calculation engine, independently of database collation.
export async function findActiveHoliday(tx: Prisma.TransactionClient, identity: HolidayIdentity) {
  const { organizationId, name, date } = identity;
  const rows = await tx.courtHoliday.findMany({
    where: { organizationId, name, date, active: true },
    select: { id: true, state: true, tribunalCode: true, city: true },
  });
  return rows.find(
    (row) =>
      upper(row.state) === upper(identity.state) &&
      upper(row.city) === upper(identity.city) &&
      upper(row.tribunalCode) === upper(identity.tribunalCode),
  );
}

export function recordHolidayCalendarChange(
  tx: Prisma.TransactionClient,
  userId: string,
  holiday: Pick<CourtHoliday, 'id' | 'organizationId' | 'date' | 'state' | 'tribunalCode' | 'city'>,
  reason: string,
) {
  const day = holiday.date.toISOString().slice(0, 10);
  return recordCalendarChange(
    tx,
    { organizationId: holiday.organizationId, userId },
    'CourtHoliday',
    holiday.id,
    {
      from: day,
      to: day,
      reason,
      state: upper(holiday.state),
      tribunalCode: upper(holiday.tribunalCode),
      city: upper(holiday.city),
    },
  );
}
export async function recordCalendarChange(
  tx: Prisma.TransactionClient,
  auth: { organizationId: string; userId: string },
  entityType: 'CourtHoliday' | 'CourtSuspension',
  entityId: string,
  change: CalendarChange,
) {
  await tx.auditEvent.create({
    data: {
      organizationId: auth.organizationId,
      userId: auth.userId,
      action: 'DEADLINE_CALENDAR_CHANGED',
      entityType,
      entityId,
      createdAt: new Date(),
      newValue: change as unknown as Prisma.InputJsonObject,
      source: 'WEB',
    },
  });
  const cases = await tx.deadlineCase.findMany({
    where: {
      organizationId: auth.organizationId,
      status: { in: ['APPROVED', 'PENDING_REVIEW', 'NEEDS_REVIEW'] },
      ...(change.state ? { state: change.state } : {}),
      ...(change.tribunalCode ? { tribunalCode: change.tribunalCode } : {}),
      ...(change.city ? { city: change.city } : {}),
      legalDueOn: { gte: new Date(change.from) },
      OR: [
        { anchorDate: { lte: new Date(change.to) } },
        { internalDueOn: { lte: new Date(change.to) } },
      ],
    },
    include: { alerts: true },
  });
  // Chunk the snapshot inserts and id predicates to bound SQL statement size.
  for (let offset = 0; offset < cases.length; offset += 100) {
    const batch = cases.slice(offset, offset + 100);
    const pending = batch.filter((item) => item.status === 'PENDING_REVIEW').map((item) => item.id);
    const recalculated = pending.length
      ? await tx.auditEvent.findMany({
          where: {
            organizationId: auth.organizationId,
            entityType: 'DeadlineCase',
            entityId: { in: pending },
            action: 'DEADLINE_RECALCULATED',
          },
          select: { entityId: true },
          distinct: ['entityId'],
        })
      : [];
    const revised = new Set(recalculated.map((event) => event.entityId));
    const impacted = batch.filter(
      (item) => item.status !== 'PENDING_REVIEW' || revised.has(item.id),
    );
    if (!impacted.length) continue;
    await tx.auditEvent.createMany({
      data: impacted.map((item) => ({
        ...auth,
        processId: item.processId,
        action: 'DEADLINE_REVIEW_REQUIRED',
        entityType: 'DeadlineCase',
        entityId: item.id,
        previousValue: JSON.parse(JSON.stringify(item)),
        newValue: { entityType, entityId, ...change },
        source: 'WEB',
      })),
    });
    const ids = impacted.map((item) => item.id);
    await tx.deadlineCase.updateMany({
      where: { organizationId: auth.organizationId, id: { in: ids } },
      data: {
        status: 'NEEDS_REVIEW',
        calendarVerified: false,
        reviewerId: null,
        reviewedAt: null,
        reviewNotes: null,
      },
    });
    const alertIds = impacted.flatMap((item) => item.alerts.map((a) => a.id));
    if (!alertIds.length) continue;
    const source = {
      organizationId: auth.organizationId,
      sourceType: 'DEADLINE_ALERT',
      sourceId: { in: alertIds },
    };
    await tx.notificationEmailDelivery.updateMany({
      where: {
        organizationId: auth.organizationId,
        notification: source,
        status: { in: ['PENDING', 'FAILED', 'SENDING'] },
      },
      data: { status: 'CANCELLED', lastError: 'CALENDAR_CHANGED' },
    });
    await tx.notificationInbox.updateMany({
      where: source,
      data: {
        title: 'Alerta suspenso por alteração de calendário',
        body: 'Este cálculo exige nova revisão. Consulte a fila de prazos.',
        readAt: new Date(),
      },
    });
    await tx.deadlineAlert.deleteMany({
      where: { organizationId: auth.organizationId, deadlineId: { in: ids } },
    });
  }
}
