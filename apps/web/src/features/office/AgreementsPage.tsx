import { useState, type FormEvent } from 'react';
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
  money,
  moneyInput,
  centsFromInput,
  officeRequest,
  readableError,
  useOfficeList,
  useOfficeReferences,
} from './OfficeShared';

type Agreement = {
  id: string;
  code: string;
  title: string;
  feeModel: 'FIXED' | 'HOURLY' | 'SUCCESS';
  status: string;
  amountCents: number;
  hourlyRateCents: number | null;
  contingencyBasisPoints: number | null;
  clientId: string;
  processId: string | null;
  intakeId: string | null;
  startsOn: string | null;
  endsOn: string | null;
  notes: string | null;
  client: { name: string };
  process?: { npu: string };
};
const fresh = {
  code: '',
  title: '',
  clientId: '',
  processId: '',
  intakeId: '',
  feeModel: 'FIXED',
  status: 'DRAFT',
  amount: '0,00',
  hourlyRate: '0,00',
  contingency: '',
  startsOn: '',
  endsOn: '',
  notes: '',
};
const states = [
  ['DRAFT', 'Em elaboração'],
  ['ACTIVE', 'Vigente'],
  ['COMPLETED', 'Concluído'],
  ['CANCELLED', 'Cancelado'],
];
export function AgreementsPage() {
  const { has } = useAuth();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Agreement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({ ...fresh });
  const [billing, setBilling] = useState<Agreement | null>(null);
  const [installments, setInstallments] = useState(1);
  const [firstDueOn, setFirstDueOn] = useState('');
  const refs = useOfficeReferences();
  const list = useOfficeList<Agreement>(
    `/agreements?page=${page}&q=${encodeURIComponent(q)}&status=${status}`,
  );
  function create() {
    setEditing(null);
    setForm({ ...fresh });
    setError('');
    setOpen(true);
  }
  function edit(r: Agreement) {
    setEditing(r);
    setForm({
      code: r.code,
      title: r.title,
      clientId: r.clientId,
      processId: r.processId || '',
      intakeId: r.intakeId || '',
      feeModel: r.feeModel,
      status: r.status,
      amount: moneyInput(r.amountCents),
      hourlyRate: moneyInput(r.hourlyRateCents),
      contingency: r.contingencyBasisPoints
        ? String(r.contingencyBasisPoints / 100).replace('.', ',')
        : '',
      startsOn: r.startsOn?.slice(0, 10) || '',
      endsOn: r.endsOn?.slice(0, 10) || '',
      notes: r.notes || '',
    });
    setError('');
    setOpen(true);
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = {
        code: form.code,
        title: form.title,
        clientId: form.clientId,
        processId: form.processId || null,
        intakeId: form.intakeId || null,
        feeModel: form.feeModel,
        status: form.status,
        amountCents: centsFromInput(form.amount),
        hourlyRateCents: form.feeModel === 'HOURLY' ? centsFromInput(form.hourlyRate) : null,
        contingencyBasisPoints:
          form.feeModel === 'SUCCESS'
            ? Math.round(Number(form.contingency.replace(',', '.')) * 100)
            : null,
        startsOn: form.startsOn || null,
        endsOn: form.endsOn || null,
        notes: form.notes || null,
      };
      await officeRequest(editing ? `/agreements/${editing.id}` : '/agreements', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
      });
      setSuccess(editing ? 'Contrato atualizado.' : 'Contrato cadastrado.');
      setOpen(false);
      await list.refresh();
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  async function bill(event: FormEvent) {
    event.preventDefault();
    if (!billing || !window.confirm('Gerar lançamentos a receber para este contrato?')) return;
    setBusy(true);
    setError('');
    try {
      const response = await officeRequest<{ created: number }>(
        `/agreements/${billing.id}/installments`,
        { method: 'POST', body: JSON.stringify({ installments, firstDueOn }) },
      );
      setSuccess(`${response.created} parcela(s) gerada(s) no financeiro.`);
      setBilling(null);
      await list.refresh();
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <OfficeHeading
        eyebrow="Honorários · acordos com clientes"
        title="Contratos de honorários"
        description="Registre condições de remuneração, vínculo com clientes e processos. O faturamento é lançado no financeiro separadamente."
        action={
          has('contract.manage') && (
            <button className="primary" onClick={create}>
              + Novo contrato
            </button>
          )
        }
      />
      <OfficeNotice error={error || list.error} success={success} />
      <section className="panel office-list-panel">
        <div className="office-toolbar">
          <SearchFilter
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Número, título ou cliente"
          />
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
              {states.map(([v, t]) => (
                <option value={v} key={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <span className="office-count">{list.data.total} contrato(s)</span>
        </div>
        {list.loading ? (
          <p className="muted">Carregando contratos…</p>
        ) : list.data.items.length === 0 ? (
          <OfficeBlank>Nenhum contrato encontrado.</OfficeBlank>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Contrato</th>
                  <th scope="col">Cliente</th>
                  <th scope="col">Modelo</th>
                  <th scope="col">Honorários</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.code}</strong>
                      <small className="office-secondary">{r.title}</small>
                    </td>
                    <td>{r.client?.name}</td>
                    <td>
                      {r.feeModel === 'FIXED'
                        ? 'Fixo'
                        : r.feeModel === 'HOURLY'
                          ? 'Por hora'
                          : 'Êxito'}
                    </td>
                    <td>
                      {r.feeModel === 'SUCCESS'
                        ? `${(r.contingencyBasisPoints || 0) / 100}%`
                        : money(r.feeModel === 'HOURLY' ? r.hourlyRateCents : r.amountCents)}
                    </td>
                    <td>
                      <OfficeStatus value={r.status} />
                    </td>
                    <td className="office-actions-cell">
                      {has('contract.manage') && (
                        <button className="ghost office-small" onClick={() => edit(r)}>
                          Editar
                        </button>
                      )}
                      {has('finance.manage') && (
                        <Link className="office-inline-link" to={`/finance?agreementId=${r.id}`}>
                          Lançar receita
                        </Link>
                      )}
                      {has('finance.manage') &&
                        has('contract.manage') &&
                        r.status === 'ACTIVE' &&
                        r.feeModel === 'FIXED' && (
                          <button
                            className="ghost office-small"
                            onClick={() => {
                              setBilling(r);
                              setInstallments(1);
                              setFirstDueOn(new Date().toISOString().slice(0, 10));
                            }}
                          >
                            Gerar parcelas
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
      {billing && (
        <section className="panel office-edit-panel">
          <div className="panel-head">
            <h2>Gerar parcelas · {billing.code}</h2>
            <button className="ghost" onClick={() => setBilling(null)}>
              Fechar
            </button>
          </div>
          <p>
            Valor total: {money(billing.amountCents)}. Esta ação gera contas a receber e não executa
            cobrança bancária.
          </p>
          <form className="office-form" onSubmit={(e) => void bill(e)}>
            <label>
              Quantidade
              <input
                type="number"
                min={1}
                max={60}
                required
                value={installments}
                onChange={(e) => setInstallments(Number(e.target.value))}
              />
            </label>
            <label>
              Primeiro vencimento
              <input
                required
                type="date"
                value={firstDueOn}
                onChange={(e) => setFirstDueOn(e.target.value)}
              />
            </label>
            <div className="office-form-actions office-span-2">
              <button className="primary" type="submit" disabled={busy || !firstDueOn}>
                Confirmar geração
              </button>
              <button className="ghost" type="button" onClick={() => setBilling(null)}>
                Cancelar
              </button>
            </div>
          </form>
        </section>
      )}
      {open && (
        <section className="panel office-edit-panel">
          <div className="panel-head">
            <h2>{editing ? 'Atualizar contrato' : 'Novo contrato de honorários'}</h2>
            <button className="ghost" onClick={() => setOpen(false)}>
              Fechar
            </button>
          </div>
          <form className="office-form" onSubmit={(e) => void save(e)}>
            <label>
              Identificação do contrato *
              <input
                required
                minLength={2}
                maxLength={50}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
            </label>
            <label>
              Título *
              <input
                required
                minLength={2}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>
            <PersonLookup
              label="Cliente"
              required
              value={form.clientId}
              onChange={(v) => setForm({ ...form, clientId: v })}
            />
            <Selection
              label="Processo"
              value={form.processId}
              onChange={(v) => setForm({ ...form, processId: v })}
              options={refs.processes.map((x) => ({ id: x.id, name: x.npu }))}
            />
            <Selection
              label="Atendimento"
              value={form.intakeId}
              onChange={(v) => setForm({ ...form, intakeId: v })}
              options={refs.intakes.map((x) => ({ id: x.id, name: x.subject }))}
            />
            <label>
              Tipo de honorários
              <select
                value={form.feeModel}
                onChange={(e) => setForm({ ...form, feeModel: e.target.value })}
              >
                <option value="FIXED">Valor fixo</option>
                <option value="HOURLY">Por hora</option>
                <option value="SUCCESS">Êxito (%)</option>
              </select>
            </label>
            {form.feeModel === 'FIXED' && (
              <label>
                Valor fixo (R$) *
                <input
                  required
                  inputMode="decimal"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </label>
            )}
            {form.feeModel === 'HOURLY' && (
              <label>
                Preço da hora (R$) *
                <input
                  required
                  inputMode="decimal"
                  value={form.hourlyRate}
                  onChange={(e) => setForm({ ...form, hourlyRate: e.target.value })}
                />
              </label>
            )}
            {form.feeModel === 'SUCCESS' && (
              <label>
                Percentual de êxito *
                <input
                  required
                  inputMode="decimal"
                  placeholder="20,00"
                  value={form.contingency}
                  onChange={(e) => setForm({ ...form, contingency: e.target.value })}
                />
              </label>
            )}
            <label>
              Situação
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {states.map(([v, t]) => (
                  <option value={v} key={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Vigência inicial
              <input
                type="date"
                value={form.startsOn}
                onChange={(e) => setForm({ ...form, startsOn: e.target.value })}
              />
            </label>
            <label>
              Vigência final
              <input
                type="date"
                value={form.endsOn}
                onChange={(e) => setForm({ ...form, endsOn: e.target.value })}
              />
            </label>
            <label className="office-span-2">
              Condições e observações
              <textarea
                rows={4}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </label>
            <div className="office-form-actions office-span-2">
              <button className="primary" disabled={busy}>
                {busy ? 'Salvando…' : 'Salvar contrato'}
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
