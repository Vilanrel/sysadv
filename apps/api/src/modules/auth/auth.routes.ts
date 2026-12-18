import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { loginSchema, mfaProofSchema } from '@sysadv/contracts';
import { AuthService } from './auth.service.js';
import { authenticate } from '../../security/authenticate.js';
import { prisma } from '../../db/prisma.js';
import { requestPasswordReset, confirmPasswordReset } from './password-reset.js';
import { hashPassword, verifyPassword } from './password.js';
import { z } from 'zod';
const service = new AuthService();
const cookieName = 'sysadv_refresh';
export async function authRoutes(app: FastifyInstance) {
  const limited = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };
  const context = (request: FastifyRequest) => ({
    ipAddress: request.ip,
    userAgent: request.headers['user-agent'],
    signAccessToken: (payload: object, opts: object) => app.jwt.sign(payload, opts),
  });
  function setSession(reply: FastifyReply, token: string) {
    reply.setCookie(cookieName, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api/auth',
    });
  }
  app.post('/auth/login', limited, async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    const result = await service.login(parsed.data, context(request));
    if (!result.ok) return reply.code(401).send({ error: 'INVALID_CREDENTIALS' });
    reply.header('Cache-Control', 'no-store');
    if ('challenge' in result) return result.challenge;
    setSession(reply, result.refreshToken);
    return { accessToken: result.accessToken, user: result.user };
  });
  app.get('/auth/mfa/status', { preHandler: authenticate }, async (request) =>
    prisma.user.findUniqueOrThrow({
      where: { id: request.auth!.userId },
      select: { mfaEnabled: true, mfaRequired: true },
    }),
  );
  app.post('/auth/mfa/enroll', { ...limited, preHandler: authenticate }, async (request, reply) => {
    const parsed = z
      .object({
        password: z.string().min(1),
        currentCode: z.string().trim().min(6).max(32).optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    const { userId: id, sessionId } = request.auth!;
    if (!sessionId) return reply.code(401).send({ error: 'INVALID_SESSION' });
    const user = await prisma.user.findUniqueOrThrow({ where: { id }, select: { email: true } });
    const result = await service.login(
      { email: user.email, password: parsed.data.password },
      context(request),
      { userId: id, sessionId, currentCode: parsed.data.currentCode },
    );
    if ('mfaProofRequired' in result) return reply.code(403).send({ error: 'MFA_REAUTH_REQUIRED' });
    if (!result.ok || !('challenge' in result))
      return reply.code(403).send({ error: 'ENROLLMENT_DENIED' });
    return reply.header('Cache-Control', 'no-store').send(result.challenge);
  });
  app.post('/auth/mfa/verify', limited, async (request, reply) => {
    const parsed = mfaProofSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    const claims = z.object({
      purpose: z.literal('mfa'),
      sub: z.string().min(1),
      nonce: z.string().min(20),
      stage: z.enum(['enroll', 'verify']),
      enrollmentSessionId: z.string().optional(),
      replacing: z.boolean().optional(),
    });
    let proof;
    try {
      proof = claims.parse(app.jwt.verify(parsed.data.challengeToken));
    } catch {
      return reply.code(401).send({ error: 'INVALID_MFA' });
    }
    const result = await service.complete(proof, parsed.data.code, context(request));
    if (!result.ok) return reply.code(401).send({ error: 'INVALID_MFA' });
    setSession(reply, result.refreshToken);
    return reply.header('Cache-Control', 'no-store').send({
      accessToken: result.accessToken,
      user: result.user,
      recoveryCodes: result.recoveryCodes,
      usedRecoveryCode: result.usedRecoveryCode,
    });
  });
  app.post('/auth/refresh', async (request, reply) => {
    const token = request.cookies[cookieName];
    if (!token) return reply.code(401).send({ error: 'INVALID_SESSION' });
    try {
      const result = await service.refresh(token, context(request));
      setSession(reply, result.refreshToken);
      return reply.header('Cache-Control', 'no-store').send({ accessToken: result.accessToken });
    } catch {
      return reply.code(401).send({ error: 'INVALID_SESSION' });
    }
  });
  app.post('/auth/logout', async (request, reply) => {
    let access;
    try {
      const token = await request.jwtVerify<{ purpose?: string; sid?: string; sub?: string }>();
      if (token.purpose === 'access' && token.sid && token.sub)
        access = { sid: token.sid, sub: token.sub };
    } catch {
      /* O cookie também permite encerrar uma sessão com acesso expirado. */
    }
    await service.logout(request.cookies[cookieName], access);
    reply.clearCookie(cookieName, { path: '/api/auth' });
    return reply.code(204).send();
  });

  app.post(
    '/auth/password/forgot',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (request, reply) => {
      const parsed = z.object({ email: z.string().email() }).safeParse(request.body);
      if (!parsed.success) return reply.code(202).send({ accepted: true });
      const result = await requestPasswordReset(parsed.data.email);
      return reply.code(202).send(result);
    },
  );
  app.post(
    '/auth/password/reset',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (request, reply) => {
      const parsed = z
        .object({ token: z.string().min(20), newPassword: z.string().min(12) })
        .safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      try {
        await confirmPasswordReset(parsed.data.token, parsed.data.newPassword);
        return reply.code(204).send();
      } catch {
        return reply.code(400).send({ error: 'INVALID_OR_EXPIRED_TOKEN' });
      }
    },
  );
  app.post(
    '/auth/password/change',
    { ...limited, preHandler: authenticate },
    async (request, reply) => {
      const parsed = z
        .object({ currentPassword: z.string().min(1), newPassword: z.string().min(12) })
        .safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      if (parsed.data.currentPassword === parsed.data.newPassword)
        return reply.code(400).send({ error: 'PASSWORD_UNCHANGED' });
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: request.auth!.userId },
        select: { passwordHash: true },
      });
      if (!(await verifyPassword(user.passwordHash, parsed.data.currentPassword)))
        return reply.code(403).send({ error: 'INVALID_CURRENT_PASSWORD' });
      await prisma.$transaction([
        prisma.user.update({
          where: { id: request.auth!.userId },
          data: {
            passwordHash: await hashPassword(parsed.data.newPassword),
            passwordChangeRequired: false,
          },
        }),
        // Revoga as outras sessoes; a atual continua valida.
        prisma.session.updateMany({
          where: {
            userId: request.auth!.userId,
            revokedAt: null,
            id: { not: request.auth!.sessionId },
          },
          data: { revokedAt: new Date() },
        }),
      ]);
      return reply.code(204).send();
    },
  );
  app.get('/auth/me', { preHandler: authenticate }, async (request) => {
    const a = request.auth!;
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: a.userId },
      select: {
        id: true,
        name: true,
        email: true,
        passwordChangeRequired: true,
        mfaEnabled: true,
        mfaRequired: true,
        organization: { select: { id: true, name: true } },
      },
    });
    return { ...user, roleCodes: a.roleCodes, permissionCodes: a.permissionCodes };
  });
}
