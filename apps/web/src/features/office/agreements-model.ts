/** Tipos e constantes da tela de acordos, extraídos do componente (R3). */

export type Agreement = {
  id: string;
  code: string;
  title: string;
  feeModel: 'FIXED' | 'HOURLY' | 'SUCCESS';
  status: string;
  amountCents: number;
  hourlyRateCents: number | null;
  contingencyBasisPoints: number | null;
  clientId: string;
  processId: string | null;
  intakeId: string | null;
  startsOn: string | null;
  endsOn: string | null;
  notes: string | null;
  client: { name: string };
  process?: { npu: string };
};
export const fresh = {
  code: '',
  title: '',
  clientId: '',
  processId: '',
  intakeId: '',
  feeModel: 'FIXED',
  status: 'DRAFT',
  amount: '0,00',
  hourlyRate: '0,00',
  contingency: '',
  startsOn: '',
  endsOn: '',
  notes: '',
};
export const states = [
  ['DRAFT', 'Em elaboração'],
  ['ACTIVE', 'Vigente'],
  ['COMPLETED', 'Concluído'],
  ['CANCELLED', 'Cancelado'],
];
