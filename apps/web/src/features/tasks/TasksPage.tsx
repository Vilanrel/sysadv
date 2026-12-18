import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';
import { TableSkeleton } from '../../components/ui';
import {
  useAssignees,
  useDebouncedValue,
  usePeopleOptions,
  useProcessOptions,
} from '../../app/hooks';

type Status = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CANCELLED';
type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
type Checklist = { id: string; title: string; completed: boolean; required: boolean };
type Task = {
  id: string;
  title: string;
  description?: string | null;
  status: Status;
  priority: Priority;
  dueAt?: string | null;
  assignedToId?: string | null;
  assignedTo?: { id: string; name: string } | null;
  process?: { id: string; npu: string } | null;
  processId?: string | null;
  personId?: string | null;
  checklist: Checklist[];
};
const STATUS: Record<Status, string> = {
  TODO: 'A fazer',
  IN_PROGRESS: 'Em andamento',
  REVIEW: 'Em revisão',
  DONE: 'Concluída',
  CANCELLED: 'Cancelada',
};
const PRIORITY: Record<Priority, string> = {
  LOW: 'Baixa',
  NORMAL: 'Normal',
  HIGH: 'Alta',
  URGENT: 'Urgente',
};
const blank = {
  title: '',
  description: '',
  priority: 'NORMAL' as Priority,
  dueAt: '',
  assignedToId: '',
  processId: '',
  personId: '',
};
export function TasksPage() {
  const { has, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const filter = params.get('filter') ?? 'open';
  const assignee = params.get('assignedToId') ?? '';
  const [items, setItems] = useState<Task[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [draft, setDraft] = useState(blank);
  // Listas de apoio em cache compartilhado (antes: 3 requisições completas a cada abertura da tela).
  const processes = useProcessOptions(has('process.read')).data ?? [];
  const people = usePeopleOptions('', has('person.read')).data ?? [];
  const users = useAssignees().data ?? [];
  const [selected, setSelected] = useState<Task | null>(null);
  const [checkTitle, setCheckTitle] = useState('');
  const [q, setQ] = useState('');
  const term = useDebouncedValue(q.trim(), 300);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const setFilter = (value: string) => {
    const next = new URLSearchParams(params);
    next.set('filter', value);
    setParams(next);
  };
  const load = useCallback(async () => {
    try {
      const qParams = new URLSearchParams();
      if (filter !== 'all') qParams.set('filter', filter);
      if (assignee) qParams.set('assignedToId', assignee);
      if (status) qParams.set('status', status);
      if (term) qParams.set('q', term);
      setLoading(true);
      const r = await apiFetch(`/tasks?${qParams}`);
      if (!r.ok) throw new Error('LIST_FAILED');
      const data = await r.json();
      setItems(data.items);
      setTotal(data.total);
    } catch {
      setError('Não foi possível carregar as tarefas.');
    } finally {
      setLoading(false);
    }
  }, [filter, assignee, status, term]);
  useEffect(() => {
    void load();
  }, [load]);
  const overdue = useMemo(() => {
    const now = Date.now();
    return items.filter(
      (t) => t.dueAt && Date.parse(t.dueAt) < now && !['DONE', 'CANCELLED'].includes(t.status),
    ).length;
  }, [items]);
  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy('create');
    try {
      const payload = {
        ...draft,
        dueAt: draft.dueAt ? new Date(draft.dueAt).toISOString() : null,
        assignedToId: draft.assignedToId || null,
        processId: draft.processId || null,
        personId: draft.personId || null,
      };
      const r = await apiFetch('/tasks', { method: 'POST', body: JSON.stringify(payload) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'ERROR');
      setDraft(blank);
      setNewOpen(false);
      setNotice('Tarefa registrada.');
      await load();
    } catch (e) {
      setError(`Falha ao salvar tarefa: ${e instanceof Error ? e.message : 'ERROR'}`);
    } finally {
      setBusy(null);
    }
  }
  async function editTask(id: string, payload: Record<string, unknown>) {
    setBusy(id);
    setError('');
    try {
      const r = await apiFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'ERROR');
      await load();
      if (selected?.id === id) {
        const latest = await apiFetch(`/tasks/${id}`);
        if (latest.ok) setSelected(await latest.json());
      }
      setNotice('Tarefa atualizada.');
    } catch (e) {
      setError(
        e instanceof Error && e.message === 'CHECKLIST_INCOMPLETE'
          ? 'Conclua os itens obrigatórios do checklist.'
          : `Não foi possível atualizar: ${e instanceof Error ? e.message : 'ERROR'}`,
      );
    } finally {
      setBusy(null);
    }
  }
  async function openTask(id: string) {
    const r = await apiFetch(`/tasks/${id}`);
    if (r.ok) {
      setSelected(await r.json());
      setCheckTitle('');
    }
  }
  async function addChecklist(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !checkTitle.trim()) return;
    setBusy(selected.id);
    try {
      const r = await apiFetch(`/tasks/${selected.id}/checklist`, {
        method: 'POST',
        body: JSON.stringify({ title: checkTitle, required: true }),
      });
      if (!r.ok) throw new Error((await r.json()).error ?? 'ERROR');
      await openTask(selected.id);
      setNotice('Item incluído.');
    } catch (e) {
      setError(`Falha ao adicionar item: ${e instanceof Error ? e.message : 'ERROR'}`);
    } finally {
      setBusy(null);
    }
  }
  async function toggleChecklist(item: Checklist) {
    if (!selected) return;
    setBusy(selected.id);
    try {
      const r = await apiFetch(`/tasks/${selected.id}/checklist/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !item.completed }),
      });
      if (!r.ok) throw new Error((await r.json()).error ?? 'ERROR');
      await openTask(selected.id);
      await load();
    } catch (e) {
      setError(`Não foi possível alterar checklist: ${e instanceof Error ? e.message : 'ERROR'}`);
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Gestão operacional · RF-TAR</span>
          <h1>Tarefas e produtividade</h1>
          <p>Responsáveis, vencimentos, checklists e status com registro de alterações.</p>
        </div>
        <div className="actions">
          <Link className="ghost link-button" to="/kanban">
            Quadro Kanban
          </Link>
          {has('task.write') && (
            <button className="primary" onClick={() => setNewOpen((v) => !v)}>
              + Nova tarefa
            </button>
          )}
        </div>
      </div>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <p className="notice-success" role="status">
          {notice}
        </p>
      )}
      <div className="ops-mini-stats">
        <span>
          <strong>{total}</strong> tarefa(s) no filtro
        </span>
        <span>
          <strong>{overdue}</strong> vencida(s) nesta página
        </span>
        <span>
          Meus itens: <strong>{user?.name}</strong>
        </span>
      </div>
      {newOpen && (
        <section className="panel">
          <div className="panel-head">
            <h2>Cadastrar tarefa</h2>
            <button className="ghost" onClick={() => setNewOpen(false)}>
              Fechar
            </button>
          </div>
          <form className="entity-form" onSubmit={(e) => void create(e)}>
            <label className="span-full">
              Título *
              <input
                required
                minLength={2}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Prioridade
              <select
                value={draft.priority}
                onChange={(e) => setDraft({ ...draft, priority: e.target.value as Priority })}
              >
                {Object.entries(PRIORITY).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Prazo previsto
              <input
                type="datetime-local"
                value={draft.dueAt}
                onChange={(e) => setDraft({ ...draft, dueAt: e.target.value })}
              />
            </label>
            <label>
              Responsável
              <select
                value={draft.assignedToId}
                onChange={(e) => setDraft({ ...draft, assignedToId: e.target.value })}
              >
                <option value="">Não atribuído</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Processo
              <select
                value={draft.processId}
                onChange={(e) => setDraft({ ...draft, processId: e.target.value })}
              >
                <option value="">Sem vínculo</option>
                {processes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.npu}
                  </option>
                ))}
              </select>
            </label>
            {has('person.read') && (
              <label>
                Pessoa
                <select
                  value={draft.personId}
                  onChange={(e) => setDraft({ ...draft, personId: e.target.value })}
                >
                  <option value="">Sem vínculo</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="span-full">
              Descrição
              <textarea
                rows={3}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </label>
            <button type="submit" className="primary" disabled={busy === 'create'}>
              Salvar tarefa
            </button>
          </form>
        </section>
      )}
      <section className="panel">
        <div className="entity-filters">
          <label>
            Pesquisar
            <input
              type="search"
              placeholder="Título"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <label>
            Visão
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="open">Em aberto</option>
              <option value="overdue">Atrasadas</option>
              <option value="dueSoon">Próximos 7 dias</option>
              <option value="all">Todas</option>
            </select>
          </label>
          <label>
            Responsável
            <select
              value={assignee}
              onChange={(e) => {
                const next = new URLSearchParams(params);
                if (e.target.value) next.set('assignedToId', e.target.value);
                else next.delete('assignedToId');
                setParams(next);
              }}
            >
              <option value="">Equipe inteira</option>
              <option value="me">Minhas tarefas</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                if (e.target.value) setFilter('all');
              }}
            >
              <option value="">Todos</option>
              {Object.entries(STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Tarefa</th>
                <th scope="col">Responsável</th>
                <th scope="col">Prioridade</th>
                <th scope="col">Prazo</th>
                <th scope="col">Checklist</th>
                <th scope="col">Status</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <TableSkeleton columns={7} />
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty">
                    Nenhuma tarefa para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                items.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <button className="link-action" onClick={() => void openTask(t.id)}>
                        {t.title}
                      </button>
                      {t.process && (
                        <div className="muted compact-meta">
                          <Link to={`/processes/${t.process.id}`}>{t.process.npu}</Link>
                        </div>
                      )}
                    </td>
                    <td>{t.assignedTo?.name || 'Não atribuído'}</td>
                    <td>
                      <span className={`priority-chip priority-${t.priority.toLowerCase()}`}>
                        {PRIORITY[t.priority]}
                      </span>
                    </td>
                    <td>
                      {t.dueAt ? (
                        <span
                          className={
                            new Date(t.dueAt) < new Date() && t.status !== 'DONE'
                              ? 'text-danger'
                              : ''
                          }
                        >
                          {new Date(t.dueAt).toLocaleString('pt-BR')}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {t.checklist.filter((c) => c.completed).length}/{t.checklist.length}
                    </td>
                    <td>
                      <span className="status-pill">{STATUS[t.status]}</span>
                    </td>
                    <td>
                      {has('task.write') ? (
                        <select
                          aria-label={`Alterar status de ${t.title}`}
                          value={t.status}
                          disabled={busy === t.id}
                          onChange={(e) => void editTask(t.id, { status: e.target.value })}
                        >
                          {Object.entries(STATUS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <button className="ghost" onClick={() => void openTask(t.id)}>
                          Consultar
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
      {selected && (
        <section className="panel task-detail">
          <div className="panel-head">
            <div>
              <span className="eyebrow">Checklist e histórico operacional</span>
              <h2>{selected.title}</h2>
            </div>
            <button className="ghost" onClick={() => setSelected(null)}>
              Fechar
            </button>
          </div>
          <p>{selected.description || 'Sem descrição complementar.'}</p>
          <div className="task-checklist">
            {selected.checklist.map((item) => (
              <label key={item.id} className="check-row">
                <input
                  type="checkbox"
                  checked={item.completed}
                  disabled={!has('task.write') || busy === selected.id}
                  onChange={() => void toggleChecklist(item)}
                />
                <span>{item.title}</span>
                {item.required && <small>Obrigatório</small>}
              </label>
            ))}
            {selected.checklist.length === 0 && (
              <p className="muted">Adicione etapas à tarefa para acompanhar sua execução.</p>
            )}
          </div>
          {has('task.write') && (
            <form className="inline-entry" onSubmit={(e) => void addChecklist(e)}>
              <input
                placeholder="Nova etapa obrigatória"
                value={checkTitle}
                onChange={(e) => setCheckTitle(e.target.value)}
                required
              />
              <button className="ghost" type="submit" disabled={busy === selected.id}>
                + Adicionar etapa
              </button>
            </form>
          )}
        </section>
      )}
    </>
  );
}
