import { useEffect, useState, type FormEvent } from 'react';
import { useFeedback } from '../../components/feedback';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  OfficeBlank,
  OfficeHeading,
  OfficeNotice,
  OfficeStatus,
  SearchFilter,
  Selection,
  PersonLookup,
  centsFromInput,
  day,
  money,
  moneyInput,
  officeRequest,
  readableError,
  today,
  useOfficeList,
  useOfficeReferences,
} from './OfficeShared';

type Entry = {
  id: string;
  kind: 'RECEIVABLE' | 'PAYABLE';
  title: string;
  category: string;
  amountCents: number;
  paidCents: number;
  remainingCents: number;
  state: string;
  dueOn: string;
  issuedOn: string;
  personId: string | null;
  processId: string | null;
  agreementId: string | null;
  intakeId: string | null;
  notes: string | null;
  cancelledAt: string | null;
  person?: { name: string };
  process?: { npu: string };
  agreement?: { code: string };
};
type Summary = {
  RECEIVABLE: { openCents: number; paidCents: number; count: number };
  PAYABLE: { openCents: number; paidCents: number; count: number };
  overdue: number;
};
const fresh = {
  kind: 'RECEIVABLE',
  title: '',
  category: 'Honorários',
  amount: '0,00',
  dueOn: today(),
  issuedOn: today(),
  personId: '',
  processId: '',
  agreementId: '',
  intakeId: '',
  notes: '',
};
export function FinancePage() {
  const fb = useFeedback();
  const { has } = useAuth();
  const [params, setParams] = useSearchParams();
  const [kind, setKind] = useState('');
  const [state, setState] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [open, setOpen] = useState(Boolean(params.get('agreementId')));
  const [editing, setEditing] = useState<Entry | null>(null);
  const [form, setForm] = useState({ ...fresh, agreementId: params.get('agreementId') || '' });
  const [paymentFor, setPaymentFor] = useState<Entry | null>(null);
  const [paymentKey, setPaymentKey] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [paidOn, setPaidOn] = useState(today());
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const refs = useOfficeReferences();
  const list = useOfficeList<Entry>(
    `/finance/entries?page=${page}&kind=${kind}&state=${state}&q=${encodeURIComponent(q)}`,
  );
  const refreshSummary = async () => {
    try {
      setSummary(await officeRequest<Summary>('/finance/summary'));
    } catch {
      setSummary(null);
    }
  };
  useEffect(() => {
    void refreshSummary();
  }, []);
  function create() {
    setEditing(null);
    setForm({ ...fresh, agreementId: params.get('agreementId') || '' });
    setOpen(true);
    setError('');
  }
  function edit(row: Entry) {
    setEditing(row);
    setForm({
      kind: row.kind,
      title: row.title,
      category: row.category,
      amount: moneyInput(row.amountCents),
      dueOn: row.dueOn.slice(0, 10),
      issuedOn: row.issuedOn.slice(0, 10),
      personId: row.personId || '',
      processId: row.processId || '',
      agreementId: row.agreementId || '',
      intakeId: row.intakeId || '',
      notes: row.notes || '',
    });
    setOpen(true);
    setError('');
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = {
        kind: form.kind,
        title: form.title,
        category: form.category,
        amountCents: centsFromInput(form.amount),
        dueOn: form.dueOn,
        issuedOn: form.issuedOn,
        personId: form.personId || null,
        processId: form.processId || null,
        agreementId: form.agreementId || null,
        intakeId: form.intakeId || null,
        notes: form.notes || null,
      };
      const payload = editing
        ? Object.fromEntries(Object.entries(body).filter(([k]) => k !== 'kind'))
        : body;
      await officeRequest(editing ? `/finance/entries/${editing.id}` : '/finance/entries', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      setOpen(false);
      setSuccess(editing ? 'Lançamento atualizado.' : 'Lançamento cadastrado.');
      setParams({});
      await Promise.all([list.refresh(), refreshSummary()]);
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  async function registerPayment(e: FormEvent) {
    e.preventDefault();
    if (!paymentFor) return;
    setBusy(true);
    setError('');
    try {
      const amountCents = centsFromInput(amountPaid);
      await officeRequest(`/finance/entries/${paymentFor.id}/payments`, {
        method: 'POST',
        headers: { 'Idempotency-Key': paymentKey },
        body: JSON.stringify({ amountCents, paidOn, method: paymentMethod }),
      });
      setSuccess('Baixa financeira registrada e auditada.');
      setPaymentFor(null);
      await Promise.all([list.refresh(), refreshSummary()]);
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  async function cancel(row: Entry) {
    const reason = await fb.prompt({
      title: 'Justificativa do cancelamento (mínimo 6 caracteres):',
      input: { label: 'Justificativa', required: true },
    });
    if (!reason) return;
    setBusy(true);
    setError('');
    try {
      await officeRequest(`/finance/entries/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ cancel: true, cancellationReason: reason }),
      });
      setSuccess('Lançamento cancelado com rastreabilidade.');
      await Promise.all([list.refresh(), refreshSummary()]);
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <OfficeHeading
        eyebrow="Tesouraria · financeiro do escritório"
        title="Financeiro"
        description="Receitas, despesas, vencimentos e baixas parciais. Não há processamento bancário automático nesta versão."
        action={
          has('finance.manage') && (
            <button className="primary" onClick={create}>
              + Novo lançamento
            </button>
          )
        }
      />
      <OfficeNotice error={error || list.error} success={success} />
      {summary && (
        <div className="office-kpis">
          <article>
            <span>A receber</span>
            <strong>{money(summary.RECEIVABLE.openCents)}</strong>
            <small>{summary.RECEIVABLE.count} lançamento(s) de receita</small>
          </article>
          <article>
            <span>A pagar</span>
            <strong>{money(summary.PAYABLE.openCents)}</strong>
            <small>{summary.PAYABLE.count} lançamento(s) de despesa</small>
          </article>
          <article>
            <span>Recebido</span>
            <strong>{money(summary.RECEIVABLE.paidCents)}</strong>
            <small>Baixas de receitas registradas</small>
          </article>
          <article>
            <span>Pago</span>
            <strong>{money(summary.PAYABLE.paidCents)}</strong>
            <small>Baixas de despesas registradas</small>
          </article>
        </div>
      )}
      <section className="panel office-list-panel">
        <div className="office-toolbar">
          <SearchFilter
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Buscar descrição ou pessoa"
          />
          <label>
            Tipo
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              <option value="RECEIVABLE">Receitas</option>
              <option value="PAYABLE">Despesas</option>
            </select>
          </label>
          <label>
            Filtro
            <select
              value={state}
              onChange={(e) => {
                setState(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              <option value="OPEN">Sem baixa</option>
              <option value="CANCELLED">Cancelados</option>
            </select>
          </label>
          <span className="office-count">{list.data.total} registros</span>
        </div>
        {list.loading ? (
          <p className="muted">Carregando financeiro…</p>
        ) : list.data.items.length === 0 ? (
          <OfficeBlank>Nenhum lançamento encontrado.</OfficeBlank>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Lançamento</th>
                  <th scope="col">Pessoa / processo</th>
                  <th scope="col">Vencimento</th>
                  <th scope="col">Valor</th>
                  <th scope="col">Saldo</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.title}</strong>
                      <small className="office-secondary">
                        {r.kind === 'RECEIVABLE' ? 'Receita' : 'Despesa'} · {r.category}
                      </small>
                    </td>
                    <td>
                      {r.person?.name || '—'}
                      {r.process && <small className="office-secondary">{r.process.npu}</small>}
                    </td>
                    <td>{day(r.dueOn)}</td>
                    <td className="office-num">{money(r.amountCents)}</td>
                    <td className="office-num">{money(r.remainingCents)}</td>
                    <td>
                      <OfficeStatus value={r.state} />
                    </td>
                    <td className="office-actions-cell">
                      {has('finance.manage') && !r.cancelledAt && (
                        <>
                          <button className="ghost office-small" onClick={() => edit(r)}>
                            Editar
                          </button>
                          {r.remainingCents > 0 && (
                            <button
                              className="ghost office-small"
                              onClick={() => {
                                setPaymentFor(r);
                                setPaymentKey(crypto.randomUUID());
                                setAmountPaid(moneyInput(r.remainingCents));
                                setPaidOn(today());
                                setError('');
                              }}
                            >
                              Baixar
                            </button>
                          )}
                          {r.paidCents === 0 && (
                            <button
                              className="office-text-danger"
                              disabled={busy}
                              onClick={() => void cancel(r)}
                            >
                              Cancelar
                            </button>
                          )}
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
            <h2>{editing ? 'Editar lançamento' : 'Novo lançamento financeiro'}</h2>
            <button className="ghost" onClick={() => setOpen(false)}>
              Fechar
            </button>
          </div>
          <form className="office-form" onSubmit={(e) => void save(e)}>
            <label>
              Tipo
              <select
                disabled={Boolean(editing)}
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value })}
              >
                <option value="RECEIVABLE">Receita</option>
                <option value="PAYABLE">Despesa</option>
              </select>
            </label>
            <label>
              Categoria
              <input
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
            </label>
            <label className="office-span-2">
              Descrição *
              <input
                minLength={2}
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>
            <label>
              Valor (R$) *
              <input
                required
                inputMode="decimal"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </label>
            <label>
              Data de vencimento *
              <input
                type="date"
                required
                value={form.dueOn}
                onChange={(e) => setForm({ ...form, dueOn: e.target.value })}
              />
            </label>
            <label>
              Data de emissão
              <input
                type="date"
                value={form.issuedOn}
                onChange={(e) => setForm({ ...form, issuedOn: e.target.value })}
              />
            </label>
            <PersonLookup
              label="Pessoa"
              value={form.personId}
              onChange={(v) => setForm({ ...form, personId: v })}
            />
            <Selection
              label="Processo"
              value={form.processId}
              onChange={(v) => setForm({ ...form, processId: v })}
              options={refs.processes.map((x) => ({ id: x.id, name: x.npu }))}
            />
            {form.kind === 'RECEIVABLE' && (
              <Selection
                label="Contrato"
                value={form.agreementId}
                onChange={(v) => {
                  const a = refs.agreements.find((x) => x.id === v);
                  setForm({ ...form, agreementId: v, personId: a?.clientId || form.personId });
                }}
                options={refs.agreements.map((x) => ({ id: x.id, name: `${x.code} · ${x.title}` }))}
              />
            )}
            <Selection
              label="Atendimento"
              value={form.intakeId}
              onChange={(v) => setForm({ ...form, intakeId: v })}
              options={refs.intakes.map((x) => ({ id: x.id, name: x.subject }))}
            />
            <label className="office-span-2">
              Observações
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </label>
            <div className="office-form-actions office-span-2">
              <button className="primary" disabled={busy}>
                {busy ? 'Salvando…' : 'Salvar lançamento'}
              </button>
              <button type="button" className="ghost" onClick={() => setOpen(false)}>
                Cancelar
              </button>
            </div>
          </form>
        </section>
      )}
      {paymentFor && (
        <section className="panel office-edit-panel" aria-label="Baixa de lançamento">
          <div className="panel-head">
            <h2>Registrar baixa — {paymentFor.title}</h2>
            <button className="ghost" onClick={() => setPaymentFor(null)}>
              Fechar
            </button>
          </div>
          <p className="muted">
            Saldo disponível: {money(paymentFor.remainingCents)}. A baixa é registrada no histórico
            e não pode ser excluída pela tela.
          </p>
          <form className="office-form" onSubmit={(e) => void registerPayment(e)}>
            <label>
              Valor pago/recebido (R$) *
              <input
                required
                inputMode="decimal"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
              />
            </label>
            <label>
              Data da baixa *
              <input
                required
                type="date"
                value={paidOn}
                onChange={(e) => setPaidOn(e.target.value)}
              />
            </label>
            <label>
              Forma de pagamento
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                <option>PIX</option>
                <option>Transferência</option>
                <option>Dinheiro</option>
                <option>Boleto</option>
                <option>Outro</option>
              </select>
            </label>
            <div className="office-form-actions">
              <button className="primary" disabled={busy}>
                {busy ? 'Registrando…' : 'Confirmar baixa'}
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
