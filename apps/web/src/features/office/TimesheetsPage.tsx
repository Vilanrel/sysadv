import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  OfficeBlank,
  OfficeHeading,
  OfficeNotice,
  OfficeStatus,
  Selection,
  day,
  hourLabel,
  money,
  moneyInput,
  centsFromInput,
  officeRequest,
  readableError,
  today,
  useOfficeList,
  useOfficeReferences,
} from './OfficeShared';

type TimeRow = {
  id: string;
  workOn: string;
  description: string;
  minutes: number;
  billable: boolean;
  hourlyRateCents: number;
  processId: string | null;
  intakeId: string | null;
  taskId: string | null;
  status: string;
  user: { id: string; name: string };
  process?: { npu: string };
  intake?: { subject: string };
};
const fresh = {
  workOn: today(),
  description: '',
  minutes: '60',
  hourlyRate: '0,00',
  billable: true,
  processId: '',
  intakeId: '',
  taskId: '',
};
export function TimesheetsPage() {
  const { has, user } = useAuth();
  const [form, setForm] = useState({ ...fresh });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TimeRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [timerStart, setTimerStart] = useState<number | null>(null);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const refs = useOfficeReferences();
  const list = useOfficeList<TimeRow>(`/timesheets?page=${page}&status=${status}`);
  useEffect(() => {
    if (timerStart === null) return;
    const id = window.setInterval(
      () => setTimerSeconds(Math.max(0, Math.floor((Date.now() - timerStart) / 1000))),
      1000,
    );
    return () => window.clearInterval(id);
  }, [timerStart]);
  function create() {
    setForm({ ...fresh, workOn: today() });
    setEditing(null);
    setOpen(true);
    setError('');
  }
  function edit(r: TimeRow) {
    setEditing(r);
    setOpen(true);
    setForm({
      workOn: r.workOn.slice(0, 10),
      description: r.description,
      minutes: String(r.minutes),
      hourlyRate: moneyInput(r.hourlyRateCents),
      billable: r.billable,
      processId: r.processId || '',
      intakeId: r.intakeId || '',
      taskId: r.taskId || '',
    });
    setError('');
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = {
        workOn: form.workOn,
        description: form.description,
        minutes: Number(form.minutes),
        hourlyRateCents: centsFromInput(form.hourlyRate),
        billable: form.billable,
        processId: form.processId || null,
        intakeId: form.intakeId || null,
        taskId: form.taskId || null,
      };
      await officeRequest(editing ? `/timesheets/${editing.id}` : '/timesheets', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
      });
      setSuccess('Apontamento salvo.');
      setOpen(false);
      await list.refresh();
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  async function act(r: TimeRow, action: 'submit' | 'APPROVED' | 'REJECTED') {
    setBusy(true);
    setError('');
    try {
      await officeRequest(`/timesheets/${r.id}/${action === 'submit' ? 'submit' : 'decision'}`, {
        method: 'POST',
        body: JSON.stringify(action === 'submit' ? {} : { decision: action }),
      });
      setSuccess(
        action === 'submit'
          ? 'Apontamento enviado para aprovação.'
          : action === 'APPROVED'
            ? 'Apontamento aprovado.'
            : 'Apontamento devolvido ao autor.',
      );
      await list.refresh();
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  const timerRunning = timerStart !== null;
  return (
    <>
      <OfficeHeading
        eyebrow="Produtividade · horas por demanda"
        title="Timesheet"
        description="Registre horas por profissional, vincule a processos e envie os apontamentos para aprovação."
        action={
          has('timesheet.write') && (
            <button className="primary" onClick={create}>
              + Lançar horas
            </button>
          )
        }
      />
      <OfficeNotice error={error || list.error} success={success} />
      <div className="office-kpis office-kpis-compact">
        <article>
          <span>Horas no filtro</span>
          <strong>{hourLabel(list.data.totalMinutes ?? 0)}</strong>
          <small>Minutos efetivamente registrados</small>
        </article>
        <article>
          <span>Registros</span>
          <strong>{list.data.total}</strong>
          <small>Apontamentos encontrados</small>
        </article>
        <article>
          <span>Cronômetro de apoio</span>
          <strong>
            {hourLabel(Math.floor(timerSeconds / 60))}:{String(timerSeconds % 60).padStart(2, '0')}
          </strong>
          <div className="office-timer-actions">
            {!timerRunning ? (
              <button
                type="button"
                className="ghost office-small"
                onClick={() => {
                  setTimerSeconds(0);
                  setTimerStart(Date.now());
                }}
              >
                Iniciar
              </button>
            ) : (
              <button
                type="button"
                className="ghost office-small"
                onClick={() => {
                  setTimerStart(null);
                  setForm((f) => ({
                    ...f,
                    minutes: String(Math.max(1, Math.ceil(timerSeconds / 60))),
                  }));
                  setOpen(true);
                }}
              >
                Parar e preencher
              </button>
            )}
          </div>
        </article>
      </div>
      <section className="panel office-list-panel">
        <div className="office-toolbar">
          <label>
            Situação
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas</option>
              <option value="DRAFT">Rascunho</option>
              <option value="SUBMITTED">Aguardando aprovação</option>
              <option value="APPROVED">Aprovado</option>
              <option value="REJECTED">Devolvido</option>
            </select>
          </label>
          <span className="office-count">{list.data.total} registro(s)</span>
        </div>
        {list.loading ? (
          <p className="muted">Carregando horas…</p>
        ) : list.data.items.length === 0 ? (
          <OfficeBlank>Nenhum apontamento neste filtro.</OfficeBlank>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Atividade</th>
                  <th scope="col">Profissional</th>
                  <th scope="col">Horas</th>
                  <th scope="col">Valor/hora</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((r) => (
                  <tr key={r.id}>
                    <td>{day(r.workOn)}</td>
                    <td>
                      <strong>{r.description}</strong>
                      <small className="office-secondary">
                        {r.process?.npu ||
                          r.intake?.subject ||
                          (r.billable ? 'Faturável' : 'Interna')}
                      </small>
                    </td>
                    <td>{r.user.name}</td>
                    <td>{hourLabel(r.minutes)}</td>
                    <td>{money(r.hourlyRateCents)}</td>
                    <td>
                      <OfficeStatus value={r.status} />
                    </td>
                    <td className="office-actions-cell">
                      {has('timesheet.write') &&
                        r.user.id === user?.id &&
                        ['DRAFT', 'REJECTED'].includes(r.status) && (
                          <>
                            <button className="ghost office-small" onClick={() => edit(r)}>
                              Editar
                            </button>
                            <button
                              className="ghost office-small"
                              disabled={busy}
                              onClick={() => void act(r, 'submit')}
                            >
                              Enviar
                            </button>
                          </>
                        )}
                      {has('timesheet.manage') && r.status === 'SUBMITTED' && (
                        <>
                          <button
                            className="ghost office-small"
                            disabled={busy}
                            onClick={() => void act(r, 'APPROVED')}
                          >
                            Aprovar
                          </button>
                          <button
                            className="ghost office-small"
                            disabled={busy}
                            onClick={() => void act(r, 'REJECTED')}
                          >
                            Devolver
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="office-pagination">
          <button className="ghost" disabled={page <= 1} onClick={() => setPage((v) => v - 1)}>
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
            <h2>{editing ? 'Editar horas' : 'Novo apontamento'}</h2>
            <button className="ghost" type="button" onClick={() => setOpen(false)}>
              Fechar
            </button>
          </div>
          <form className="office-form" onSubmit={(e) => void save(e)}>
            <label>
              Data de trabalho *
              <input
                required
                type="date"
                value={form.workOn}
                onChange={(e) => setForm({ ...form, workOn: e.target.value })}
              />
            </label>
            <label>
              Minutos *
              <input
                required
                type="number"
                min={1}
                max={1440}
                value={form.minutes}
                onChange={(e) => setForm({ ...form, minutes: e.target.value })}
              />
            </label>
            <label className="office-span-2">
              Atividade realizada *
              <input
                required
                minLength={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </label>
            <Selection
              label="Processo"
              value={form.processId}
              onChange={(v) => setForm({ ...form, processId: v })}
              options={refs.processes.map((r) => ({ id: r.id, name: r.npu }))}
            />
            <Selection
              label="Atendimento"
              value={form.intakeId}
              onChange={(v) => setForm({ ...form, intakeId: v })}
              options={refs.intakes.map((r) => ({ id: r.id, name: r.subject }))}
            />
            <label>
              Valor da hora (R$)
              <input
                inputMode="decimal"
                value={form.hourlyRate}
                onChange={(e) => setForm({ ...form, hourlyRate: e.target.value })}
              />
            </label>
            <label className="office-inline-check">
              <input
                type="checkbox"
                checked={form.billable}
                onChange={(e) => setForm({ ...form, billable: e.target.checked })}
              />
              Hora faturável
            </label>
            <div className="office-form-actions office-span-2">
              <button className="primary" disabled={busy}>
                {busy ? 'Salvando…' : 'Salvar horas'}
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
