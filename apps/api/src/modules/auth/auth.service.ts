import type { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { lockAccount } from './account-lock.js';
import { prisma } from '../../db/prisma.js';
import { env } from '../../config/env.js';
import { hashRefreshToken, createRefreshToken } from './token.js';
import { verifyPassword } from './password.js';
import { decryptSecret, encryptSecret } from '../data-sources/secret-crypto.js';
import { matchTotp, newTotpSecret, sessionAllowed } from './mfa.js';

type Tx = Prisma.TransactionClient;
type Ctx = {
  ipAddress?: string;
  userAgent?: string;
  signAccessToken: (payload: object, opts: object) => Promise<string> | string;
};
const denied = { ok: false as const };
const clearChallenge = {
  mfaChallengeHash: null,
  mfaChallengeExpiresAt: null,
  mfaPendingSecret: null,
};
const roles = {
  roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
} as const;

async function lockUser(tx: Tx, id: string) {
  await lockAccount(tx, id);
  return tx.user.findUnique({ where: { id }, include: roles });
}
type Account = NonNullable<Awaited<ReturnType<typeof lockUser>>>;

function signAccess(ctx: Ctx, user: Account, session: { id: string; refreshTokenHash: string }) {
  return ctx.signAccessToken(
    {
      purpose: 'access',
      sid: session.id,
      generation: hashRefreshToken(session.refreshTokenHash),
      sub: user.id,
      organizationId: user.organizationId,
    },
    { expiresIn: `${env.ACCESS_TOKEN_TTL_MINUTES}m` },
  );
}

async function grant(tx: Tx, user: Account, ctx: Ctx, mfaVerifiedAt: Date | null) {
  const refreshToken = createRefreshToken();
  const session = await tx.session.create({
    data: {
      userId: user.id,
      authVersion: 1,
      refreshTokenHash: hashRefreshToken(refreshToken),
      mfaVerifiedAt,
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000),
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
  });
  const accessToken = await signAccess(ctx, user, session);
  return {
    ok: true as const,
    accessToken,
    refreshToken,
    sessionId: session.id,
    user: {
      id: user.id,
      organizationId: user.organizationId,
      name: user.name,
      email: user.email,
      roleCodes: user.roles.map((r) => r.role.code),
      permissionCodes: [
        ...new Set(user.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.code))),
      ],
    },
  };
}

function recordMfaEvent(
  tx: Tx,
  user: Account,
  action: 'MFA_ENABLED' | 'MFA_AUTHENTICATOR_REPLACED' | 'MFA_RECOVERY_CODE_USED',
) {
  return tx.auditEvent.create({
    data: {
      organizationId: user.organizationId,
      userId: user.id,
      source: 'WEB',
      action,
      entityType: 'User',
      entityId: user.id,
    },
  });
}

async function recordMfaFailure(tx: Tx, user: Account) {
  const attempts = user.mfaChallengeAttempts + 1;
  await tx.user.update({
    where: { id: user.id },
    data: {
      mfaChallengeAttempts: attempts,
      ...(attempts >= env.LOGIN_MAX_ATTEMPTS && {
        ...clearChallenge,
        status: 'LOCKED',
        lockedUntil: new Date(Date.now() + env.LOGIN_LOCK_MINUTES * 60000),
      }),
    },
  });
}

async function authorizeReplacement(
  tx: Tx,
  user: Account,
  verifiedAt: Date | null,
  currentCode?: string,
) {
  if (verifiedAt && verifiedAt.getTime() >= Date.now() - 300000 && !currentCode) return true;
  if (!currentCode || !user.mfaSecretEncrypted) return false;
  const step = matchTotp(decryptSecret(user.mfaSecretEncrypted), currentCode, user.mfaLastStep);
  const recoveryHash = hashRefreshToken(currentCode.trim().toUpperCase());
  if (step === null && !user.mfaRecoveryHashes.includes(recoveryHash)) {
    await recordMfaFailure(tx, user);
    return false;
  }
  await tx.user.update({
    where: { id: user.id },
    data: {
      mfaChallengeAttempts: 0,
      ...(step === null
        ? { mfaRecoveryHashes: user.mfaRecoveryHashes.filter((hash) => hash !== recoveryHash) }
        : { mfaLastStep: step }),
    },
  });
  if (step === null) await recordMfaEvent(tx, user, 'MFA_RECOVERY_CODE_USED');
  return true;
}

export class AuthService {
  async login(
    input: { email: string; password: string },
    ctx: Ctx,
    enrollment?: { userId: string; sessionId: string; currentCode?: string },
  ) {
    const candidate = await prisma.user.findFirst({
      where: {
        email: input.email.toLowerCase().trim(),
        id: enrollment?.userId,
        status: { not: 'INACTIVE' },
      },
      select: { id: true, passwordHash: true },
    });
    if (!candidate) return denied;
    const correct = await verifyPassword(candidate.passwordHash, input.password);
    return prisma.$transaction(async (tx) => {
      const user = await lockUser(tx, candidate.id);
      const now = new Date();
      if (
        !user ||
        user.passwordHash !== candidate.passwordHash ||
        user.status === 'INACTIVE' ||
        (user.lockedUntil && user.lockedUntil > now) ||
        (user.status === 'LOCKED' && !user.lockedUntil)
      )
        return denied;
      if (!correct) {
        const attempts = user.failedLoginAttempts + 1;
        const lock = attempts >= env.LOGIN_MAX_ATTEMPTS;
        await tx.user.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: attempts,
            ...(lock && {
              status: 'LOCKED',
              lockedUntil: new Date(Date.now() + env.LOGIN_LOCK_MINUTES * 60000),
              ...clearChallenge,
            }),
          },
        });
        return denied;
      }
      if (enrollment) {
        const source = await tx.session.findFirst({
          where: { id: enrollment.sessionId, userId: user.id },
        });
        if (!source || !sessionAllowed(source, user)) return denied;
        if (
          user.mfaEnabled &&
          !(await authorizeReplacement(tx, user, source.mfaVerifiedAt, enrollment.currentCode))
        ) {
          return { ok: false as const, mfaProofRequired: true as const };
        }
      }
      const unlock = user.status === 'LOCKED';
      await tx.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          status: 'ACTIVE',
          ...(unlock && { mfaChallengeAttempts: 0 }),
        },
      });
      if (!(enrollment || user.mfaRequired || user.mfaEnabled)) {
        await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
        return grant(tx, user, ctx, null);
      }
      const stage = user.mfaEnabled && !enrollment ? ('verify' as const) : ('enroll' as const);
      const nonce = createRefreshToken();
      const setupKey = stage === 'enroll' ? newTotpSecret() : undefined;
      await tx.user.update({
        where: { id: user.id },
        data: {
          mfaChallengeHash: hashRefreshToken(nonce),
          mfaChallengeExpiresAt: new Date(Date.now() + 300000),
          mfaPendingSecret: setupKey ? encryptSecret(setupKey) : null,
        },
      });
      const challengeToken = await ctx.signAccessToken(
        {
          purpose: 'mfa',
          sub: user.id,
          nonce,
          stage,
          enrollmentSessionId: enrollment?.sessionId,
          replacing: Boolean(enrollment && user.mfaEnabled),
        },
        { expiresIn: '5m' },
      );
      return { ok: true as const, challenge: { stage, challengeToken, setupKey } };
    });
  }

  async complete(
    proof: {
      sub: string;
      nonce: string;
      stage: 'enroll' | 'verify';
      enrollmentSessionId?: string;
      replacing?: boolean;
    },
    code: string,
    ctx: Ctx,
  ) {
    return prisma.$transaction(async (tx) => {
      const user = await lockUser(tx, proof.sub);
      const now = new Date();
      const enroll = proof.stage === 'enroll';
      if (
        !user ||
        user.status !== 'ACTIVE' ||
        (user.lockedUntil && user.lockedUntil > now) ||
        user.mfaChallengeHash !== hashRefreshToken(proof.nonce) ||
        !user.mfaChallengeExpiresAt ||
        user.mfaChallengeExpiresAt <= now ||
        user.mfaEnabled !== (!enroll || Boolean(proof.replacing)) ||
        (proof.replacing && (!enroll || !proof.enrollmentSessionId))
      )
        return denied;
      if (proof.enrollmentSessionId) {
        const source = await tx.session.findFirst({
          where: { id: proof.enrollmentSessionId, userId: user.id },
        });
        if (!source || !sessionAllowed(source, user)) return denied;
      }
      const encrypted = enroll ? user.mfaPendingSecret : user.mfaSecretEncrypted;
      if (!encrypted) return denied;
      const step = matchTotp(decryptSecret(encrypted), code, enroll ? null : user.mfaLastStep);
      const recoveryHash = hashRefreshToken(code.trim().toUpperCase());
      const recovery = !enroll && user.mfaRecoveryHashes.includes(recoveryHash);
      if (step === null && !recovery) {
        await recordMfaFailure(tx, user);
        return denied;
      }
      const recoveryCodes = enroll
        ? Array.from({ length: 8 }, () => randomBytes(10).toString('hex').toUpperCase())
        : undefined;
      await tx.user.update({
        where: { id: user.id },
        data: {
          ...clearChallenge,
          mfaChallengeAttempts: 0,
          lastLoginAt: now,
          ...(step !== null && { mfaLastStep: step }),
          ...(enroll && {
            mfaEnabled: true,
            mfaSecretEncrypted: encrypted,
            mfaRecoveryHashes: recoveryCodes!.map(hashRefreshToken),
          }),
          ...(recovery && {
            mfaRecoveryHashes: user.mfaRecoveryHashes.filter((hash) => hash !== recoveryHash),
          }),
        },
      });
      if (enroll) {
        await tx.session.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: now },
        });
        await recordMfaEvent(
          tx,
          user,
          proof.replacing ? 'MFA_AUTHENTICATOR_REPLACED' : 'MFA_ENABLED',
        );
      }
      if (recovery) await recordMfaEvent(tx, user, 'MFA_RECOVERY_CODE_USED');
      return { ...(await grant(tx, user, ctx, now)), recoveryCodes, usedRecoveryCode: recovery };
    });
  }

  async refresh(refreshToken: string, ctx: Ctx) {
    const hash = hashRefreshToken(refreshToken);
    const candidate = await prisma.session.findUnique({
      where: { refreshTokenHash: hash },
      select: { userId: true },
    });
    if (!candidate) throw new Error('INVALID_SESSION');
    return prisma.$transaction(async (tx) => {
      const user = await lockUser(tx, candidate.userId);
      const session = await tx.session.findUnique({ where: { refreshTokenHash: hash } });
      if (!user || !session || !sessionAllowed(session, user)) throw new Error('INVALID_SESSION');
      const newToken = createRefreshToken();
      const refreshTokenHash = hashRefreshToken(newToken);
      const rotated = await tx.session.updateMany({
        where: { id: session.id, refreshTokenHash: hash, revokedAt: null },
        data: {
          refreshTokenHash,
          lastUsedAt: new Date(),
          expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000),
        },
      });
      if (rotated.count !== 1) throw new Error('INVALID_SESSION');
      const accessToken = await signAccess(ctx, user, { id: session.id, refreshTokenHash });
      return { accessToken, refreshToken: newToken, sessionId: session.id };
    });
  }

  async logout(refreshToken?: string, access?: { sid: string; sub: string }) {
    const selectors: Prisma.SessionWhereInput[] = [];
    if (refreshToken) selectors.push({ refreshTokenHash: hashRefreshToken(refreshToken) });
    if (access) selectors.push({ id: access.sid, userId: access.sub });
    if (!selectors.length) return;
    await prisma.$transaction(async (tx) => {
      const sessions = await tx.session.findMany({
        where: { OR: selectors },
        select: { id: true, userId: true },
      });
      const owners = [...new Set(sessions.map((session) => session.userId))].sort();
      for (const owner of owners) await lockAccount(tx, owner);
      await tx.session.updateMany({
        where: { id: { in: sessions.map((session) => session.id) }, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }
}
