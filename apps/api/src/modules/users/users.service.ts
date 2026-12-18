import { lockAccount } from '../auth/account-lock.js';
import { prisma } from '../../db/prisma.js';
import { hashPassword } from '../auth/password.js';
import { requestPasswordReset } from '../auth/password-reset.js';
import { canChangeAdminState, mustRevokeSessions } from './user-policy.js';

type Status = 'ACTIVE' | 'INACTIVE' | 'LOCKED';
function conflict(code: string) {
  const e = new Error(code) as Error & { code?: string };
  e.code = code;
  return e;
}
export class UsersService {
  list(organizationId: string) {
    return prisma.user.findMany({
      where: { organizationId },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        mfaEnabled: true,
        mfaRequired: true,
        lastLoginAt: true,
        failedLoginAttempts: true,
        lockedUntil: true,
        roles: { include: { role: true } },
        sessions: {
          where: { authVersion: 1, revokedAt: null, expiresAt: { gt: new Date() } },
          select: { id: true },
        },
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { name: 'asc' },
    });
  }
  async get(organizationId: string, id: string) {
    const user = await prisma.user.findFirst({
      where: { id, organizationId },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        mfaEnabled: true,
        mfaRequired: true,
        passwordChangeRequired: true,
        lastLoginAt: true,
        failedLoginAttempts: true,
        lockedUntil: true,
        createdAt: true,
        updatedAt: true,
        roles: { include: { role: true } },
        sessions: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: {
            id: true,
            createdAt: true,
            lastUsedAt: true,
            expiresAt: true,
            revokedAt: true,
            authVersion: true,
            ipAddress: true,
            userAgent: true,
          },
        },
        securityEvents: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    });
    if (!user) throw new Error('NOT_FOUND');
    return user;
  }
  async create(
    organizationId: string,
    input: { name: string; email: string; password: string; roleCodes: string[] },
  ) {
    const roles = await prisma.role.findMany({
      where: { organizationId, code: { in: input.roleCodes } },
    });
    if (roles.length !== input.roleCodes.length) throw new Error('INVALID_ROLE');
    try {
      return await prisma.user.create({
        data: {
          organizationId,
          name: input.name,
          email: input.email.toLowerCase(),
          passwordHash: await hashPassword(input.password),
          status: 'INVITED',
          passwordChangeRequired: true,
          mfaRequired: input.roleCodes.includes('ADMIN'),
          roles: { create: roles.map((role) => ({ roleId: role.id })) },
        },
        select: { id: true, name: true, email: true, status: true },
      });
    } catch (e: any) {
      if (e?.code === 'P2002') throw conflict('USER_LOGIN_EXISTS');
      throw e;
    }
  }
  private async isAdmin(userId: string) {
    return Boolean(await prisma.userRole.findFirst({ where: { userId, role: { code: 'ADMIN' } } }));
  }
  private async activeAdminCount(organizationId: string) {
    return prisma.user.count({
      where: { organizationId, status: 'ACTIVE', roles: { some: { role: { code: 'ADMIN' } } } },
    });
  }
  async update(
    organizationId: string,
    id: string,
    actorId: string,
    input: { name?: string; email?: string; roleCodes?: string[]; mfaRequired?: boolean },
  ) {
    try {
      return await prisma.$transaction(async (tx) => {
        await lockAccount(tx, id);
        const target = await tx.user.findFirst({
          where: { id, organizationId },
          include: { roles: { include: { role: true } } },
        });
        if (!target) throw new Error('NOT_FOUND');
        if (input.roleCodes) {
          if (
            target.roles.some((r) => r.role.code === 'ADMIN') &&
            !input.roleCodes.includes('ADMIN')
          ) {
            const admins = await tx.user.count({
              where: {
                organizationId,
                status: 'ACTIVE',
                roles: { some: { role: { code: 'ADMIN' } } },
              },
            });
            if (admins <= 1) throw conflict('LAST_ACTIVE_ADMIN');
          }
          const roles = await tx.role.findMany({
            where: { organizationId, code: { in: input.roleCodes } },
          });
          if (roles.length !== input.roleCodes.length) throw new Error('INVALID_ROLE');
          await tx.userRole.deleteMany({ where: { userId: id } });
          await tx.userRole.createMany({
            data: roles.map((role) => ({ userId: id, roleId: role.id })),
          });
        }
        const updated = await tx.user.update({
          where: { id },
          data: {
            name: input.name,
            email: input.email?.toLowerCase(),
            mfaRequired: input.mfaRequired,
          },
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
            mfaEnabled: true,
            mfaRequired: true,
          },
        });
        if (input.mfaRequired)
          await tx.session.updateMany({
            where: { userId: id, mfaVerifiedAt: null, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        await tx.userSecurityEvent.create({
          data: {
            organizationId,
            userId: id,
            actorId,
            type: 'USER_UPDATED',
            metadata: { fields: Object.keys(input) },
          },
        });
        return updated;
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002')
        throw conflict('USER_LOGIN_EXISTS');
      throw error;
    }
  }
  async updateStatus(
    organizationId: string,
    id: string,
    status: Status,
    actorId: string,
    reason: string,
  ) {
    const target = await prisma.user.findFirst({ where: { id, organizationId } });
    if (!target) throw new Error('NOT_FOUND');
    const targetIsAdmin = await this.isAdmin(id);
    const policy = canChangeAdminState({
      targetIsAdmin,
      targetIsActive: target.status === 'ACTIVE',
      activeAdminCount: await this.activeAdminCount(organizationId),
      nextStatus: status,
    });
    if (!policy.allowed) throw conflict(policy.code!);
    const now = new Date();
    const ops: any[] = [
      prisma.user.update({
        where: { id },
        data: {
          status,
          mfaChallengeHash: null,
          mfaChallengeExpiresAt: null,
          mfaPendingSecret: null,
          ...(status === 'ACTIVE' && { mfaChallengeAttempts: 0 }),
          lockedUntil:
            status === 'LOCKED'
              ? new Date(now.getTime() + 3650 * 86400000)
              : status === 'ACTIVE'
                ? null
                : target.lockedUntil,
          failedLoginAttempts: status === 'ACTIVE' ? 0 : target.failedLoginAttempts,
        },
      }),
    ];
    if (mustRevokeSessions(status))
      ops.push(
        prisma.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: now },
        }),
      );
    await prisma.$transaction(ops);
    await this.securityEvent(
      organizationId,
      id,
      actorId,
      status === 'LOCKED'
        ? 'USER_LOCKED'
        : status === 'INACTIVE'
          ? 'USER_INACTIVATED'
          : 'USER_ACTIVATED',
      reason,
      { previousStatus: target.status },
    );
    return prisma.user.findUniqueOrThrow({ where: { id }, select: { id: true, status: true } });
  }
  async resetPassword(organizationId: string, id: string, actorId: string) {
    const user = await prisma.user.findFirst({ where: { id, organizationId } });
    if (!user) throw new Error('NOT_FOUND');
    const result = await requestPasswordReset(user.email, id);
    await this.securityEvent(organizationId, id, actorId, 'PASSWORD_RESET_REQUESTED');
    return result;
  }
  async sessions(organizationId: string, id: string) {
    const user = await prisma.user.findFirst({ where: { id, organizationId } });
    if (!user) throw new Error('NOT_FOUND');
    return prisma.session.findMany({
      where: { userId: id },
      select: {
        id: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
        revokedAt: true,
        authVersion: true,
        ipAddress: true,
        userAgent: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
  async revokeSessions(organizationId: string, id: string, actorId: string, sessionId?: string) {
    return prisma.$transaction(async (tx) => {
      await lockAccount(tx, id);
      const user = await tx.user.findFirst({ where: { id, organizationId }, select: { id: true } });
      if (!user) throw new Error('NOT_FOUND');
      if (!sessionId)
        await tx.user.update({
          where: { id },
          data: { mfaChallengeHash: null, mfaChallengeExpiresAt: null, mfaPendingSecret: null },
        });
      const result = await tx.session.updateMany({
        where: { userId: id, revokedAt: null, id: sessionId },
        data: { revokedAt: new Date() },
      });
      await tx.userSecurityEvent.create({
        data: {
          organizationId,
          userId: id,
          actorId,
          type: 'SESSIONS_REVOKED',
          metadata: { sessionId: sessionId ?? 'ALL', count: result.count },
        },
      });
      return { revoked: result.count };
    });
  }
  private securityEvent(
    organizationId: string,
    userId: string,
    actorId: string,
    type: string,
    reason?: string,
    metadata?: Record<string, unknown>,
  ) {
    return prisma.userSecurityEvent.create({
      data: { organizationId, userId, actorId, type, reason, metadata: metadata as any },
    });
  }
}
