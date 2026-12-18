import type { FastifyInstance } from 'fastify';
import { createUserSchema, updateUserSchema, userStatusActionSchema } from '@sysadv/contracts';
import { authenticate } from '../../security/authenticate.js';
import { requirePermission } from '../../security/authorize.js';
import { UsersService } from './users.service.js';
import { audit } from '../audit/audit.service.js';
const service = new UsersService();
const code = (e: any) => e?.code ?? e?.message;
const errorReply = (reply: any, e: any) => {
  const c = code(e);
  const status =
    c === 'NOT_FOUND' ? 404 : ['LAST_ACTIVE_ADMIN', 'USER_LOGIN_EXISTS'].includes(c) ? 409 : 400;
  return reply.code(status).send({ error: c || 'INVALID_INPUT' });
};
export async function usersRoutes(app: FastifyInstance) {
  app.get('/users', { preHandler: [authenticate, requirePermission('user.manage')] }, (req: any) =>
    service.list(req.auth.organizationId),
  );
  app.get(
    '/users/:id',
    { preHandler: [authenticate, requirePermission('user.manage')] },
    async (req: any, reply) => {
      try {
        return await service.get(req.auth.organizationId, req.params.id);
      } catch (e) {
        return errorReply(reply, e);
      }
    },
  );
  app.post(
    '/users',
    { preHandler: [authenticate, requirePermission('user.manage')] },
    async (req: any, reply) => {
      const parsed = createUserSchema.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      try {
        const user = await service.create(req.auth.organizationId, parsed.data);
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          action: 'USER_CREATED',
          entityType: 'User',
          entityId: user.id,
          newValue: { name: user.name, email: user.email },
          source: 'WEB',
        });
        return reply.code(201).send(user);
      } catch (e) {
        return errorReply(reply, e);
      }
    },
  );
  app.patch(
    '/users/:id',
    { preHandler: [authenticate, requirePermission('user.manage')] },
    async (req: any, reply) => {
      const parsed = updateUserSchema.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      try {
        const before = await service.get(req.auth.organizationId, req.params.id);
        const user = await service.update(
          req.auth.organizationId,
          req.params.id,
          req.auth.userId,
          parsed.data,
        );
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          action: 'USER_UPDATED',
          entityType: 'User',
          entityId: req.params.id,
          previousValue: {
            name: before.name,
            email: before.email,
            roles: before.roles.map((r: any) => r.role.code),
          },
          newValue: parsed.data,
          source: 'WEB',
        });
        return user;
      } catch (e) {
        return errorReply(reply, e);
      }
    },
  );
  app.patch(
    '/users/:id/status',
    { preHandler: [authenticate, requirePermission('user.manage')] },
    async (req: any, reply) => {
      const status = req.body?.status;
      const parsed = userStatusActionSchema.safeParse({ reason: req.body?.reason });
      if (!['ACTIVE', 'INACTIVE', 'LOCKED'].includes(status) || !parsed.success)
        return reply.code(400).send({ error: 'INVALID_INPUT' });
      try {
        const result = await service.updateStatus(
          req.auth.organizationId,
          req.params.id,
          status,
          req.auth.userId,
          parsed.data.reason,
        );
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          action: 'USER_STATUS_CHANGED',
          entityType: 'User',
          entityId: result.id,
          newValue: { status, reason: parsed.data.reason },
          source: 'WEB',
        });
        return result;
      } catch (e) {
        return errorReply(reply, e);
      }
    },
  );
  app.post(
    '/users/:id/unlock',
    { preHandler: [authenticate, requirePermission('user.manage')] },
    async (req: any, reply) => {
      try {
        return await service.updateStatus(
          req.auth.organizationId,
          req.params.id,
          'ACTIVE',
          req.auth.userId,
          String(req.body?.reason ?? 'Desbloqueio administrativo'),
        );
      } catch (e) {
        return errorReply(reply, e);
      }
    },
  );
  app.post(
    '/users/:id/password-reset',
    { preHandler: [authenticate, requirePermission('user.manage')] },
    async (req: any, reply) => {
      try {
        return await service.resetPassword(req.auth.organizationId, req.params.id, req.auth.userId);
      } catch (e) {
        return errorReply(reply, e);
      }
    },
  );
  app.get(
    '/users/:id/sessions',
    { preHandler: [authenticate, requirePermission('user.manage')] },
    async (req: any, reply) => {
      try {
        return await service.sessions(req.auth.organizationId, req.params.id);
      } catch (e) {
        return errorReply(reply, e);
      }
    },
  );
  app.delete(
    '/users/:id/sessions',
    { preHandler: [authenticate, requirePermission('user.manage')] },
    async (req: any, reply) => {
      try {
        return await service.revokeSessions(
          req.auth.organizationId,
          req.params.id,
          req.auth.userId,
          req.query?.sessionId,
        );
      } catch (e) {
        return errorReply(reply, e);
      }
    },
  );
}
