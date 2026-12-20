import { z } from 'zod';
import { cnjNpuSchema } from '@sysadv/contracts';
import { prisma } from '../../db/prisma.js';
import { JUDICIAL_SOURCES } from './catalog.js';
import { djenFilterSchema, tjdftSearchSchema } from './adapters.js';
import { requireReadyConnection, JudicialPolicyError } from './policy.js';
import { JudicialUpstreamError } from './http.js';
import { Prisma } from '@prisma/client';

/** Serviço das integrações judiciais extraído das rotas (R2): schemas, conexão autorizada e config segura. */

export const codeList = JUDICIAL_SOURCES.map((s) => s.code);
export const connectionCreate = z
  .object({
    sourceCode: z.string().refine((v) => codeList.includes(v as any)),
    environment: z.enum(['PRODUCTION', 'HOMOLOGATION']).default('PRODUCTION'),
    tribunal: z.string().trim().max(20).optional(),
    institutionDocument: z
      .string()
      .regex(/^\d{11}$|^\d{14}$/)
      .optional(),
    purpose: z.string().trim().min(8).max(160),
    config: z.record(z.unknown()).optional(),
  })
  .strict();
export const activateSchema = z
  .object({
    termsAccepted: z.literal(true),
    legalBasis: z.string().trim().min(8).max(250),
    authorizationReference: z.string().trim().min(8).max(250),
    contractHash: z.string().regex(/^[a-fA-F0-9]{64}$/),
    config: z.record(z.unknown()).optional(),
  })
  .strict();
export const syncSchema = z.object({ connectionId: z.string().min(1), filters: djenFilterSchema });
export const researchSchema = tjdftSearchSchema.extend({ connectionId: z.string().min(1) });
export const dataJudSearchSchema = z
  .object({ connectionId: z.string().min(1), npu: cnjNpuSchema })
  .strict();
const secretFields = /(^|_)(api.?key|password|secret|token|credential|private.?key)($|_)/i;
export function containsSecrets(value: unknown, depth = 0): boolean {
  if (depth > 8) return true;
  if (Array.isArray(value)) return value.some((v) => containsSecrets(v, depth + 1));
  if (value && typeof value === 'object')
    return Object.entries(value).some(
      ([k, v]) => secretFields.test(k) || containsSecrets(v, depth + 1),
    );
  return false;
}
export const safeConfig = (obj: unknown) => {
  if (!obj) return undefined;
  const serialized = JSON.stringify(obj);
  if (serialized.length > 6000 || containsSecrets(obj))
    throw new JudicialPolicyError('CONFIG_CONTAINS_SECRET_OR_TOO_LARGE', 400);
  return obj as Prisma.InputJsonValue;
};
export function sendError(reply: any, error: any) {
  if (error instanceof JudicialPolicyError)
    return reply.code(error.statusCode).send({ error: error.code });
  if (error instanceof JudicialUpstreamError)
    return reply
      .code(error.httpStatus === 429 ? 429 : 502)
      .send({ error: error.code, retryAfterSeconds: error.retryAfterSeconds });
  if (error instanceof z.ZodError)
    return reply.code(400).send({
      error: 'INVALID_INPUT',
      issues: error.issues.map((i) => ({ path: i.path, message: i.message })),
    });
  if (error?.code === 'P2002') return reply.code(409).send({ error: 'DUPLICATE_RECORD' });
  return reply.code(500).send({ error: 'INTERNAL_ERROR' });
}
export async function authorizedConnection(organizationId: string, id: string, capability: string) {
  const conn = await prisma.judicialConnection.findFirst({ where: { id, organizationId } });
  if (!conn) throw new JudicialPolicyError('CONNECTION_NOT_FOUND', 404);
  requireReadyConnection(conn, capability);
  if (conn.environment !== 'PRODUCTION' && conn.sourceCode !== 'DJEN')
    throw new JudicialPolicyError('HOMOLOGATION_ENVIRONMENT_NOT_DOCUMENTED', 409);
  return conn;
}
export function cleanConnection<T extends { config: unknown }>(connection: T) {
  return { ...connection, config: connection.config ?? {} };
}
