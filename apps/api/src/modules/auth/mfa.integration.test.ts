import { randomUUID, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';

function currentCode(secret: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = Array.from(secret, (char) =>
    alphabet.indexOf(char).toString(2).padStart(5, '0'),
  ).join('');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((value) => parseInt(value, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const mac = createHmac('sha1', key).update(counter).digest();
  return ((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1000000).toString().padStart(6, '0');
}

describe.runIf(process.env.SYSADV_TEST_MFA_DB === '1')('Fluxo MFA HTTP e PostgreSQL', () => {
  it('protege configuração, login, recuperação, rotação e revogação em concorrência', async () => {
    const { prisma } = await import('../../db/prisma.js');
    const { registerSecurity } = await import('../../plugins/security.js');
    const { authRoutes } = await import('./auth.routes.js');
    const { hashPassword } = await import('./password.js');
    const app = Fastify();
    await registerSecurity(app);
    await app.register(authRoutes, { prefix: '/api' });
    const org = await prisma.organization.create({ data: { name: 'QA MFA ' + randomUUID() } });
    try {
      const password = randomUUID();
      const email = randomUUID() + '@example.test';
      const user = await prisma.user.create({
        data: {
          organizationId: org.id,
          name: 'MFA QA',
          email,
          passwordHash: await hashPassword(password),
        },
      });
      const where = { id: user.id };
      let ip = 1;
      const post = (
        path: string,
        payload?: Record<string, string>,
        cookie?: string,
        token?: string,
      ) =>
        app.inject({
          method: 'POST',
          url: '/api/auth/' + path,
          payload,
          remoteAddress: '127.0.0.' + ip++,
          headers: {
            ...(cookie && { cookie }),
            ...(token && { authorization: 'Bearer ' + token }),
          },
        });
      const me = (token: string) =>
        app.inject({
          method: 'GET',
          url: '/api/auth/me',
          headers: { authorization: 'Bearer ' + token },
        });
      const login = () => post('login', { email, password });
      const verify = (challengeToken: string, code: string) =>
        post('mfa/verify', { challengeToken, code });
      const cookie = (response: { cookies: { name: string; value: string }[] }) =>
        response.cookies[0].name + '=' + response.cookies[0].value;
      const first = await login();
      expect(first.statusCode).toBe(200);
      expect(
        (await post('mfa/enroll', { password: 'wrong' }, undefined, first.json().accessToken))
          .statusCode,
      ).toBe(403);
      const optional = await post('mfa/enroll', { password }, undefined, first.json().accessToken);
      expect(optional.json().stage).toBe('enroll');
      await prisma.user.update({ where, data: { mfaRequired: true } });
      expect((await me(first.json().accessToken)).statusCode).toBe(401);
      expect((await post('refresh', undefined, cookie(first))).statusCode).toBe(401);
      const challenge = await login();
      expect(challenge.json().stage).toBe('enroll');
      expect(challenge.cookies).toHaveLength(0);
      expect(challenge.json().accessToken).toBeUndefined();
      expect((await me(challenge.json().challengeToken)).statusCode).toBe(401);
      const { setupKey, challengeToken } = challenge.json();
      const code = currentCode(setupKey);
      expect((await verify(challengeToken, 'invalid')).statusCode).toBe(401);
      const parallel = await Promise.all([
        verify(challengeToken, code),
        verify(challengeToken, code),
      ]);
      expect(parallel.map((r) => r.statusCode).sort()).toEqual([200, 401]);
      const enrolled = parallel.find((r) => r.statusCode === 200)!;
      const codes: string[] = enrolled.json().recoveryCodes;
      expect(codes).toHaveLength(8);
      const stored = await prisma.user.findUniqueOrThrow({ where });
      expect(stored.mfaSecretEncrypted).not.toContain(setupKey);
      expect(stored.mfaRecoveryHashes).not.toContain(codes[0]);
      expect(stored.mfaPendingSecret).toBeNull();
      const next = (await login()).json();
      expect(next.stage).toBe('verify');
      expect(next.setupKey).toBeUndefined();
      expect((await verify(next.challengeToken, code)).statusCode).toBe(401);
      expect((await verify(next.challengeToken, codes[0])).statusCode).toBe(200);
      const another = (await login()).json();
      expect((await verify(another.challengeToken, codes[0])).statusCode).toBe(401);
      await prisma.user.update({ where, data: { mfaChallengeExpiresAt: new Date(0) } });
      expect((await verify(another.challengeToken, codes[1])).statusCode).toBe(401);

      const rotated = await Promise.all([
        post('refresh', undefined, cookie(enrolled)),
        post('refresh', undefined, cookie(enrolled)),
      ]);
      expect(rotated.map((r) => r.statusCode).sort()).toEqual([200, 401]);
      expect((await me(enrolled.json().accessToken)).statusCode).toBe(401);
      const current = rotated.find((r) => r.statusCode === 200)!;
      expect((await me(current.json().accessToken)).statusCode).toBe(200);
      await post('logout', undefined, cookie(current));
      expect((await me(current.json().accessToken)).statusCode).toBe(401);
      expect((await post('refresh', undefined, cookie(current))).statusCode).toBe(401);
      const restored = await verify((await login()).json().challengeToken, codes[1]);
      // Uma sessão com MFA antigo precisa provar o fator novamente antes de trocá-lo.
      const restoredSession = app.jwt.decode<{ sid: string }>(restored.json().accessToken)!.sid;
      await prisma.session.update({
        where: { id: restoredSession },
        data: { mfaVerifiedAt: new Date(0) },
      });
      expect(
        (await post('mfa/enroll', { password }, undefined, restored.json().accessToken)).statusCode,
      ).toBe(403);
      expect(
        (
          await post(
            'mfa/enroll',
            { password, currentCode: 'invalid' },
            undefined,
            restored.json().accessToken,
          )
        ).statusCode,
      ).toBe(403);
      const replacement = await post(
        'mfa/enroll',
        { password, currentCode: codes[2] },
        undefined,
        restored.json().accessToken,
      );
      expect(replacement.statusCode).toBe(200);
      expect((await verify(replacement.json().challengeToken, 'invalid')).statusCode).toBe(401);
      expect((await prisma.user.findUniqueOrThrow({ where })).mfaSecretEncrypted).toBe(
        stored.mfaSecretEncrypted,
      );
      const replaced = await verify(
        replacement.json().challengeToken,
        currentCode(replacement.json().setupKey),
      );
      expect(replaced.statusCode).toBe(200);
      expect((await me(restored.json().accessToken)).statusCode).toBe(401);
      const afterReplace = (await login()).json().challengeToken;
      expect((await verify(afterReplace, codes[3])).statusCode).toBe(401);
      const granted = await verify(afterReplace, replaced.json().recoveryCodes[0]);
      // Permite recuperação durável mesmo que o último código reserva tenha sido usado para entrar.
      expect(
        (await post('mfa/enroll', { password }, undefined, granted.json().accessToken)).statusCode,
      ).toBe(200);
      await prisma.user.update({ where, data: { status: 'INACTIVE' } });
      expect((await me(granted.json().accessToken)).statusCode).toBe(401);
      expect((await post('refresh', undefined, cookie(granted))).statusCode).toBe(401);
      expect((await login()).statusCode).toBe(401);
      const events = await prisma.auditEvent.findMany({
        where: { organizationId: org.id, entityId: user.id },
      });
      expect(events.filter((event) => event.action === 'MFA_ENABLED')).toHaveLength(1);
      expect(events.filter((event) => event.action === 'MFA_AUTHENTICATOR_REPLACED')).toHaveLength(
        1,
      );
      expect(events.filter((event) => event.action === 'MFA_RECOVERY_CODE_USED')).toHaveLength(4);
      expect(events.every((event) => event.newValue === null && event.previousValue === null)).toBe(
        true,
      );
    } finally {
      await app.close();
      await prisma.organization.delete({ where: { id: org.id } });
      await prisma.$disconnect();
    }
  }, 30000);
  it('serializa a confirmação com logout da origem e revogação administrativa de todas as sessões', async () => {
    const { prisma } = await import('../../db/prisma.js');
    const { hashPassword } = await import('./password.js');
    const { AuthService } = await import('./auth.service.js');
    const { UsersService } = await import('../users/users.service.js');
    const auth = new AuthService();
    const admin = new UsersService();
    const context = { signAccessToken: (payload: object) => JSON.stringify(payload) };
    const org = await prisma.organization.create({ data: { name: 'QA race ' + randomUUID() } });
    try {
      const email = randomUUID() + '@example.test';
      const password = randomUUID();
      const account = await prisma.user.create({
        data: {
          organizationId: org.id,
          email,
          name: 'QA',
          passwordHash: await hashPassword(password),
        },
      });
      async function prepare() {
        const initial = await auth.login({ email, password }, context);
        if (!initial.ok || !('sessionId' in initial)) throw new Error('Expected initial session');
        const enrollment = await auth.login({ email, password }, context, {
          userId: account.id,
          sessionId: initial.sessionId,
        });
        if (!enrollment.ok || !('challenge' in enrollment) || !enrollment.challenge.setupKey)
          throw new Error('Expected setup key');
        const proof = JSON.parse(enrollment.challenge.challengeToken);
        const code = currentCode(enrollment.challenge.setupKey);
        return {
          confirm: () => auth.complete(proof, code, context),
          logout: () => auth.logout(initial.refreshToken),
        };
      }
      async function inLockOrder<A, B>(
        first: () => Promise<A>,
        second: () => Promise<B>,
      ): Promise<[A, B]> {
        let a!: Promise<A>;
        let b!: Promise<B>;
        await prisma.$transaction(
          async (tx) => {
            await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${account.id} FOR UPDATE`;
            const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
            // Wait for real PostgreSQL waiters, so scheduler timing cannot reverse the tested order.
            async function waitForQueue(count: number) {
              const deadline = Date.now() + 2000;
              do {
                const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`
                WITH RECURSIVE waiters(pid) AS (
                  SELECT ${pid}::int UNION
                  SELECT activity.pid FROM pg_stat_activity activity JOIN waiters w ON w.pid = ANY(pg_blocking_pids(activity.pid))
                ) SELECT (count(*) - 1)::int AS n FROM waiters`;
                if (n >= count) return;
                await new Promise((resolve) => setTimeout(resolve, 10));
              } while (Date.now() < deadline);
              throw new Error('Expected security operation to wait for account lock');
            }
            a = first();
            await waitForQueue(1);
            b = second();
            await waitForQueue(2);
          },
          { timeout: 10000 },
        );
        return Promise.all([a, b]);
      }
      const before = await prepare();
      const [, denied] = await inLockOrder(before.logout, before.confirm);
      expect(denied.ok).toBe(false);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: account.id } })).mfaEnabled).toBe(
        false,
      );

      const after = await prepare();
      const [approved] = await inLockOrder(after.confirm, () =>
        admin.revokeSessions(org.id, account.id, account.id),
      );
      expect(approved.ok).toBe(true);
      expect(await prisma.session.count({ where: { userId: account.id, revokedAt: null } })).toBe(
        0,
      );
    } finally {
      await prisma.organization.delete({ where: { id: org.id } });
      await prisma.$disconnect();
    }
  }, 30000);
});
