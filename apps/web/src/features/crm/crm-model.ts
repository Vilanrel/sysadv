/** Tipos e constantes da tela de CRM, extraídos do componente (R3). */

export type Interaction = {
  id: string;
  channel: string;
  summary: string;
  occurredAt: string;
  author: { name: string };
};
export type Opportunity = {
  id: string;
  title: string;
  stage: string;
  temperature: string;
  origin: string;
  estimatedCents: number;
  clientId: string | null;
  intakeId: string | null;
  ownerId: string | null;
  expectedCloseOn: string | null;
  notes: string | null;
  client?: { name: string };
  owner?: { name: string };
};
export const stages = [
  ['LEAD', 'Prospecção'],
  ['QUALIFIED', 'Qualificação'],
  ['PROPOSAL', 'Proposta'],
  ['NEGOTIATION', 'Negociação'],
  ['WON', 'Ganha'],
  ['LOST', 'Perdida'],
];
export const temperatures = [
  ['HOT', '🔥 Quente'],
  ['WARM', 'Morno'],
  ['COLD', 'Frio'],
];
export const origins = [
  ['REFERRAL', 'Indicação'],
  ['WEBSITE', 'Site'],
  ['WHATSAPP', 'WhatsApp'],
  ['INSTAGRAM', 'Instagram'],
  ['GOOGLE', 'Google'],
  ['EVENT', 'Evento'],
  ['EXISTING_CLIENT', 'Cliente atual'],
  ['OTHER', 'Outro'],
];
export const labelOf = (list: string[][], value: string) =>
  list.find(([v]) => v === value)?.[1] ?? value;
export const fresh = {
  title: '',
  stage: 'LEAD',
  temperature: 'WARM',
  origin: 'OTHER',
  estimated: '0,00',
  clientId: '',
  intakeId: '',
  ownerId: '',
  expectedCloseOn: '',
  notes: '',
};
