import Fastify from 'fastify';
import { afterAll, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { prisma } from '../../db/prisma.js';
import { agendaRoutes } from '../agenda/agenda.routes.js';
import { deadlineRoutes } from './deadlines.routes.js';

// The route and real authorization middleware run normally. Supply only the authenticated principal.
vi.mock('../../security/authenticate.js', () => ({
  authenticate: async (req: any) => {
    req.auth = {
      organizationId: req.headers['x-org'],
      userId: req.headers['x-user'],
      permissionCodes: ['calendar.read', 'calendar.write', 'calendar.manage'],
    };
  },
}));
const disposable =
  process.env.SYSADV_TEST_CALENDAR_DB === '1' &&
  process.env.SYSADV_ALLOW_QA_DATA_WRITES === 'true' &&
  process.env.NODE_ENV === 'test' &&
  new URL(process.env.DATABASE_URL ?? 'postgres://localhost/unused').pathname === '/sysadv_qa';
const org = randomUUID(),
  other = randomUUID();
const app = Fastify();
let ownsFixtures = false;
afterAll(async () => {
  await app.close();
  if (ownsFixtures) await prisma.organization.deleteMany({ where: { id: { in: [org, other] } } });
  await prisma.$disconnect();
});
it.skipIf(!disposable)(
  'invalidates approved and recalculated cases atomically, renews alerts only after independent review',
  async () => {
    await prisma.organization.createMany({
      data: [
        { id: org, name: 'QA calendário' },
        { id: other, name: 'QA isolada' },
      ],
    });
    ownsFixtures = true;
    const [author, reviewer, third, outsider] = await Promise.all(
      [org, org, org, other].map((organizationId) =>
        prisma.user.create({
          data: {
            organizationId,
            name: 'QA',
            email: randomUUID() + '@example.invalid',
            passwordHash: 'unused',
          },
        }),
      ),
    );
    await app.register(deadlineRoutes);
    await app.register(agendaRoutes);
    const request = (
      method: 'POST' | 'GET',
      url: string,
      who = author,
      payload?: Record<string, unknown>,
    ) =>
      app.inject({
        method,
        url: '/deadlines' + url,
        headers: { 'x-org': who.organizationId, 'x-user': who.id },
        payload,
      });
    const post = async (
      url: string,
      payload: Record<string, unknown>,
      who = author,
      expected = 201,
    ) => {
      const r = await request('POST', url, who, payload);
      expect(r.statusCode, r.body).toBe(expected);
      return r.json();
    };
    const scope = { tribunalCode: 'TJSP', state: 'SP', city: 'CAMPINAS' };
    const source = {
      sourceUrl: 'https://example.invalid/qa',
      evidence: 'Evidência sintética de teste',
    };
    const verify = (city = scope.city, who = author) =>
      post(
        '/calendar-coverage',
        { ...scope, city, ...source, year: 2026, reviewAcknowledged: true },
        who,
      );
    await verify();
    const draft = await post('', {
      ...scope,
      ruleCode: 'CIVIL_EMBARGOS_DECLARACAO',
      anchorDate: '2026-03-10',
      anchorEvidence: 'Intimação sintética',
      fileFormat: 'ELECTRONIC',
      internalBusinessDays: 8,
      natureConfirmation: 'PROCESSUAL',
      natureAcknowledged: true,
    });
    const id = draft.id;
    const approval = { reviewNotes: 'Revisão jurídica sintética' };
    const approve = () => request('POST', '/' + id + '/approve', reviewer, approval);
    expect((await approve()).statusCode).toBe(200);
    const agenda = (
      method: 'POST' | 'DELETE',
      suffix: string,
      who = author,
      payload?: Record<string, unknown>,
    ) =>
      app.inject({
        method,
        url: '/agenda/holidays' + suffix,
        headers: { 'x-org': who.organizationId, 'x-user': who.id },
        payload,
      });
    const agendaHoliday = {
      ...scope,
      name: 'Feriado legado da Agenda',
      date: '2026-03-12',
      city: 'Campinas',
    };
    const foreign = await agenda('POST', '', outsider, agendaHoliday);
    expect(foreign.statusCode).toBe(201);
    const readCase = () =>
      prisma.deadlineCase.findUniqueOrThrow({ where: { id }, include: { alerts: true } });
    expect((await readCase()).status).toBe('APPROVED');
    const entry = await agenda('POST', '', author, agendaHoliday);
    expect(entry.statusCode, entry.body).toBe(201);
    expect(await readCase()).toMatchObject({ status: 'NEEDS_REVIEW', alerts: [] });
    expect((await request('GET', '/calendar-coverage')).json().items[0].needsRevalidation).toBe(
      true,
    );
    const holidayId = entry.json().id;
    expect((await agenda('DELETE', '/' + holidayId, outsider)).statusCode).toBe(404);
    await verify();
    await post('/' + id + '/recalculate', {}, author, 200);
    expect((await approve()).statusCode).toBe(200);
    // Pre-release Agenda rows stored the city as entered by the operator.
    await prisma.courtHoliday.update({ where: { id: holidayId }, data: { city: 'CamPinas' } });
    expect(
      (
        await request('POST', '/holidays', author, {
          ...agendaHoliday,
          city: 'CAMPINAS',
          scope: 'CITY',
          ...source,
        })
      ).statusCode,
    ).toBe(409);
    expect((await agenda('DELETE', '/' + holidayId)).statusCode).toBe(200);
    expect(await readCase()).toMatchObject({ status: 'NEEDS_REVIEW', alerts: [] });
    expect((await request('GET', '/calendar-coverage')).json().items[0].needsRevalidation).toBe(
      true,
    );
    expect(
      await prisma.auditEvent.count({
        where: { organizationId: org, entityId: holidayId, action: 'DEADLINE_CALENDAR_CHANGED' },
      }),
    ).toBe(2);
    await verify();
    await post('/' + id + '/recalculate', {}, author, 200);
    expect((await approve()).statusCode).toBe(200);
    const original = await prisma.deadlineCase.findUniqueOrThrow({
      where: { id },
      include: { alerts: true },
    });
    expect(original.internalDueOn < original.anchorDate).toBe(true);
    const day = original.internalDueOn.toISOString().slice(0, 10);
    const holiday = (date: string, city: string, name: string, who = author) =>
      post('/holidays', { ...scope, city, scope: 'CITY', date, name, ...source }, who);
    const status = async () =>
      (await prisma.deadlineCase.findUniqueOrThrow({ where: { id } })).status;
    await holiday(day, scope.city, 'Outro escritório', outsider);
    await holiday(day, 'SANTOS', 'Outra comarca');
    await holiday('2026-03-18', scope.city, 'Depois do fatal');
    expect(await status()).toBe('APPROVED');
    const notice = await prisma.notificationInbox.create({
      data: {
        organizationId: org,
        recipientId: reviewer.id,
        title: 'Original',
        sourceType: 'DEADLINE_ALERT',
        sourceId: original.alerts[0].id,
      },
    });
    const email = await prisma.notificationEmailDelivery.create({
      data: { organizationId: org, recipientId: reviewer.id, notificationId: notice.id },
    });
    const edit = await holiday(day, scope.city, 'Dia de preparo');
    expect(await status()).toBe('NEEDS_REVIEW');
    expect(
      (await prisma.notificationEmailDelivery.findUniqueOrThrow({ where: { id: email.id } }))
        .status,
    ).toBe('CANCELLED');
    expect(await prisma.deadlineAlert.count({ where: { deadlineId: id } })).toBe(0);
    const event = await prisma.auditEvent.findFirstOrThrow({
      where: {
        organizationId: org,
        entityId: id,
        action: 'DEADLINE_REVIEW_REQUIRED',
        newValue: { path: ['entityId'], equals: edit.id },
      },
    });
    expect(event.previousValue).toMatchObject({
      calculationHash: original.calculationHash,
      reviewerId: reviewer.id,
      reviewNotes: approval.reviewNotes,
      alerts: expect.any(Array),
    });
    expect(event.newValue).toMatchObject({ entityId: edit.id, from: day });
    expect((await request('GET', '?status=NEEDS_REVIEW', outsider)).json().items).toHaveLength(0);
    expect(
      (await request('GET', '?status=NEEDS_REVIEW')).json().items.map((r: any) => r.id),
    ).toContain(id);
    await post('/' + id + '/recalculate', {}, third, 409);
    await verify();
    expect(await status()).toBe('NEEDS_REVIEW');
    expect((await approve()).statusCode).not.toBe(200);
    await post('/' + id + '/recalculate', {}, third, 200);
    await post('/' + id + '/approve', approval, third, 403);
    await post('/' + id + '/approve', approval, author, 403);
    expect(await prisma.deadlineAlert.count({ where: { deadlineId: id } })).toBe(0);
    // Both serialization orders must leave the old approval unusable.
    const [review] = await Promise.all([
      approve(),
      post(
        '/holidays/' + edit.id + '/deactivate',
        { reason: 'Retificação sintética' },
        author,
        200,
      ),
    ]);
    expect([200, 404, 409]).toContain(review.statusCode);
    expect(await status()).toBe('NEEDS_REVIEW');
    await verify();
    const [recalc, susp] = await Promise.all([
      request('POST', '/' + id + '/recalculate', author, {}),
      post('/suspensions', {
        ...scope,
        ...source,
        from: day,
        to: day,
        reason: 'Suspensão sintética',
      }),
    ]);
    expect([200, 409]).toContain(recalc.statusCode);
    expect(await status()).toBe('NEEDS_REVIEW');
    await verify();
    await post('/' + id + '/recalculate', {}, author, 200);
    expect((await approve()).statusCode).toBe(200);
    const renewed = await prisma.deadlineAlert.findMany({ where: { deadlineId: id } });
    expect(renewed).toHaveLength(original.alerts.length);
    expect(renewed.every((a) => !original.alerts.some((old) => old.id === a.id))).toBe(true);
    // Two edits with the same identity must create exactly one active row.
    const duplicate = {
      ...scope,
      scope: 'CITY',
      date: '2026-07-08',
      name: 'Municipal concorrente',
      ...source,
    };
    const concurrent = await Promise.all([
      request('POST', '/holidays', author, duplicate),
      request('POST', '/holidays', author, duplicate),
    ]);
    expect.soft(concurrent.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect
      .soft(
        await prisma.courtHoliday.count({
          where: { organizationId: org, name: duplicate.name, active: true },
        }),
      )
      .toBe(1);

    // While the provider holds the approval lock beyond the old five-second timeout,
    // a revocation must wait and commit, and another queued notice must be suppressed.
    const { env } = await import('../../config/env.js');
    const { processNotificationEmailBatch } = await import(
      '../../workers/notification-email-worker.js'
    );
    const config = {
      NOTIFICATION_EMAIL_ENABLED: env.NOTIFICATION_EMAIL_ENABLED,
      RESEND_API_KEY: env.RESEND_API_KEY,
      NOTIFICATION_FROM_EMAIL: env.NOTIFICATION_FROM_EMAIL,
    };
    Object.assign(env, {
      NOTIFICATION_EMAIL_ENABLED: true,
      RESEND_API_KEY: 'synthetic',
      NOTIFICATION_FROM_EMAIL: 'qa@example.invalid',
    });
    let started!: () => void;
    const sending = new Promise<void>((resolve) => {
      started = resolve;
    });
    const provider = vi.fn(async () => {
      started();
      await new Promise((resolve) => setTimeout(resolve, 6200));
      return Response.json({ id: 'synthetic' });
    });
    vi.stubGlobal('fetch', provider);
    try {
      await prisma.user.update({
        where: { id: reviewer.id },
        data: { emailNotificationsOptIn: true },
      });
      for (const alert of renewed.slice(0, 2)) {
        const n = await prisma.notificationInbox.create({
          data: {
            organizationId: org,
            recipientId: reviewer.id,
            sourceType: 'DEADLINE_ALERT',
            sourceId: alert.id,
            title: 'QA provedor lento',
          },
        });
        await prisma.notificationEmailDelivery.create({
          data: {
            organizationId: org,
            notificationId: n.id,
            recipientId: reviewer.id,
            createdAt: new Date(0),
            nextAttemptAt: new Date(0),
          },
        });
      }
      const work = processNotificationEmailBatch(1);
      await Promise.race([
        sending,
        work.then((result) => {
          throw new Error('Expected provider invocation: ' + JSON.stringify(result));
        }),
      ]);
      const [sent, response] = await Promise.all([
        work,
        request('POST', '/suspensions/' + susp.id + '/revoke', author, {
          reason: 'Revogação sintética',
        }),
      ]);
      expect(sent.sent).toBe(1);
      expect(response.statusCode, response.body).toBe(200);
      await processNotificationEmailBatch();
      expect(provider).toHaveBeenCalledTimes(1);
    } finally {
      Object.assign(env, config);
      vi.unstubAllGlobals();
    }
    // Already revoked during the slow provider scenario.
    await post(
      '/suspensions/' + susp.id + '/revoke',
      { reason: 'Revogação sintética' },
      author,
      409,
    );
    expect(await status()).toBe('NEEDS_REVIEW');
  },
  30000,
);
