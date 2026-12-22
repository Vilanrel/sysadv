import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';
import { useDebouncedValue, useProcessOptions } from '../../app/hooks';
import { useFeedback } from '../../components/feedback';
import { Person, Form, empty, kinds, linkRoles, fields, msg } from './people-model';
import { PeopleDetailSection } from './PeopleDetailSection';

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
        <PeopleDetailSection
          selected={selected}
          formOpen={formOpen}
          setFormOpen={setFormOpen}
          draft={draft}
          setDraft={setDraft}
          advanced={advanced}
          setAdvanced={setAdvanced}
          busy={busy}
          canUpdate={has('person.update')}
          canReadProcesses={has('process.read')}
          processes={processes}
          processId={processId}
          setProcessId={setProcessId}
          linkRole={linkRole}
          setLinkRole={setLinkRole}
          onSave={(e) => void save(e)}
          onChangeActive={() => void changeActive()}
          onAddProcessLink={() => void addProcessLink()}
          onRemoveProcessLink={(id) => void removeProcessLink(id)}
        />
      </div>
    </>
  );
}
