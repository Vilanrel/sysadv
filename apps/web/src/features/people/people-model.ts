/** Tipos e helpers da tela de pessoas, extraídos do componente (R3). */

export type Person = {
  id: string;
  name: string;
  kind: 'INDIVIDUAL' | 'ORGANIZATION';
  taxId: string | null;
  email: string | null;
  phone: string | null;
  roles: string[];
  street: string | null;
  streetNumber: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  notes: string | null;
  active: boolean;
  processLinks?: { id: string; role: string; process: { id: string; npu: string } }[];
};
export type Form = {
  name: string;
  kind: 'INDIVIDUAL' | 'ORGANIZATION';
  taxId: string;
  email: string;
  phone: string;
  roles: string[];
  street: string;
  streetNumber: string;
  complement: string;
  district: string;
  city: string;
  state: string;
  zipCode: string;
  notes: string;
};
export const empty: Form = {
  name: '',
  kind: 'INDIVIDUAL',
  taxId: '',
  email: '',
  phone: '',
  roles: ['CLIENT'],
  street: '',
  streetNumber: '',
  complement: '',
  district: '',
  city: '',
  state: '',
  zipCode: '',
  notes: '',
};
export const kinds = [
  { id: 'CLIENT', name: 'Cliente' },
  { id: 'CLAIMANT', name: 'Reclamante' },
  { id: 'DEFENDANT', name: 'Reclamado' },
  { id: 'LAWYER', name: 'Advogado' },
  { id: 'SUPPLIER', name: 'Fornecedor' },
  { id: 'CORRESPONDENT', name: 'Correspondente jurídico' },
  { id: 'CONTACT', name: 'Contato' },
  { id: 'OTHER', name: 'Outro' },
] as const;
export const linkRoles = [
  { id: 'CLAIMANT', label: 'Autor / reclamante' },
  { id: 'DEFENDANT', label: 'Réu / reclamado' },
  { id: 'LAWYER', label: 'Advogado' },
  { id: 'INTERESTED', label: 'Interessado' },
  { id: 'OTHER', label: 'Outro' },
];
export const fields = (p: Person): Form => ({
  name: p.name,
  kind: p.kind,
  taxId: p.taxId ?? '',
  email: p.email ?? '',
  phone: p.phone ?? '',
  roles: p.roles,
  street: p.street ?? '',
  streetNumber: p.streetNumber ?? '',
  complement: p.complement ?? '',
  district: p.district ?? '',
  city: p.city ?? '',
  state: p.state ?? '',
  zipCode: p.zipCode ?? '',
  notes: p.notes ?? '',
});
export const msg = (code: string) =>
  (
    ({
      DUPLICATE_TAX_ID: 'Já existe uma pessoa com esse CPF/CNPJ neste escritório.',
      INVALID_TAX_ID: 'CPF ou CNPJ inválido.',
      INVALID_TAX_ID_FOR_KIND: 'O documento não corresponde ao tipo de pessoa.',
      INVALID_EMAIL: 'Informe um e-mail válido.',
      INVALID_NAME: 'Informe o nome completo.',
      INVALID_ROLE: 'Selecione um papel válido.',
      NOT_FOUND: 'Pessoa ou processo não encontrado.',
    }) as Record<string, string>
  )[code] ?? `Não foi possível concluir a operação (${code}).`;
