import { today } from './office-shared';

/** Tipos e constantes da tela financeira, extraídos do componente (R3). */

export type Entry = {
  id: string;
  kind: 'RECEIVABLE' | 'PAYABLE';
  title: string;
  category: string;
  amountCents: number;
  paidCents: number;
  remainingCents: number;
  state: string;
  dueOn: string;
  issuedOn: string;
  personId: string | null;
  processId: string | null;
  agreementId: string | null;
  intakeId: string | null;
  notes: string | null;
  cancelledAt: string | null;
  person?: { name: string };
  process?: { npu: string };
  agreement?: { code: string };
};
export type Summary = {
  RECEIVABLE: { openCents: number; paidCents: number; count: number };
  PAYABLE: { openCents: number; paidCents: number; count: number };
  overdue: number;
};
export const fresh = {
  kind: 'RECEIVABLE',
  title: '',
  category: 'Honorários',
  amount: '0,00',
  dueOn: today(),
  issuedOn: today(),
  personId: '',
  processId: '',
  agreementId: '',
  intakeId: '',
  notes: '',
};
