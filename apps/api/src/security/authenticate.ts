import type { FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '../db/prisma.js';
import { hashRefreshToken } from '../modules/auth/token.js';
import { sessionAllowed } from '../modules/auth/mfa.js';

declare module 'fastify' { interface FastifyRequest { auth?: { sessionId?: string; userId: string; organizationId: string; roleCodes: string[]; permissionCodes: string[] } } }

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  try {
    const payload = await request.jwtVerify<{ sub?: string; sid?: string; generation?: string; organizationId?: string; purpose?: string }>();
    if (payload.purpose !== 'access' || typeof payload.sid !== 'string' || typeof payload.sub !== 'string') throw new Error('UNAUTHORIZED');
    const session = await prisma.session.findUnique({ where: { id: payload.sid }, include: {
      user: { include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } } },
    } });
    if (!session || payload.generation !== hashRefreshToken(session.refreshTokenHash) || session.userId !== payload.sub || session.user.organizationId !== payload.organizationId ||
      !sessionAllowed(session, session.user)) throw new Error('UNAUTHORIZED');
    const user = session.user;
    request.auth = { sessionId: session.id, userId: user.id, organizationId: user.organizationId, roleCodes: user.roles.map(r => r.role.code), permissionCodes: [...new Set(user.roles.flatMap(r => r.role.permissions.map(p => p.permission.code)))] };
  } catch { return reply.code(401).send({ error: 'UNAUTHORIZED' }); }
}
