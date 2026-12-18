import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  OfficeBlank,
  OfficeHeading,
  OfficeNotice,
  OfficeStatus,
  SearchFilter,
  Selection,
  PersonLookup,
  day,
  localDateTime,
  officeRequest,
  readableError,
  useOfficeList,
  useOfficeReferences,
} from './OfficeShared';

type Intake = {
  id: string;
  subject: string;
  status: string;
  channel: string;
  description: string | null;
  occurredAt: string;
  nextContactAt: string | null;
  clientId: string | null;
  processId: string | null;
  responsibleId: string | null;
  client?: { name: string };
  process?: { npu: string };
};
const channels = [
  ['PHONE', 'Telefone'],
  ['EMAIL', 'E-mail'],
  ['WHATSAPP', 'WhatsApp'],
  ['IN_PERSON', 'Presencial'],
  ['VIDEO', 'Videoconferência'],
  ['OTHER', 'Outro'],
];
const statuses = [
  ['NEW', 'Novo'],
  ['IN_PROGRESS', 'Em andamento'],
  ['WAITING_CLIENT', 'Aguardando cliente'],
  ['CONVERTED', 'Convertido em processo'],
  ['CLOSED', 'Encerrado'],
];
const fresh = {
  subject: '',
  status: 'NEW',
  channel: 'PHONE',
  clientId: '',
  processId: '',
  responsibleId: '',
  occurredAt: '',
  nextContactAt: '',
  description: '',
};
export function IntakesPage() {
  const { has } = useAuth();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Intake | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...fresh });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [summary, setSummary] = useState<{
    overdue: number;
    upcoming: number;
    unscheduled: number;
    converted: number;
  } | null>(null);
  const refs = useOfficeReferences();
  const list = useOfficeList<Intake>(
    `/intakes?page=${page}&q=${encodeURIComponent(q)}&status=${status}&followUp=${followUp}`,
  );
  useEffect(() => {
    let mounted = true;
    void officeRequest<{
      overdue: number;
      upcoming: number;
      unscheduled: number;
      converted: number;
    }>('/intakes/summary')
      .then((v) => {
        if (mounted) setSummary(v);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [list.data.total, followUp, status]);
  function create() {
    setEditing(null);
    setForm({ ...fresh });
    setOpen(true);
    setError('');
  }
  function edit(row: Intake) {
    setEditing(row);
    setForm({
      subject: row.subject,
      status: row.status,
      channel: row.channel,
      clientId: row.clientId || '',
      processId: row.processId || '',
      responsibleId: row.responsibleId || '',
      occurredAt: localDateTime(row.occurredAt),
      nextContactAt: localDateTime(row.nextContactAt),
      description: row.description || '',
    });
    setOpen(true);
    setError('');
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = {
        ...form,
        clientId: form.clientId || null,
        processId: form.processId || null,
        responsibleId: form.responsibleId || null,
        occurredAt: form.occurredAt
          ? new Date(form.occurredAt).toISOString()
          : new Date().toISOString(),
        nextContactAt: form.nextContactAt ? new Date(form.nextContactAt).toISOString() : null,
      };
      await officeRequest(editing ? `/intakes/${editing.id}` : '/intakes', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
      });
      setSuccess(editing ? 'Atendimento atualizado.' : 'Atendimento cadastrado.');
      setOpen(false);
      await list.refresh();
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  async function createFollowUpTask(row: Intake) {
    setBusy(true);
    setError('');
    try {
      const response = await officeRequest<{ created: boolean }>(
        `/intakes/${row.id}/follow-up-task`,
        { method: 'POST' },
      );
      setSuccess(
        response.created ? 'Tarefa de retorno criada.' : 'Tarefa de retorno já existente.',
      );
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <OfficeHeading
        eyebrow="Relacionamento · gestão de demandas"
        title="Atendimentos"
        description="Registre consultas, triagem de demandas, acompanhamentos e vínculos processuais."
        action={
          has('intake.write') && (
            <button className="primary" onClick={create}>
              + Novo atendimento
            </button>
          )
        }
      />
      <OfficeNotice error={error || list.error} success={success} />
      {summary && (
        <section className="panel" aria-label="Indicadores de retorno">
          <div className="office-toolbar">
            <strong>CRM · Retornos</strong>
            <span>Vencidos: {summary.overdue}</span>
            <span>Agendados: {summary.upcoming}</span>
            <span>Sem data: {summary.unscheduled}</span>
            <span>Convertidos: {summary.converted}</span>
          </div>
        </section>
      )}
      <section className="panel office-list-panel">
        <div className="office-toolbar">
          <SearchFilter
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Buscar assunto, cliente ou processo"
          />
          <label>
            Situação
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setFollowUp('');
                setPage(1);
              }}
            >
              <option value="">Todas</option>
              {statuses.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            Retorno
            <select
              value={followUp}
              onChange={(e) => {
                setFollowUp(e.target.value);
                setStatus('');
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              <option value="OVERDUE">Atrasados</option>
              <option value="UPCOMING">Agendados</option>
              <option value="UNSCHEDULED">Sem agendamento</option>
            </select>
          </label>
          <span className="office-count">{list.data.total} atendimento(s)</span>
        </div>
        {list.loading ? (
          <p className="muted">Carregando atendimentos…</p>
        ) : list.data.items.length === 0 ? (
          <OfficeBlank>Sem atendimentos neste filtro.</OfficeBlank>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Assunto</th>
                  <th scope="col">Cliente</th>
                  <th scope="col">Canal</th>
                  <th scope="col">Data</th>
                  <th scope="col">Próximo contato</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.subject}</strong>
                      {r.process && (
                        <small className="office-secondary">Processo {r.process.npu}</small>
                      )}
                    </td>
                    <td>{r.client?.name || '—'}</td>
                    <td>{channels.find((x) => x[0] === r.channel)?.[1] || r.channel}</td>
                    <td>{day(r.occurredAt)}</td>
                    <td>
                      {r.nextContactAt ? new Date(r.nextContactAt).toLocaleString('pt-BR') : '—'}
                    </td>
                    <td>
                      <OfficeStatus value={r.status} />
                    </td>
                    <td>
                      {has('intake.write') && (
                        <button className="ghost office-small" onClick={() => edit(r)}>
                          Abrir / editar
                        </button>
                      )}
                      {r.processId && (
                        <Link className="office-inline-link" to={`/processes/${r.processId}`}>
                          Processo
                        </Link>
                      )}
                      {has('task.write') &&
                        has('intake.write') &&
                        r.nextContactAt &&
                        !['CONVERTED', 'CLOSED'].includes(r.status) && (
                          <button
                            className="ghost office-small"
                            disabled={busy}
                            onClick={() => void createFollowUpTask(r)}
                          >
                            Criar tarefa de retorno
                          </button>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="office-pagination">
          <button
            className="ghost"
            onClick={() => setPage((v) => Math.max(1, v - 1))}
            disabled={page === 1}
          >
            Anterior
          </button>
          <span>Página {page}</span>
          <button
            className="ghost"
            disabled={page * list.data.pageSize >= list.data.total}
            onClick={() => setPage((v) => v + 1)}
          >
            Próxima
          </button>
        </div>
      </section>
      {open && (
        <section className="panel office-edit-panel">
          <div className="panel-head">
            <h2>{editing ? 'Editar atendimento' : 'Novo atendimento'}</h2>
            <button className="ghost" onClick={() => setOpen(false)}>
              Fechar
            </button>
          </div>
          <form className="office-form" onSubmit={(e) => void save(e)}>
            <label className="office-span-2">
              Assunto *
              <input
                required
                minLength={2}
                maxLength={200}
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
            </label>
            <PersonLookup
              label="Cliente"
              value={form.clientId}
              onChange={(v) => setForm({ ...form, clientId: v })}
            />
            <Selection
              label="Processo"
              value={form.processId}
              onChange={(v) => setForm({ ...form, processId: v })}
              options={refs.processes.map((x) => ({ id: x.id, name: x.npu }))}
            />
            <label>
              Canal
              <select
                value={form.channel}
                onChange={(e) => setForm({ ...form, channel: e.target.value })}
              >
                {channels.map(([v, t]) => (
                  <option value={v} key={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Situação
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {statuses.map(([v, t]) => (
                  <option value={v} key={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Data do atendimento
              <input
                type="datetime-local"
                value={form.occurredAt}
                onChange={(e) => setForm({ ...form, occurredAt: e.target.value })}
              />
            </label>
            <label>
              Próximo contato
              <input
                type="datetime-local"
                value={form.nextContactAt}
                onChange={(e) => setForm({ ...form, nextContactAt: e.target.value })}
              />
            </label>
            <label className="office-span-2">
              Resumo e encaminhamento
              <textarea
                rows={4}
                maxLength={12000}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </label>
            <div className="office-form-actions office-span-2">
              <button disabled={busy} className="primary" type="submit">
                {busy ? 'Salvando…' : 'Salvar atendimento'}
              </button>
              <button className="ghost" type="button" onClick={() => setOpen(false)}>
                Cancelar
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
