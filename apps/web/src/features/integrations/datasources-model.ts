/** Tipos e constantes da tela de fontes de dados, extraídos do componente (R3). */

export type SourceForm = {
  code: string;
  name: string;
  type: string;
  description: string;
  environment: string;
  status: string;
  priority: number | string;
  baseUrl: string;
  authType: string;
  timeoutMs: number | string;
  retryCount: number | string;
  backoffMs: number | string;
  rateLimitPerMinute: number | string;
  rateLimitPerHour: number | string;
  rateLimitPerDay: number | string;
  syncMode: string;
  syncIntervalMinutes: number | string;
  lookbackDays: number | string;
  pageSize: number | string;
  headersText: string;
  settingsText: string;
};
export const blank: SourceForm = {
  code: '',
  name: '',
  type: 'REST_API',
  description: '',
  environment: 'PRODUCTION',
  status: 'INACTIVE',
  priority: 100,
  baseUrl: '',
  authType: 'NONE',
  timeoutMs: 30000,
  retryCount: 3,
  backoffMs: 2000,
  rateLimitPerMinute: '',
  rateLimitPerHour: '',
  rateLimitPerDay: '',
  syncMode: 'MANUAL',
  syncIntervalMinutes: '',
  lookbackDays: 30,
  pageSize: 100,
  headersText: '{}',
  settingsText: '{}',
};
export const num = (v: number | string) => (v === '' ? undefined : Number(v));
