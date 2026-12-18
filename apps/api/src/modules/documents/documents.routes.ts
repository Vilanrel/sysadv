import type { FastifyInstance } from 'fastify';
import { sendError } from '../../http/app-error.js';
import { authenticate } from '../../security/authenticate.js';
import { requirePermission } from '../../security/authorize.js';
import { DocumentsService } from './documents.service.js';
import { audit } from '../audit/audit.service.js';
const service = new DocumentsService();
export async function documentsRoutes(app: FastifyInstance) {
  app.get(
    '/documents',
    { preHandler: [authenticate, requirePermission('document.read')] },
    (req: any) => service.listAll(req.auth.organizationId, req.auth.userId, req.auth.roleCodes),
  );
  app.get(
    '/processes/:id/documents',
    { preHandler: [authenticate, requirePermission('document.read')] },
    (req: any) =>
      service.list(req.params.id, req.auth.organizationId, req.auth.userId, req.auth.roleCodes),
  );
  app.post(
    '/processes/:id/documents',
    { preHandler: [authenticate, requirePermission('document.upload')] },
    async (req: any, reply) => {
      const file = await req.file({
        limits: { fileSize: Number(process.env.MAX_DOCUMENT_BYTES ?? 20971520) },
      });
      if (!file) return reply.code(400).send({ error: 'FILE_REQUIRED' });
      const bytes = await file.toBuffer();
      try {
        const doc = await service.store(
          {
            processId: req.params.id,
            originalName: file.filename,
            mimeType: file.mimetype,
            bytes,
            type: file.fields?.type?.value as any,
          },
          req.auth,
        );
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          processId: req.params.id,
          action: 'DOCUMENT_UPLOADED',
          entityType: 'Document',
          entityId: doc.id,
          newValue: {
            originalName: doc.originalName,
            sha256: doc.sha256,
            sizeBytes: doc.sizeBytes,
          },
          source: 'WEB',
        });
        return reply.code(201).send(doc);
      } catch (e: any) {
        return sendError(reply, e);
      }
    },
  );
  app.get(
    '/documents/:id/download',
    { preHandler: [authenticate, requirePermission('document.read')] },
    async (req: any, reply) => {
      try {
        const { doc, bytes } = await service.download(
          req.params.id,
          req.auth.organizationId,
          req.auth.userId,
          req.auth.roleCodes,
        );
        await audit.record({
          organizationId: req.auth.organizationId,
          userId: req.auth.userId,
          processId: doc.processId,
          action: 'DOCUMENT_DOWNLOADED',
          entityType: 'Document',
          entityId: doc.id,
          source: 'WEB',
        });
        return reply
          .type(doc.mimeType)
          .header(
            'Content-Disposition',
            `attachment; filename*=UTF-8''${encodeURIComponent(doc.originalName)}`,
          )
          .send(bytes);
      } catch (error: any) {
        const code = error?.message;
        return reply
          .code(code === 'FORBIDDEN' ? 403 : code === 'FILE_CORRUPT' ? 500 : 404)
          .send({ error: ['FORBIDDEN', 'FILE_CORRUPT'].includes(code) ? code : 'NOT_FOUND' });
      }
    },
  );
}
