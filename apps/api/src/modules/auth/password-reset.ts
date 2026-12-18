import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '../../db/prisma.js';
import { hashPassword } from './password.js';
import { env } from '../../config/env.js';
import { sendPasswordResetEmail } from '../notifications/email-provider.js';
const hash = (v: string) => createHash('sha256').update(v).digest('hex');
export async function requestPasswordReset(email: string, administrativeUserId?: string) {
  const user = await prisma.user.findFirst({
    where: {
      email: email.toLowerCase().trim(),
      id: administrativeUserId,
      status: { not: 'INACTIVE' },
    },
    select: { id: true, email: true },
  });
  if (!user) return { accepted: true };
  const token = randomBytes(32).toString('base64url');
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordResetTokenHash: hash(token),
        passwordResetExpiresAt: new Date(Date.now() + 15 * 60000),
        ...(administrativeUserId && {
          mfaChallengeHash: null,
          mfaChallengeExpiresAt: null,
          mfaPendingSecret: null,
        }),
      },
    });
    if (administrativeUserId)
      await tx.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
  });
  // Entrega por e-mail (I2): falha de envio nunca vaza para o chamador,
  // a resposta continua genérica para não revelar se a conta existe.
  try {
    const resetUrl = `${env.WEB_ORIGIN}/reset-password?token=${encodeURIComponent(token)}`;
    await sendPasswordResetEmail(user.email, resetUrl);
  } catch {
    // Provedor desligado/sem chave ou erro transitório: token segue válido
    // para o fluxo administrativo; nada é exposto na resposta.
  }
  return {
    accepted: true,
    developmentToken: process.env.NODE_ENV === 'development' ? token : undefined,
  };
}
export async function confirmPasswordReset(token: string, newPassword: string) {
  const passwordResetTokenHash = hash(token);
  const user = await prisma.user.findFirst({
    where: {
      passwordResetTokenHash,
      status: { in: ['ACTIVE', 'INVITED'] },
      passwordResetExpiresAt: { gt: new Date() },
    },
    select: { id: true },
  });
  if (!user) throw new Error('INVALID_RESET_TOKEN');
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: {
        id: user.id,
        status: { in: ['ACTIVE', 'INVITED'] },
        passwordResetTokenHash,
        passwordResetExpiresAt: { gt: new Date() },
      },
      data: {
        passwordHash,
        passwordResetTokenHash: null,
        passwordResetExpiresAt: null,
        mfaChallengeHash: null,
        mfaChallengeExpiresAt: null,
        mfaPendingSecret: null,
        failedLoginAttempts: 0,
      },
    });
    if (!updated.count) throw new Error('INVALID_RESET_TOKEN');
    await tx.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}
