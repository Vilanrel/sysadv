import { apiFetch } from '../auth/api';

/** Tipos e helpers da tela de integrações judiciais, extraídos do componente (R3). */

export type Source = {
  code: string;
  name: string;
  capability: string;
  documented: boolean;
  requiresCredential: boolean;
  operationalAdapter: boolean;
  legalNote: string;
  documentation: string;
};
export type Connection = {
  id: string;
  sourceCode: string;
  environment: string;
  status: string;
  purpose: string;
  tribunal: string | null;
  contractHash?: string | null;
  legalBasis?: string | null;
  config?: Record<string, unknown>;
};
export type Job = {
  jobId: string;
  status: string;
  completeness: string;
  received: number;
  inserted: number;
  updated: number;
  duplicates: number;
  unlinked: number;
  nextPage: number;
  error?: string;
  createdAt: string;
  source: string;
};
export type Triage = {
  id: string;
  npu: string;
  tribunal: string | null;
  title: string | null;
  updatedAt: string;
};
export const defaultConfig = {
  itemsPath: 'items',
  totalPath: 'totalPages',
  fieldMapping: {
    externalId: 'hash',
    npu: 'numeroProcesso',
    content: 'texto',
    tribunal: 'siglaTribunal',
    availableOn: 'dataDisponibilizacao',
    publishedOn: 'dataPublicacao',
    actType: 'tipoComunicacao',
  },
};
export const currentDay = () => new Date().toLocaleDateString('sv-SE');
export async function apiData(path: string, init?: RequestInit) {
  const response = await apiFetch(path, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}
