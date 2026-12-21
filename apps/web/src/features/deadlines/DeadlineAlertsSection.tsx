import type { Alert } from './deadlines-model';

/** Seção de alertas da tela de prazos, separada da página (R3). */

type Props = {
  alerts: Alert[];
  labels: Record<string, string>;
  display: (value: string | null) => string;
  canWrite: boolean;
  busy: boolean;
  onReload: () => void;
  onAcknowledge: (id: string) => void;
};

export function DeadlineAlertsSection({
  alerts,
  labels,
  display,
  canWrite,
  busy,
  onReload,
  onAcknowledge,
}: Props) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Alertas de prazo</h2>
          <p>Alertas D-5, D-3, D-1 e prazo interno. Exibidos somente após aprovação.</p>
        </div>
        <button className="ghost" onClick={onReload}>
          Atualizar
        </button>
      </div>
      {alerts.length === 0 ? (
        <p className="muted">Sem alertas pendentes até hoje.</p>
      ) : (
        <div className="deadline-rules-list">
          {alerts.map((a) => (
            <article key={a.id}>
              <div>
                <strong>
                  {labels[a.kind] ?? a.kind} · {a.deadline.ruleCode}
                </strong>
                <p>
                  {display(a.scheduledOn)} · prazo fatal {display(a.deadline.legalDueOn)} ·{' '}
                  {a.deadline.process?.npu ?? 'Sem processo'}
                </p>
              </div>
              {canWrite && (
                <button className="ghost" disabled={busy} onClick={() => onAcknowledge(a.id)}>
                  Marcar lido
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="muted">
        Os alertas aprovados alimentam notificações internas automaticamente quando o processamento
        está ativado. E-mail somente com provedor configurado e aceite do usuário; SMS e push ainda
        não estão disponíveis.
      </p>
    </section>
  );
}
