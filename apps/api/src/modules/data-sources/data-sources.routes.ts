import type { FastifyInstance } from 'fastify';
import { sendError } from '../../http/app-error.js';
import { dataSourceSchema, sourceSecretSchema } from '@sysadv/contracts';
import { authenticate } from '../../security/authenticate.js';
import { requirePermission } from '../../security/authorize.js';
import { audit } from '../audit/audit.service.js';
import { DataSourcesService } from './data-sources.service.js';
const service = new DataSourcesService();
export async function dataSourcesRoutes(app: FastifyInstance) {
  app.get(
    '/data-sources',
    { preHandler: [authenticate, requirePermission('source.manage')] },
    (req: any) => service.list(req.auth.organizationId),
  );
  app.get(
    '/data-sources/:id',
    { preHandler: [authenticate, requirePermission('source.manage')] },
    async (req: any, reply) => {
      try {
        return await service.get(req.auth.organizationId, req.params.id);
      } catch (e: any) {
        return sendError(reply, e);
      }
    },
  );
  app.post(
    '/data-sources',
    { preHandler: [authenticate, requirePermission('source.manage')] },
    async (req: any, reply) => {
      const parsed = dataSourceSchema.safeParse(req.body);
      if (!parsed.success)
        return reply.code(400).send({ error: 'INVALID_INPUT', details: parsed.error.flatten() });
      try {
        const row = await service.create(req.auth.organizationId, parsed.data);
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          action: 'DATA_SOURCE_CREATED',
          entityType: 'DataSource',
          entityId: row.id,
          newValue: { ...parsed.data, secret: false },
          source: 'WEB',
        });
        return reply.code(201).send(row);
      } catch (e: any) {
        return reply
          .code(e?.code === 'P2002' ? 409 : 400)
          .send({ error: e?.code === 'P2002' ? 'SOURCE_CODE_EXISTS' : 'INVALID_INPUT' });
      }
    },
  );
  app.patch(
    '/data-sources/:id',
    { preHandler: [authenticate, requirePermission('source.manage')] },
    async (req: any, reply) => {
      const parsed = dataSourceSchema.partial().safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      try {
        const row = await service.update(req.auth.organizationId, req.params.id, parsed.data);
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          action: 'DATA_SOURCE_UPDATED',
          entityType: 'DataSource',
          entityId: row.id,
          newValue: parsed.data,
          source: 'WEB',
        });
        return row;
      } catch (e: any) {
        return sendError(reply, e);
      }
    },
  );
  app.post(
    '/data-sources/:id/secrets',
    { preHandler: [authenticate, requirePermission('source.manage')] },
    async (req: any, reply) => {
      const parsed = sourceSecretSchema.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
      try {
        await service.saveSecret(
          req.auth.organizationId,
          req.params.id,
          parsed.data.secretType,
          parsed.data.value,
        );
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          action: 'DATA_SOURCE_SECRET_ROTATED',
          entityType: 'DataSource',
          entityId: req.params.id,
          newValue: { secretType: parsed.data.secretType },
          source: 'WEB',
        });
        return reply.code(204).send();
      } catch (e: any) {
        return sendError(reply, e);
      }
    },
  );
  app.post(
    '/data-sources/:id/test',
    { preHandler: [authenticate, requirePermission('source.manage')] },
    async (req: any, reply) => {
      try {
        return await service.testConnection(req.auth.organizationId, req.params.id);
      } catch (e: any) {
        return sendError(reply, e);
      }
    },
  );
  app.post(
    '/data-sources/:id/sync',
    { preHandler: [authenticate, requirePermission('source.manage')] },
    async (req: any, reply) => {
      try {
        return await service.sync(req.auth.organizationId, req.params.id);
      } catch (e: any) {
        return sendError(reply, e);
      }
    },
  );
}
