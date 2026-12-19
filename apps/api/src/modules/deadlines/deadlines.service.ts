import type { Prisma, DeadlineCase } from '@prisma/client';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { dateOnly, dayString } from '../office/office-policy.js';
import {
  addCalendarDays,
  calculateDeadline,
  DeadlineRuleError,
  type CalendarInfo,
  type LegalRule,
  type PreviewInput,
} from './deadline-engine.js';
import { DEFAULT_DEADLINE_RULES, getDefaultRule } from './deadline-presets.js';
import {
  annotateCalendarCoverage,
  withDeadlineCalendar,
  findActiveHoliday,
} from './calendar-coverage-validity.js';

/**
 * Serviço de prazos extraído das rotas (R2): schemas de entrada, resolução
 * de regra, calendário, cálculo e auditoria. As rotas ficam só com HTTP (extração R2, 2026-12-18).
 */

export const courtCode = z
  .string()
  .trim()
  .min(2)
  .max(24)
  .transform((s) => s.toUpperCase());
export const stateCode = z
  .string()
  .trim()
  .length(2)
  .transform((s) => s.toUpperCase());
export const cityCode = z
  .string()
  .trim()
  .max(100)
  .default('')
  .transform((s) => s.toLocaleUpperCase('pt-BR'));
export const ruleCode = z.string().regex(/^[A-Z][A-Z0-9_]{2,78}$/);
export const previewSchema = z
  .object({
    ruleCode,
    processId: z.string().min(1).max(120).nullable().optional(),
    anchorDate: dayString,
    anchorEvidence: z.string().trim().min(8).max(600),
    tribunalCode: courtCode,
    state: stateCode,
    city: cityCode,
    fileFormat: z.enum(['ELECTRONIC', 'PAPER']),
    doubleBasis: z
      .enum(['NONE', 'PUBLIC_ENTITY', 'PUBLIC_DEFENDER', 'SEPARATE_COUNSEL'])
      .default('NONE'),
    doubleJustification: z.string().trim().max(1500).optional(),
    fixedDueAt: z.string().datetime({ offset: true }).optional(),
    internalBusinessDays: z.number().int().min(0).max(20).default(2),
    natureConfirmation: z.enum(['PROCESSUAL', 'MATERIAL', 'ADMINISTRATIVE']),
    natureAcknowledged: z.literal(true),
  })
  .strict();

export const calendarChangeAuth = (req: any) => ({
  organizationId: req.auth.organizationId as string,
  userId: req.auth.userId as string,
});

export const holidaySchema = z
  .object({
    name: z.string().trim().min(4).max(160),
    date: dayString,
    scope: z.enum(['NATIONAL', 'STATE', 'TRIBUNAL', 'CITY']),
    state: stateCode.optional(),
    tribunalCode: courtCode.optional(),
    city: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .transform((v) => v.toLocaleUpperCase('pt-BR'))
      .optional(),
    sourceUrl: z
      .string()
      .url()
      .max(600)
      .refine((x) => x.startsWith('https://'), { message: 'HTTPS_SOURCE_REQUIRED' }),
    evidence: z.string().trim().min(12).max(800),
  })
  .strict()
  .superRefine((v, ctx) => {
    const allowed = {
      NATIONAL: !v.state && !v.tribunalCode && !v.city,
      STATE: !!v.state && !v.tribunalCode && !v.city,
      TRIBUNAL: !!v.state && !!v.tribunalCode && !v.city,
      CITY: !!v.state && !!v.tribunalCode && !!v.city,
    }[v.scope];
    if (!allowed)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scope'],
        message: 'INVALID_HOLIDAY_SCOPE',
      });
  });
export const deactivateHolidaySchema = z
  .object({ reason: z.string().trim().min(12).max(500) })
  .strict();

const normalizeScope = (scope: { tribunalCode: string; state: string; city: string }) => ({
  tribunalCode: scope.tribunalCode.toUpperCase(),
  state: scope.state.toUpperCase(),
  city: scope.city.toLocaleUpperCase('pt-BR'),
});
export function apiError(reply: any, e: unknown) {
  if (e instanceof DeadlineRuleError) return reply.code(422).send({ error: e.code });
  const msg = e instanceof Error ? e.message : 'INTERNAL_ERROR';
  const mapped: Record<string, number> = {
    CALENDAR_BUSY: 503,
    RULE_NOT_FOUND: 404,
    RULE_NOT_APPROVED: 409,
    PROCESS_NOT_FOUND: 404,
    NOT_FOUND: 404,
    CALENDAR_NOT_VERIFIED: 409,
    STALE_CALCULATION: 409,
    ALREADY_REVIEWED: 409,
    INVALID_STATE: 409,
    DIFFERENT_REVIEWER_REQUIRED: 403,
  };
  return reply.code(mapped[msg] ?? 500).send({ error: mapped[msg] ? msg : 'INTERNAL_ERROR' });
}
function hashCalculation(
  rule: LegalRule,
  input: PreviewInput,
  calendar: CalendarInfo,
  customRule: boolean,
) {
  const preset = customRule ? undefined : getDefaultRule(rule.code);
  // PostgreSQL JSONB reorders keys; reproduce the original serializer for both kinds of stored rules.
  const orderedRule = preset
    ? Object.fromEntries(Object.keys(preset).map((key) => [key, rule[key as keyof LegalRule]]))
    : fromRecord(rule);
  return createHash('sha256')
    .update(
      JSON.stringify({
        rule: orderedRule,
        input,
        holidays: [...calendar.holidays].sort(),
        suspensions: calendar.suspensions,
        years: calendar.verifiedYears,
      }),
    )
    .digest('hex');
}
export function fromRecord(x: any): LegalRule {
  return {
    code: x.code,
    version: x.version,
    label: x.label,
    branch: x.branch,
    nature: x.nature,
    countMode: x.countMode,
    quantity: x.quantity,
    endRoll: x.endRoll,
    recess: x.recess,
    doubleEligible: x.doubleEligible,
    trigger: x.trigger,
    sourceUrl: x.sourceUrl,
    caveat: x.caveat,
    active: x.active,
  };
}
async function resolveRule(org: string, code: string) {
  const r = await prisma.deadlineRule.findFirst({
    where: { organizationId: org, code, approvedAt: { not: null } },
    orderBy: { version: 'desc' },
  });
  if (r) return { rule: fromRecord(r), record: r };
  const draft = await prisma.deadlineRule.findFirst({
    where: { organizationId: org, code },
    orderBy: { version: 'desc' },
  });
  if (draft) return { rule: fromRecord(draft), record: draft };
  const builtin = getDefaultRule(code);
  if (!builtin) throw new Error('RULE_NOT_FOUND');
  return { rule: builtin, record: null };
}
async function checkProcess(
  org: string,
  id: string | null | undefined,
  db: Prisma.TransactionClient = prisma,
) {
  if (!id) return;
  const found = await db.legalProcess.findFirst({
    where: { id, organizationId: org, deletedAt: null },
    select: { id: true },
  });
  if (!found) throw new Error('PROCESS_NOT_FOUND');
}
const scoped = (
  h: { tribunalCode: string | null; state: string | null; city: string | null },
  scope: { tribunalCode: string; state: string; city: string },
) =>
  (!h.tribunalCode || h.tribunalCode.toUpperCase() === scope.tribunalCode) &&
  (!h.state || h.state.toUpperCase() === scope.state) &&
  (!h.city || h.city.toLocaleUpperCase('pt-BR') === scope.city);
async function loadCalendar(
  org: string,
  anchor: string,
  scope: { tribunalCode: string; state: string; city: string },
  db: Prisma.TransactionClient = prisma,
): Promise<CalendarInfo> {
  // Enough horizon for the longest preset and two-year material terms; capped by rule quantity validation.
  const from = addCalendarDays(anchor, -90),
    to = addCalendarDays(anchor, 5500);
  const [holidays, suspensions, coverage] = await Promise.all([
    db.courtHoliday.findMany({
      where: {
        organizationId: org,
        active: true,
        date: { gte: dateOnly(from), lte: dateOnly(to) },
      },
    }),
    db.courtSuspension.findMany({
      where: { organizationId: org, from: { lte: dateOnly(to) }, to: { gte: dateOnly(from) } },
    }),
    db.courtCalendarCoverage.findMany({ where: { organizationId: org, ...scope } }),
  ]);
  const [revocations, coverageStatus] = await Promise.all([
    suspensions.length
      ? db.auditEvent.findMany({
          where: {
            organizationId: org,
            entityType: 'CourtSuspension',
            action: 'DEADLINE_SUSPENSION_REVOKED',
            entityId: { in: suspensions.map((item) => item.id) },
          },
          select: { entityId: true },
        })
      : Promise.resolve([]),
    annotateCalendarCoverage(org, coverage, db),
  ]);
  const revokedIds = new Set(revocations.map((item) => item.entityId));
  return {
    holidays: holidays
      .filter((h) => scoped(h, scope))
      .map((h) => h.date.toISOString().slice(0, 10)),
    suspensions: suspensions
      .filter((s) => !revokedIds.has(s.id) && scoped(s, scope))
      .map((s) => ({
        from: s.from.toISOString().slice(0, 10),
        to: s.to.toISOString().slice(0, 10),
      }))
      .sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)),
    verifiedYears: coverageStatus
      .filter((item) => item.verified)
      .map((y) => y.year)
      .sort((a, b) => a - b),
  };
}
export async function prepare(auth: any, data: z.infer<typeof previewSchema>) {
  await checkProcess(auth.organizationId, data.processId);
  const { rule, record } = await resolveRule(auth.organizationId, data.ruleCode);
  if (data.natureConfirmation !== rule.nature) throw new DeadlineRuleError('NATURE_MISMATCH_RULE');
  const calendar = await loadCalendar(auth.organizationId, data.anchorDate, normalizeScope(data));
  const calcInput: PreviewInput = {
    anchorDate: data.anchorDate,
    anchorEvidence: data.anchorEvidence,
    court: data.tribunalCode,
    state: data.state,
    city: data.city,
    fileFormat: data.fileFormat,
    doubleBasis: data.doubleBasis,
    doubleJustification: data.doubleJustification,
    fixedDueAt: data.fixedDueAt,
    internalBusinessDays: data.internalBusinessDays,
  };
  const result = calculateDeadline(rule, calcInput, calendar);
  if (record && !record.approvedAt) result.warnings.push('CUSTOM_RULE_NOT_APPROVED');
  return {
    rule,
    record,
    calendar,
    calcInput,
    result,
    hash: hashCalculation(rule, calcInput, calendar, Boolean(record)),
  };
}
export async function calculateStored(tx: Prisma.TransactionClient, item: DeadlineCase) {
  await checkProcess(item.organizationId, item.processId, tx);
  if (item.ruleId) {
    const savedRule = await tx.deadlineRule.findFirst({
      where: {
        id: item.ruleId,
        organizationId: item.organizationId,
        approvedAt: { not: null },
        active: true,
      },
    });
    if (!savedRule) throw new Error('RULE_NOT_APPROVED');
  }
  const scope = { tribunalCode: item.tribunalCode, state: item.state, city: item.city };
  const anchor = item.anchorDate.toISOString().slice(0, 10);
  const input: PreviewInput = {
    anchorDate: anchor,
    anchorEvidence: item.anchorEvidence,
    court: item.tribunalCode,
    state: item.state,
    city: item.city,
    fileFormat: item.fileFormat as any,
    doubleBasis: item.doubleBasis as any,
    doubleJustification: item.doubleJustification ?? undefined,
    fixedDueAt: item.fixedDueAtRaw ?? undefined,
    internalBusinessDays: item.internalBusinessDays,
  };
  const calendar = await loadCalendar(item.organizationId, anchor, scope, tx);
  const rule = item.ruleSnapshot as unknown as LegalRule;
  const recheck = calculateDeadline(rule, input, calendar);
  return { recheck, hash: hashCalculation(rule, input, calendar, Boolean(item.ruleId)) };
}
export async function audit(
  tx: any,
  auth: any,
  action: string,
  type: string,
  id: string,
  newValue: unknown,
  processId?: string | null,
) {
  await tx.auditEvent.create({
    data: {
      organizationId: auth.organizationId,
      userId: auth.userId,
      processId: processId ?? undefined,
      action,
      entityType: type,
      entityId: id,
      newValue: newValue as any,
      source: 'WEB',
    },
  });
}
export function brToday() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const v = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${v.year}-${v.month}-${v.day}`;
}
