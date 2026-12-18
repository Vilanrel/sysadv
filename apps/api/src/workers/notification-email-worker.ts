import { withDeadlineCalendar } from '../modules/deadlines/calendar-coverage-validity.js';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { sendGenericEmail } from '../modules/notifications/email-provider.js';

type Claimed = { id: string; organizationId: string; recipientId: string; attempts: number };
export async function processNotificationEmailBatch(
  limit = 10,
): Promise<{ processed: number; sent: number; failed: number }> {
  if (!env.NOTIFICATION_EMAIL_ENABLED || !env.RESEND_API_KEY || !env.NOTIFICATION_FROM_EMAIL) {
    return { processed: 0, sent: 0, failed: 0 };
  }
  // Claims are serialized by PostgreSQL and released before the external API call.
  const claimed = await prisma.$transaction(async (tx) => {
    const ids = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "NotificationEmailDelivery"
      WHERE (
        ("status" IN ('PENDING','FAILED') AND "nextAttemptAt" <= NOW())
        OR ("status" = 'SENDING' AND "updatedAt" <= NOW() - INTERVAL '10 minutes')
      ) AND "attempts" < 5
      ORDER BY "createdAt" ASC FOR UPDATE SKIP LOCKED LIMIT ${limit}
    `;
    const rows: Claimed[] = [];
    for (const item of ids) {
      const row = await tx.notificationEmailDelivery.update({
        where: { id: item.id },
        data: { status: 'SENDING', attempts: { increment: 1 } },
      });
      rows.push({
        id: row.id,
        organizationId: row.organizationId,
        recipientId: row.recipientId,
        attempts: row.attempts,
      });
    }
    return rows;
  });
  let sent = 0,
    failed = 0;
  for (const item of claimed) {
    const recipient = await prisma.user.findFirst({
      where: { id: item.recipientId, organizationId: item.organizationId, status: 'ACTIVE' },
      select: { email: true, emailNotificationsOptIn: true },
    });
    if (!recipient?.emailNotificationsOptIn) {
      await prisma.notificationEmailDelivery.update({
        where: { id: item.id },
        data: { status: 'CANCELLED', lastError: 'CONSENT_REVOKED' },
      });
      continue;
    }
    const original = await prisma.notificationEmailDelivery.findFirst({
      where: { id: item.id, organizationId: item.organizationId, recipientId: item.recipientId },
      select: { notification: { select: { sourceType: true, sourceId: true } } },
    });
    try {
      const dispatch = async () => {
        const providerMessageId = await sendGenericEmail(recipient.email, item.id);
        return { status: 'SENT' as const, sentAt: new Date(), providerMessageId, lastError: null };
      };
      if (original?.notification.sourceType === 'DEADLINE_ALERT') {
        const delivered = await withDeadlineCalendar(item.organizationId, async (tx) => {
          const stillDue = await tx.deadlineAlert.findFirst({
            where: {
              id: original.notification.sourceId,
              organizationId: item.organizationId,
              acknowledgedAt: null,
              deadline: { status: 'APPROVED' },
            },
            select: { id: true },
          });
          if (!stillDue) {
            await tx.notificationEmailDelivery.update({
              where: { id: item.id },
              data: {
                status: 'CANCELLED',
                lastError: 'DEADLINE_ALREADY_ACKNOWLEDGED_OR_CANCELLED',
              },
            });
            return false;
          }
          await tx.notificationEmailDelivery.update({
            where: { id: item.id },
            data: await dispatch(),
          });
          return true;
        });
        if (delivered) sent++;
      } else {
        await prisma.notificationEmailDelivery.update({
          where: { id: item.id },
          data: await dispatch(),
        });
        sent++;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'UNKNOWN_PROVIDER_ERROR';
      const retryDelayMs = Math.min(3600000, 60000 * Math.pow(2, Math.max(0, item.attempts - 1)));
      await prisma.notificationEmailDelivery.updateMany({
        where: { id: item.id, status: 'SENDING' },
        data: {
          status: 'FAILED',
          nextAttemptAt: new Date(Date.now() + retryDelayMs),
          lastError: message.slice(0, 100),
        },
      });
      failed++;
    }
  }
  return { processed: claimed.length, sent, failed };
}
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  processNotificationEmailBatch()
    .then((result) => {
      console.log('Email job', result);
    })
    .catch((error) => {
      console.error('Email job failed', error instanceof Error ? error.name : 'UNKNOWN');
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
