import { explain, type Preview } from './deadlines-model';

/** Seção de prévia do cálculo da tela de prazos, separada da página (R3). */

type Props = {
  preview: Preview | null;
  labels: Record<string, string>;
  display: (value: string | null) => string;
};

export function DeadlinePreviewSection({ preview, labels, display }: Props) {
  return (
    <section className="panel deadline-preview">
      <div className="panel-head">
        <h2>Prévia e pontos de atenção</h2>
      </div>
      {!preview ? (
        <div className="deadline-empty">
          Escolha a regra, confirme o início da contagem e clique em{' '}
          <strong>Calcular prévia</strong>.
        </div>
      ) : (
        <>
          <span className="deadline-pending">
            {preview.state === 'PENDING_REVIEW' ? 'Aguardando validação jurídica' : preview.state}
          </span>
          <div className="deadline-dates">
            <div>
              <small>Prazo fatal calculado</small>
              <strong>{display(preview.dueDate)}</strong>
            </div>
            <div>
              <small>Prazo interno</small>
              <strong>{display(preview.internalDate)}</strong>
            </div>
          </div>
          <h3>Alertas planejados</h3>
          <div className="deadline-alert-chips">
            {preview.alertDates.map((x) => (
              <span key={x.kind}>
                {labels[x.kind] ?? x.kind}: <strong>{display(x.on)}</strong>
              </span>
            ))}
          </div>
          <h3>Atenções</h3>
          <ul className="deadline-warnings">
            {preview.warnings.map((w) => (
              <li key={w}>
                {w.startsWith('CALENDAR_COVERAGE_NOT_VERIFIED')
                  ? `Calendário local ainda não validado para ${w.split(':')[1]}.`
                  : (explain[w] ?? w)}
              </li>
            ))}
          </ul>
          <p className="muted">
            Calendário:{' '}
            <strong>
              {preview.calendarCoverage === 'VERIFIED'
                ? 'verificado pelo escritório'
                : 'pendente de verificação'}
            </strong>
            . Mesmo após a verificação, uma segunda pessoa deve validar o cálculo.
          </p>
        </>
      )}
    </section>
  );
}
