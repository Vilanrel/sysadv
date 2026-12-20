/** Tipos e helpers da tela de modelos, extraídos do componente (R3). */

export type TemplateSummary = {
  id: string;
  name: string;
  category: string;
  version: number;
  updatedAt: string;
  context: 'PROCESS' | 'GENERAL';
};
export type TemplateForm = {
  id?: string;
  version: number;
  name: string;
  category: string;
  description: string;
  context: 'PROCESS' | 'GENERAL';
  content: string;
  header: string;
  footer: string;
};
export type TemplateBlock = {
  id: string;
  name: string;
  content: string;
  scope: 'GENERIC' | 'EXCLUSIVE';
  recommended: boolean;
};
export type ProcessSummary = {
  id: string;
  npu: string;
  claimant?: string | null;
  defendant?: string | null;
};
export type Preview = { text: string; unresolved: string[]; templateVersion: number };
export type HistoryItem = {
  id: string;
  version: number;
  createdAt: string;
  snapshot: Partial<TemplateForm>;
};
export const blank: TemplateForm = {
  version: 0,
  name: '',
  category: 'Peticoes',
  description: '',
  context: 'PROCESS',
  content: '',
  header: '',
  footer: '',
};
export const variables = [
  ['processo.numero', 'Numero do processo'],
  ['processo.autor', 'Parte autora'],
  ['processo.reu', 'Parte re'],
  ['processo.tribunal', 'Tribunal'],
  ['processo.orgao', 'Orgao julgador'],
  ['processo.advogado', 'Advogado'],
  ['processo.fase', 'Fase'],
  ['usuario.nome', 'Usuario'],
  ['data.atual', 'Data de hoje'],
] as const;
export const errorLabels: Record<string, string> = {
  INVALID_INPUT: 'Verifique os campos obrigatorios e os limites de tamanho.',
  VERSION_CONFLICT: 'Este modelo foi alterado em outra sessao. Recarregue antes de salvar.',
  MISSING_VARIABLES: 'Ha variaveis sem valor. Revise o cadastro do processo ou o texto do modelo.',
  INVALID_DOCX: 'O arquivo DOCX nao foi reconhecido.',
  FILE_TOO_LARGE: 'Arquivo maior que 5 MB.',
  PROCESS_NOT_FOUND: 'Processo nao localizado na organizacao.',
  FORBIDDEN: 'Sem permissao para esta operacao.',
};
export async function readError(response: Response) {
  const data = await response.json().catch(() => ({}));
  return {
    message: errorLabels[data.error] || String(data.error || `Falha HTTP ${response.status}`),
    fields: data.unresolved as string[] | undefined,
  };
}
export function makePayload(form: TemplateForm) {
  return {
    name: form.name.trim(),
    category: form.category.trim() || 'Geral',
    context: form.context,
    description: form.description,
    content: form.content,
    header: form.header,
    footer: form.footer,
  };
}
export function saveBlob(bytes: Blob, fileName: string) {
  const url = URL.createObjectURL(bytes);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
