import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';
import { useDebouncedValue, useProcessOptions } from '../../app/hooks';
import { useFeedback } from '../../components/feedback';

type Person = {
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
type Form = {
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
const empty: Form = {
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
const kinds = [
  { id: 'CLIENT', name: 'Cliente' },
  { id: 'CLAIMANT', name: 'Reclamante' },
  { id: 'DEFENDANT', name: 'Reclamado' },
  { id: 'LAWYER', name: 'Advogado' },
  { id: 'SUPPLIER', name: 'Fornecedor' },
  { id: 'CORRESPONDENT', name: 'Correspondente jurídico' },
  { id: 'CONTACT', name: 'Contato' },
  { id: 'OTHER', name: 'Outro' },
] as const;
const linkRoles = [
  { id: 'CLAIMANT', label: 'Autor / reclamante' },
  { id: 'DEFENDANT', label: 'Réu / reclamado' },
  { id: 'LAWYER', label: 'Advogado' },
  { id: 'INTERESTED', label: 'Interessado' },
  { id: 'OTHER', label: 'Outro' },
];
const fields = (p: Person): Form => ({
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
const msg = (code: string) =>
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

export function PeoplePage() {
  const { has } = useAuth();
  const [items, setItems] = useState<Person[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [inactive, setInactive] = useState(false);
  const [selected, setSelected] = useState<Person | null>(null);
  const [draft, setDraft] = useState<Form>(empty);
  const [formOpen, setFormOpen] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const processes = useProcessOptions(has('process.read')).data ?? [];
  const { confirm } = useFeedback();
  const term = useDebouncedValue(q.trim(), 300);
  const [loadingList, setLoadingList] = useState(true);
  const [processId, setProcessId] = useState('');
  const [linkRole, setLinkRole] = useState('CLAIMANT');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), active: String(!inactive) });
    if (term) params.set('q', term);
    if (role) params.set('role', role);
    setLoadingList(true);
    try {
      const r = await apiFetch(`/people?${params}`);
      if (!r.ok) throw new Error('LIST_FAILED');
      const data = await r.json();
      setItems(data.items);
      setTotal(data.total);
    } catch {
      setError('Falha ao consultar pessoas. Confira sua conexão e permissões.');
    } finally {
      setLoadingList(false);
    }
  }, [page, term, role, inactive]);
  useEffect(() => {
    void load();
  }, [load]);
  async function view(item: Person) {
    setError('');
    setNotice('');
    const r = await apiFetch(`/people/${item.id}`);
    if (r.ok) {
      const info = (await r.json()) as Person;
      setSelected(info);
      setDraft(fields(info));
      setFormOpen(false);
    } else setError('Não foi possível carregar os detalhes.');
  }
  function create() {
    setSelected(null);
    setDraft({ ...empty, roles: ['CLIENT'] });
    setFormOpen(true);
    setError('');
    setNotice('');
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const url = selected ? `/people/${selected.id}` : '/people';
      const r = await apiFetch(url, {
        method: selected ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...draft, taxId: draft.taxId || null, email: draft.email || null }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'SAVE_FAILED');
      setNotice(selected ? 'Cadastro atualizado.' : 'Pessoa cadastrada.');
      setSelected(data);
      setFormOpen(false);
      await load();
    } catch (e) {
      setError(msg(e instanceof Error ? e.message : 'ERROR'));
    } finally {
      setBusy(false);
    }
  }
  async function changeActive() {
    if (!selected) return;
    if (
      selected.active &&
      !(await confirm({
        title: `Inativar ${selected.name}?`,
        message:
          'Os vínculos com processos serão preservados e o cadastro pode ser reativado depois.',
        confirmLabel: 'Inativar',
        tone: 'danger',
      }))
    )
      return;
    setBusy(true);
    setError('');
    try {
      const r = await apiFetch(`/people/${selected.id}`, {
        method: selected.active ? 'DELETE' : 'PATCH',
        ...(selected.active ? {} : { body: JSON.stringify({ active: true }) }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'ERROR');
      setSelected({ ...selected, active: !selected.active });
      setNotice(selected.active ? 'Pessoa inativada.' : 'Pessoa reativada.');
      await load();
    } catch (e) {
      setError(msg(e instanceof Error ? e.message : 'ERROR'));
    } finally {
      setBusy(false);
    }
  }
  async function addProcessLink() {
    if (!selected || !processId) return;
    setBusy(true);
    setError('');
    try {
      const r = await apiFetch(`/people/${selected.id}/process-links`, {
        method: 'POST',
        body: JSON.stringify({ processId, role: linkRole }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'ERROR');
      setProcessId('');
      await view(selected);
      setNotice('Vínculo processual registrado.');
    } catch (e) {
      setError(msg(e instanceof Error ? e.message : 'ERROR'));
    } finally {
      setBusy(false);
    }
  }
  async function removeProcessLink(linkId: string) {
    if (!selected) return;
    setBusy(true);
    const r = await apiFetch(`/people/${selected.id}/process-links/${linkId}`, {
      method: 'DELETE',
    });
    if (r.ok) {
      await view(selected);
      setNotice('Vínculo removido com auditoria.');
    } else setError('Não foi possível desfazer o vínculo.');
    setBusy(false);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Cadastro único · RF-PES</span>
          <h1>Pessoas e clientes</h1>
          <p>Registre clientes, partes, advogados e contatos sem duplicar seus documentos.</p>
        </div>
        {has('person.create') && (
          <button className="primary" onClick={create}>
            + Nova pessoa
          </button>
        )}
      </div>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="notice-success" role="status">
          {notice}
        </div>
      )}
      <div className="entity-layout">
        <section className="panel entity-list">
          <div className="entity-filters">
            <label>
              Pesquisar
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Nome, CPF/CNPJ ou e-mail"
              />
            </label>
            <label>
              Papel
              <select
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Todos</option>
                {kinds.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Situação
              <select
                value={inactive ? 'inactive' : 'active'}
                onChange={(e) => {
                  setInactive(e.target.value === 'inactive');
                  setPage(1);
                }}
              >
                <option value="active">Ativos</option>
                <option value="inactive">Inativos</option>
              </select>
            </label>
          </div>
          <div className="entity-counter" aria-live="polite">
            {loadingList ? 'Carregando…' : `${total} cadastro(s) encontrado(s)`}
          </div>
          <div className="entity-rows">
            {items.length === 0 ? (
              <p className="muted">Nenhuma pessoa encontrada.</p>
            ) : (
              items.map((p) => (
                <button
                  className={`entity-row ${selected?.id === p.id ? 'selected' : ''}`}
                  key={p.id}
                  onClick={() => void view(p)}
                >
                  <span className="avatar-circle" aria-hidden="true">
                    {p.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="entity-row-name">
                    <strong>{p.name}</strong>
                    <small>
                      {p.taxId || p.email || 'Sem documento informado'} ·{' '}
                      {p.roles.map((r) => kinds.find((k) => k.id === r)?.name || r).join(', ')}
                    </small>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
              ))
            )}
          </div>
          <div className="entity-pagination">
            <button className="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Anterior
            </button>
            <span>Página {page}</span>
            <button
              className="ghost"
              disabled={page * 50 >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Próxima
            </button>
          </div>
        </section>
        <section className="panel entity-detail" aria-label="Cadastro de pessoa">
          {!selected && !formOpen ? (
            <div className="empty-detail">
              <span aria-hidden="true">⚖</span>
              <h2>Cadastro de pessoas</h2>
              <p>
                Selecione uma pessoa para conferir os dados e vínculos, ou cadastre um novo cliente.
              </p>
            </div>
          ) : (
            <>
              <div className="panel-head">
                <div>
                  <span className="eyebrow">
                    {selected
                      ? selected.active
                        ? 'Cadastro ativo'
                        : 'Cadastro inativo'
                      : 'Novo cadastro'}
                  </span>
                  <h2>{selected?.name ?? 'Adicionar pessoa'}</h2>
                </div>
                <div className="actions">
                  {selected && !formOpen && has('person.update') && (
                    <button className="ghost" onClick={() => setFormOpen(true)}>
                      Editar
                    </button>
                  )}
                  {selected && has('person.update') && (
                    <button className="ghost" disabled={busy} onClick={() => void changeActive()}>
                      {selected.active ? 'Inativar' : 'Reativar'}
                    </button>
                  )}
                  {formOpen && (
                    <button className="ghost" onClick={() => setFormOpen(false)}>
                      Fechar
                    </button>
                  )}
                </div>
              </div>
              {formOpen ? (
                <form onSubmit={(e) => void save(e)} className="entity-form">
                  <label className="span-full">
                    Nome / Razão social *
                    <input
                      required
                      minLength={2}
                      maxLength={180}
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    />
                  </label>
                  <label>
                    Tipo de pessoa
                    <select
                      value={draft.kind}
                      onChange={(e) =>
                        setDraft({ ...draft, kind: e.target.value as Form['kind'], taxId: '' })
                      }
                    >
                      <option value="INDIVIDUAL">Pessoa física</option>
                      <option value="ORGANIZATION">Pessoa jurídica</option>
                    </select>
                  </label>
                  <label>
                    CPF / CNPJ
                    <input
                      inputMode="numeric"
                      placeholder={
                        draft.kind === 'INDIVIDUAL' ? '000.000.000-00' : '00.000.000/0000-00'
                      }
                      value={draft.taxId}
                      onChange={(e) => setDraft({ ...draft, taxId: e.target.value })}
                    />
                  </label>
                  <label>
                    E-mail
                    <input
                      type="email"
                      value={draft.email}
                      onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    />
                  </label>
                  <label>
                    Telefone
                    <input
                      type="tel"
                      value={draft.phone}
                      onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    />
                  </label>
                  <fieldset className="span-full entity-roles">
                    <legend>Papéis no escritório</legend>
                    {kinds.map((k) => (
                      <label key={k.id}>
                        <input
                          type="checkbox"
                          checked={draft.roles.includes(k.id)}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              roles: e.target.checked
                                ? [...draft.roles, k.id]
                                : draft.roles.filter((r) => r !== k.id),
                            })
                          }
                        />
                        {k.name}
                      </label>
                    ))}
                  </fieldset>
                  <div className="span-full">
                    <button
                      className="ghost"
                      type="button"
                      aria-expanded={advanced}
                      onClick={() => setAdvanced((a) => !a)}
                    >
                      {advanced ? 'Ocultar' : 'Exibir'} endereço e dados adicionais
                    </button>
                  </div>
                  {advanced && (
                    <>
                      <label className="span-full">
                        Endereço
                        <input
                          value={draft.street}
                          onChange={(e) => setDraft({ ...draft, street: e.target.value })}
                        />
                      </label>
                      <label>
                        Número
                        <input
                          value={draft.streetNumber}
                          onChange={(e) => setDraft({ ...draft, streetNumber: e.target.value })}
                        />
                      </label>
                      <label>
                        Complemento
                        <input
                          value={draft.complement}
                          onChange={(e) => setDraft({ ...draft, complement: e.target.value })}
                        />
                      </label>
                      <label>
                        Bairro
                        <input
                          value={draft.district}
                          onChange={(e) => setDraft({ ...draft, district: e.target.value })}
                        />
                      </label>
                      <label>
                        Cidade
                        <input
                          value={draft.city}
                          onChange={(e) => setDraft({ ...draft, city: e.target.value })}
                        />
                      </label>
                      <label>
                        UF
                        <input
                          maxLength={2}
                          value={draft.state}
                          onChange={(e) =>
                            setDraft({ ...draft, state: e.target.value.toUpperCase() })
                          }
                        />
                      </label>
                      <label>
                        CEP
                        <input
                          value={draft.zipCode}
                          onChange={(e) => setDraft({ ...draft, zipCode: e.target.value })}
                        />
                      </label>
                      <label className="span-full">
                        Observações
                        <textarea
                          rows={3}
                          value={draft.notes}
                          onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                        />
                      </label>
                    </>
                  )}
                  <div className="span-full actions">
                    <button className="primary" type="submit" disabled={busy}>
                      {busy ? 'Salvando...' : 'Salvar cadastro'}
                    </button>
                    <button className="ghost" type="button" onClick={() => setFormOpen(false)}>
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : (
                selected && (
                  <>
                    <div className="detail-grid">
                      <div>
                        <span>Tipo</span>
                        <strong>
                          {selected.kind === 'INDIVIDUAL' ? 'Pessoa física' : 'Pessoa jurídica'}
                        </strong>
                      </div>
                      <div>
                        <span>CPF/CNPJ</span>
                        <strong>{selected.taxId || '—'}</strong>
                      </div>
                      <div>
                        <span>E-mail</span>
                        <strong>{selected.email || '—'}</strong>
                      </div>
                      <div>
                        <span>Telefone</span>
                        <strong>{selected.phone || '—'}</strong>
                      </div>
                      <div>
                        <span>Papéis</span>
                        <strong>{selected.roles.join(' · ') || '—'}</strong>
                      </div>
                      <div>
                        <span>Cidade/UF</span>
                        <strong>
                          {[selected.city, selected.state].filter(Boolean).join('/') || '—'}
                        </strong>
                      </div>
                    </div>
                    <h3 className="entity-section-title">Vínculos processuais</h3>
                    {!selected.processLinks?.length ? (
                      <p className="muted">Nenhum processo relacionado.</p>
                    ) : (
                      <div className="entity-links">
                        {selected.processLinks.map((link) => (
                          <div key={link.id}>
                            <Link to={`/processes/${link.process.id}`}>{link.process.npu}</Link>
                            <span>
                              {linkRoles.find((x) => x.id === link.role)?.label || link.role}
                            </span>
                            {has('person.update') && (
                              <button
                                className="ghost"
                                disabled={busy}
                                onClick={() => void removeProcessLink(link.id)}
                              >
                                Desvincular
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {has('person.update') && has('process.read') && (
                      <div className="entity-link-form">
                        <label>
                          Processo
                          <select value={processId} onChange={(e) => setProcessId(e.target.value)}>
                            <option value="">Selecione um processo</option>
                            {processes.map((proc) => (
                              <option key={proc.id} value={proc.id}>
                                {proc.npu}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Papel
                          <select value={linkRole} onChange={(e) => setLinkRole(e.target.value)}>
                            {linkRoles.map((x) => (
                              <option key={x.id} value={x.id}>
                                {x.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          className="ghost"
                          disabled={!processId || busy}
                          onClick={() => void addProcessLink()}
                        >
                          + Vincular
                        </button>
                      </div>
                    )}
                  </>
                )
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
