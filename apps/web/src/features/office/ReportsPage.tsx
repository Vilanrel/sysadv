import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { apiFetch } from '../auth/api';
import {
  OfficeHeading,
  OfficeNotice,
  hourLabel,
  money,
  officeRequest,
  readableError,
} from './OfficeShared';

type Overview = {
  processes: number | null;
  people: number | null;
  openTasks: number | null;
  intakes: number | null;
  finance: {
    receivableCents: number;
    payableCents: number;
    receivedCents: number;
    paidCents: number;
  } | null;
  time: { minutes: number; entries: number } | null;
};
const catalog = [
  {
    kind: 'processes',
    label: 'Processos',
    description: 'Número, partes, tribunal e fase',
    permission: 'process.read',
  },
  {
    kind: 'people',
    label: 'Clientes e pessoas',
    description: 'Cadastro e contatos',
    permission: 'person.read',
  },
  {
    kind: 'intakes',
    label: 'Atendimentos',
    description: 'Demandas e situação',
    permission: 'intake.read',
  },
  {
    kind: 'finance',
    label: 'Financeiro',
    description: 'Receitas, despesas e baixas',
    permission: 'finance.read',
  },
  {
    kind: 'timesheets',
    label: 'Produtividade',
    description: 'Horas e trabalhos realizados',
    permission: 'timesheet.read',
  },
  {
    kind: 'tasks',
    label: 'Tarefas',
    description: 'Prioridade, responsáveis e prazos',
    permission: 'task.read',
  },
];
export function ReportsPage() {
  const { has } = useAuth();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [success, setSuccess] = useState('');
  useEffect(() => {
    let live = true;
    void officeRequest<Overview>('/reports/overview')
      .then((v) => {
        if (live) setData(v);
      })
      .catch((e) => {
        if (live) setError(readableError(e));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);
  async function exportCsv(kind: string) {
    setError('');
    setSuccess('');
    setBusy(kind);
    try {
      const response = await apiFetch(`/reports/export?kind=${encodeURIComponent(kind)}`);
      if (!response.ok) throw new Error(`HTTP_${response.status}`);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sysadv-${kind}.csv`;
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setSuccess(
        response.headers.get('X-Report-Truncated') === 'true'
          ? 'Arquivo exportado. Limite de 5.000 registros; aplique filtros ou extração administrativa para volumes maiores.'
          : 'Relatório CSV gerado.',
      );
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy('');
    }
  }
  return (
    <>
      <OfficeHeading
        eyebrow="Indicadores e extração de dados"
        title="Relatórios gerenciais"
        description="Visão consolidada da operação e exportações CSV autorizadas, preservando a segregação entre escritórios."
      />
      <OfficeNotice error={error} success={success} />
      {loading ? (
        <p className="muted">Carregando indicadores…</p>
      ) : (
        data && (
          <div className="office-kpis">
            {data.processes !== null && (
              <article>
                <span>Processos</span>
                <strong>{data.processes}</strong>
                <small>Processos cadastrados</small>
              </article>
            )}
            {data.people !== null && (
              <article>
                <span>Clientes e pessoas</span>
                <strong>{data.people}</strong>
                <small>Cadastros ativos</small>
              </article>
            )}
            {data.intakes !== null && (
              <article>
                <span>Atendimentos em aberto</span>
                <strong>{data.intakes}</strong>
                <small>Em acompanhamento</small>
              </article>
            )}
            {data.openTasks !== null && (
              <article>
                <span>Tarefas pendentes</span>
                <strong>{data.openTasks}</strong>
                <small>Operação diária</small>
              </article>
            )}
            {data.finance && (
              <>
                <article>
                  <span>Contas a receber</span>
                  <strong>{money(data.finance.receivableCents)}</strong>
                  <small>Saldo ainda não recebido</small>
                </article>
                <article>
                  <span>Contas a pagar</span>
                  <strong>{money(data.finance.payableCents)}</strong>
                  <small>Saldo ainda não pago</small>
                </article>
              </>
            )}
            {data.time && (
              <article>
                <span>Horas registradas</span>
                <strong>{hourLabel(data.time.minutes)}</strong>
                <small>{data.time.entries} apontamento(s)</small>
              </article>
            )}
          </div>
        )
      )}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Relatórios disponíveis</h2>
            <p>Exportações com filtros de permissão do usuário autenticado. Arquivos CSV UTF-8.</p>
          </div>
        </div>
        <div className="office-report-grid">
          {catalog
            .filter((r) => has(r.permission))
            .map((r) => (
              <article className="office-report-card" key={r.kind}>
                <div className="office-report-icon" aria-hidden="true">
                  ▤
                </div>
                <h3>{r.label}</h3>
                <p>{r.description}</p>
                <button
                  type="button"
                  className="ghost"
                  disabled={Boolean(busy)}
                  onClick={() => void exportCsv(r.kind)}
                >
                  {busy === r.kind ? 'Gerando…' : 'Exportar CSV'}
                </button>
              </article>
            ))}
        </div>
      </section>
      <section className="panel">
        <h2>Limites desta entrega</h2>
        <p>
          Relatórios DRE/DFC, faturamento eletrônico, boletos e distribuição automática não são
          inferidos a partir do catálogo documental; exigem regras contábeis, integrações oficiais e
          homologação própria.
        </p>
      </section>
    </>
  );
}
