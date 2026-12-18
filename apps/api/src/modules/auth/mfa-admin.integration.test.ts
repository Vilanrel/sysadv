import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';

describe.runIf(process.env.SYSADV_TEST_MFA_DB === '1')(
  'Mudanças administrativas de segurança',
  () => {
    it('invalida desafios pendentes, mantém o bloqueio e revoga sessões antigas ao exigir MFA', async () => {
      const { prisma } = await import('../../db/prisma.js');
      const { hashPassword } = await import('./password.js');
      const { UsersService } = await import('../users/users.service.js');
      const { AuthService } = await import('./auth.service.js');
      const service = new UsersService();
      const auth = new AuthService();
      const org = await prisma.organization.create({ data: { name: 'QA ' + randomUUID() } });
      try {
        const email = randomUUID() + '@example.test';
        const password = randomUUID();
        const user = await prisma.user.create({
          data: {
            email,
            passwordHash: await hashPassword(password),
            name: 'QA',
            organizationId: org.id,
          },
        });
        const sibling = await prisma.user.create({
          data: {
            email: randomUUID() + '@example.test',
            passwordHash: user.passwordHash,
            name: 'QA sibling',
            organizationId: org.id,
          },
        });
        const promote = await prisma.role.create({
          data: { organizationId: org.id, code: 'ADMIN', name: 'Admin' },
        });
        await expect(
          service.update(org.id, user.id, user.id, {
            roleCodes: ['ADMIN'],
            email: sibling.email,
            mfaRequired: true,
          }),
        ).rejects.toThrow('USER_LOGIN_EXISTS');
        expect(
          await prisma.userRole.count({ where: { userId: user.id, roleId: promote.id } }),
        ).toBe(0);
        expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).mfaRequired).toBe(
          false,
        );
        const login = () => auth.login({ email, password }, { signAccessToken: () => 'test' });
        const where = { id: user.id };
        const args = [org.id, user.id, user.id] as const;
        const plain = await login();
        expect(plain.ok && 'sessionId' in plain).toBe(true);
        await service.update(...args, { mfaRequired: true });
        const { hashRefreshToken } = await import('./token.js');
        const legacy = randomUUID();
        await prisma.session.create({
          data: {
            userId: user.id,
            refreshTokenHash: hashRefreshToken(legacy),
            expiresAt: new Date(Date.now() + 60000),
          },
        });
        await service.update(...args, { mfaRequired: false });
        await expect(auth.refresh(legacy, { signAccessToken: () => 'test' })).rejects.toThrow(
          'INVALID_SESSION',
        );
        expect(
          await prisma.session.count({
            where: { userId: user.id, revokedAt: null, authVersion: 1 },
          }),
        ).toBe(0);
        await service.update(...args, { mfaRequired: true });
        await login();
        expect((await prisma.user.findUniqueOrThrow({ where })).mfaChallengeHash).toBeTruthy();
        await service.resetPassword(...args);
        expect((await prisma.user.findUniqueOrThrow({ where })).mfaChallengeHash).toBeNull();
        await login();
        await service.updateStatus(org.id, user.id, 'LOCKED', user.id, 'QA');
        const locked = await prisma.user.findUniqueOrThrow({ where });
        expect(locked.mfaChallengeHash).toBeNull();
        expect((await login()).ok).toBe(false);
        const afterAttempt = await prisma.user.findUniqueOrThrow({ where });
        expect(afterAttempt.lockedUntil).toEqual(locked.lockedUntil);
        await prisma.user.update({ where, data: { mfaChallengeAttempts: 7 } });
        await service.updateStatus(org.id, user.id, 'ACTIVE', user.id, 'QA');
        expect((await prisma.user.findUniqueOrThrow({ where })).mfaChallengeAttempts).toBe(0);
        const other = await prisma.organization.create({ data: { name: 'QA ' + randomUUID() } });
        try {
          const duplicate = randomUUID() + '@example.test';
          await prisma.user.create({
            data: {
              name: 'Old',
              organizationId: org.id,
              email: duplicate,
              passwordHash: user.passwordHash,
              status: 'INACTIVE',
            },
          });
          const active = await prisma.user.create({
            data: {
              name: 'Active',
              organizationId: other.id,
              email: duplicate,
              passwordHash: user.passwordHash,
            },
          });
          const valid = await auth.login(
            { email: duplicate, password },
            { signAccessToken: () => 'test' },
          );
          expect(valid.ok && 'user' in valid && valid.user.id).toBe(active.id);
        } finally {
          await prisma.organization.delete({ where: { id: other.id } });
        }
      } finally {
        await prisma.organization.delete({ where: { id: org.id } });
        await prisma.$disconnect();
      }
    }, 30000);
  },
);
