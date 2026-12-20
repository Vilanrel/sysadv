import { sendError } from '../../http/app-error.js';
import { z } from 'zod';
import { audit } from '../audit/audit.service.js';

/** Schemas e helpers HTTP dos modelos, extraídos das rotas (R2). */

export const fields = z.object({
  name: z.string().trim().min(3).max(140),
  category: z.string().trim().min(1).max(80).default('Geral'),
  context: z.enum(['PROCESS', 'GENERAL']).default('PROCESS'),
  description: z.string().max(1000).nullable().optional(),
  content: z.string().min(1).max(200000),
  header: z.string().max(10000).nullable().optional(),
  footer: z.string().max(10000).nullable().optional(),
});
export const updateFields = fields.extend({ expectedVersion: z.number().int().positive() });
export const blockFields = z.object({
  name: z.string().trim().min(2).max(140),
  content: z.string().min(1).max(30000),
  scope: z.enum(['GENERIC', 'EXCLUSIVE']),
  templateId: z.string().optional().nullable(),
  recommended: z.boolean().optional(),
});
export const previewFields = z.object({
  processId: z.string().optional(),
  selectedBlockIds: z.array(z.string()).max(100).default([]),
  includeHeader: z.boolean().default(true),
  includeFooter: z.boolean().default(true),
});
export const generateFields = previewFields.extend({
  processId: z.string().min(1),
  fileName: z.string().max(140).optional(),
  format: z.enum(['PDF', 'DOCX']),
  description: z.string().max(1000).optional(),
  isPrivate: z.boolean().default(false),
  hiddenFromClient: z.boolean().default(false),
});
export function fail(reply: any, error: any) {
  return sendError(reply, error);
}
export function auth(req: any) {
  return { organizationId: req.auth.organizationId, userId: req.auth.userId };
}
export async function track(
  req: any,
  action: string,
  id: string,
  metadata: Record<string, unknown> = {},
) {
  await audit.record({
    organizationId: req.auth.organizationId,
    userId: req.auth.userId,
    entityType: 'DocumentTemplate',
    entityId: id,
    action,
    newValue: metadata,
    source: 'WEB',
  });
}
