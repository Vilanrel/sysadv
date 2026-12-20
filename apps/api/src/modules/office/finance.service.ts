import { z } from 'zod';
import {
  dayString,
  financialState,
  nullableId,
  notes,
  positiveCents,
  title,
} from './office-policy.js';

/** Serviço financeiro extraído das rotas (R2): schemas, relações e apresentação. */

export const createSchema = z
  .object({
    kind: z.enum(['RECEIVABLE', 'PAYABLE']),
    title,
    category: z.string().trim().min(2).max(100).default('Geral'),
    amountCents: positiveCents,
    dueOn: dayString,
    issuedOn: dayString.optional(),
    personId: nullableId,
    processId: nullableId,
    intakeId: nullableId,
    agreementId: nullableId,
    notes,
  })
  .strict();
export const patchSchema = createSchema
  .omit({ kind: true })
  .partial()
  .extend({
    cancel: z.boolean().optional(),
    cancellationReason: z.string().trim().min(6).max(400).optional(),
  })
  .strict();
export const paymentSchema = z
  .object({
    amountCents: positiveCents,
    paidOn: dayString,
    method: z.string().trim().max(60).optional(),
    reference: z.string().trim().max(120).optional(),
    notes,
  })
  .strict();
export const relations = {
  person: { select: { id: true, name: true } },
  process: { select: { id: true, npu: true } },
  agreement: { select: { id: true, code: true, title: true } },
};
export const auditFields = [
  'kind',
  'title',
  'category',
  'amountCents',
  'paidCents',
  'dueOn',
  'issuedOn',
  'personId',
  'processId',
  'agreementId',
  'intakeId',
  'cancelledAt',
];
export function present(row: any) {
  return {
    ...row,
    state: financialState(row.amountCents, row.paidCents, row.cancelledAt),
    remainingCents: Math.max(0, row.amountCents - row.paidCents),
  };
}
