import type { DeadlinePreview } from '@sysadv/contracts';
import { apiFetch } from '../auth/api';

/** Tipos e helpers da tela de prazos, extraídos do componente (R3). */

export type Rule = {
  code: string;
  version: number;
  label: string;
  branch: string;
  nature: string;
  countMode: string;
  quantity: number;
  trigger: string;
  caveat: string;
  approved: boolean;
  preset: boolean;
  id?: string;
  sourceUrl: string;
};
export type Preview = {
  dueDate: string | null;
  internalDate: string | null;
  fixedDueAt: string | null;
  calendarCoverage: string;
  warnings: string[];
  alertDates: { kind: string; on: string }[];
  quantityApplied: number;
  countMode: string;
  state: string;
};
export type Deadline = {
  id: string;
  ruleCode: string;
  legalDueOn: string;
  internalDueOn: string;
  status: string;
  reviewedAt: string | null;
  warnings: string[];
  process?: { id: string; npu: string } | null;
};
export type Alert = {
  id: string;
  kind: string;
  scheduledOn: string;
  deadline: {
    id: string;
    ruleCode: string;
    legalDueOn: string;
    process?: { id: string; npu: string } | null;
  };
};
export type Process = { id: string; npu: string };
export type HolidayScope = 'NATIONAL' | 'STATE' | 'TRIBUNAL' | 'CITY';
export type Holiday = {
  id: string;
  name: string;
  date: string;
  tribunalCode: string | null;
  state: string | null;
  city: string | null;
  notes: string | null;
  active: boolean;
};
export type Suspension = {
  id: string;
  tribunalCode: string;
  state: string;
  city: string;
  from: string;
  to: string;
  reason: string;
  evidence: string;
  active: boolean;
  revokedAt: string | null;
};
export type CalendarCoverage = {
  id: string;
  tribunalCode: string;
  state: string;
  city: string;
  year: number;
  sourceUrl: string;
  evidence: string;
  verifiedAt: string;
  verified: boolean;
  needsRevalidation: boolean;
};
export const holidayScopeLabels: Record<HolidayScope, string> = {
  NATIONAL: 'Nacional',
  STATE: 'Estadual',
  TRIBUNAL: 'Tribunal',
  CITY: 'Municipal',
};
export function holidaySource(notes: string | null): string {
  if (!notes) return 'Sem evidência documentada';
  try {
    const value = JSON.parse(notes) as { sourceUrl?: string; evidence?: string };
    if (typeof value.sourceUrl === 'string' && typeof value.evidence === 'string')
      return 'Fonte: ' + value.sourceUrl + ' — Evidência: ' + value.evidence;
  } catch {}
  return notes;
}
export type PublicationReference = {
  id: string;
  npu: string;
  title: string | null;
  actType: string;
  tribunal: string | null;
  availableOn: string | null;
  publishedOn: string | null;
  sourceUrl: string | null;
  source: { code: string; name: string } | null;
};
export type Form = {
  ruleCode: string;
  processId: string;
  anchorDate: string;
  anchorEvidence: string;
  tribunalCode: string;
  state: string;
  city: string;
  fileFormat: 'PAPER' | 'ELECTRONIC';
  doubleBasis: 'NONE' | 'PUBLIC_ENTITY' | 'PUBLIC_DEFENDER' | 'SEPARATE_COUNSEL';
  doubleJustification: string;
  fixedDueAt: string;
  fixedOffset: string;
  internalBusinessDays: number;
  natureConfirmation: 'PROCESSUAL' | 'MATERIAL' | 'ADMINISTRATIVE';
  natureAcknowledged: boolean;
};
export const defaultForm: Form = {
  ruleCode: 'CIVIL_CONTESTACAO',
  processId: '',
  anchorDate: '',
  anchorEvidence: '',
  tribunalCode: 'TJSP',
  state: 'SP',
  city: '',
  fileFormat: 'ELECTRONIC',
  doubleBasis: 'NONE',
  doubleJustification: '',
  fixedDueAt: '',
  fixedOffset: '-03:00',
  internalBusinessDays: 2,
  natureConfirmation: 'PROCESSUAL',
  natureAcknowledged: false,
};
export const display = (d: string | null | undefined) =>
  d ? d.slice(0, 10).split('-').reverse().join('/') : '—';
export const labels: Record<string, string> = {
  CIVIL: 'Cível',
  BUSINESS: 'Empresarial',
  CRIMINAL: 'Penal',
  LABOR: 'Trabalhista',
  SOCIAL_SECURITY_ADMIN: 'Previdenciário administrativo',
  INSOLVENCY: 'Recuperação e falência',
  PROCESSUAL: 'Processual',
  MATERIAL: 'Material',
  ADMINISTRATIVE: 'Administrativo',
  HARD_D5: 'D-5',
  HARD_D3: 'D-3',
  HARD_D1: 'D-1',
  INTERNAL_DUE: 'Prazo interno',
  NEEDS_REVIEW: 'Recalcular após alteração de calendário',
  PENDING_REVIEW: 'Aguardando revisão',
  APPROVED: 'Aprovado',
  CANCELLED: 'Cancelado',
};
export const explain: Record<string, string> = {
  LEGAL_REVIEW_MANDATORY: 'Conferência jurídica humana obrigatória.',
  TRIGGER_AND_INTIMATION_MUST_BE_VERIFIED: 'Confira a validade e o marco de ciência/intimação.',
  VERIFY_LOCAL_RECESS_EXCEPTIONS: 'Verifique exceções ao recesso ou suspensões no tribunal.',
  MATERIAL_PERIOD_REQUIRES_INDIVIDUAL_REVIEW: 'Natureza material exige análise do caso concreto.',
  COURT_AND_STATE_SCOPE_INCOMPLETE: 'Tribunal/UF incompletos.',
  MUNICIPAL_CALENDAR_SCOPE_NOT_VERIFIED:
    'Informe a cidade do foro e valide os feriados municipais antes de aprovar o prazo.',
  DOUBLE_TIME_REQUIRES_DOCUMENTED_ELIGIBILITY: 'Prazo em dobro depende de comprovação documental.',
  HEARING_TIME_AND_TIMEZONE_REQUIRE_REVIEW: 'Confirme horário e fuso da audiência.',
  CUSTOM_RULE_NOT_APPROVED: 'Regra customizada não aprovada.',
};
export const errorText = (s: string) =>
  ({
    CALENDAR_BUSY: 'O calendário está ocupado por outra operação. Aguarde e tente novamente.',
    CALENDAR_NOT_VERIFIED:
      'Valide a cobertura do calendário do tribunal e município para todos os anos da contagem.',
    STALE_CALCULATION:
      'O cálculo mudou. Confira a cobertura do calendário e use Recalcular antes da revisão.',
    ARTICLE_229_EXCLUDES_ELECTRONIC_CASES:
      'Art. 229 §2º CPC: sem prazo em dobro por procuradores distintos em autos eletrônicos.',
    DIFFERENT_REVIEWER_REQUIRED: 'A revisão precisa ser realizada por outro usuário autorizado.',
    RULE_NOT_APPROVED: 'Uma regra customizada precisa da aprovação do gestor.',
    DOUBLE_NOT_APPLICABLE_TO_THIS_RULE:
      'Prazo em dobro não permitido automaticamente para esta regra.',
    NATURE_MISMATCH_RULE:
      'A natureza informada não corresponde à regra. Selecione uma regra adequada ou cadastre uma versão específica.',
    ANCHOR_EVIDENCE_REQUIRED: 'Informe a evidência da data que inicia a contagem.',
    INVALID_RULE_QUANTITY: 'A quantidade definida na regra não é válida.',
    HEARING_DEADLINE_DATETIME_REQUIRED:
      'Informe data e hora da audiência ou do ato fixado judicialmente.',
    DOUBLE_REQUIRES_FACTUAL_JUSTIFICATION: 'Fundamente a aplicação do prazo em dobro.',
  })[s] ?? s;
export const encodeBody = (v: unknown) => JSON.stringify(v);
export async function jsonRequest(path: string, method = 'GET', body?: unknown) {
  const response = await apiFetch(path, { method, ...(body ? { body: encodeBody(body) } : {}) });
  const data = await response.json().catch(() => ({ error: 'FALHA_DE_COMUNICACAO' }));
  if (!response.ok)
    throw new Error(
      errorText(
        data.message === 'CALENDAR_BUSY' ? 'CALENDAR_BUSY' : (data.error ?? 'ERRO_NA_REQUISICAO'),
      ),
    );
  return data;
}
