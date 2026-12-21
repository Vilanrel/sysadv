import { useState } from 'react';
import type { CalendarCoverage } from './deadlines-model';

/** Seção de validação de calendário da tela de prazos, separada da página (R3). */

export type CoverageForm = {
  tribunalCode: string;
  state: string;
  city: string;
  year: number;
  sourceUrl: string;
  evidence: string;
  reviewAcknowledged: boolean;
};

type Props = {
  calendarCoverages: CalendarCoverage[];
  display: (value: string | null) => string;
  canManage: boolean;
  busy: boolean;
  onRegister: (coverage: CoverageForm, resetAcknowledgement: () => void) => void;
};

export function DeadlineCoverageSection({
  calendarCoverages,
  display,
  canManage,
  busy,
  onRegister,
}: Props) {
  const [coverage, setCoverage] = useState<CoverageForm>({
    tribunalCode: 'TJSP',
    state: 'SP',
    city: '',
    year: new Date().getFullYear(),
    sourceUrl: '',
    evidence: '',
    reviewAcknowledged: false,
  });
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Validação de calendário por tribunal</h2>
      </div>
      <p className="muted">
        Confira feriados e suspensões na fonte oficial para cada tribunal, município e ano.
        Alterações posteriores marcam a cobertura como pendente sem excluir o documento original.
      </p>
      <form
        className="entity-form"
        onSubmit={(e) => {
          e.preventDefault();
          onRegister(coverage, () => setCoverage((v) => ({ ...v, reviewAcknowledged: false })));
        }}
      >
        <label>
          Tribunal
          <input
            required
            value={coverage.tribunalCode}
            onChange={(e) =>
              setCoverage((v) => ({ ...v, tribunalCode: e.target.value.toUpperCase() }))
            }
          />
        </label>
        <label>
          UF
          <input
            required
            maxLength={2}
            value={coverage.state}
            onChange={(e) => setCoverage((v) => ({ ...v, state: e.target.value.toUpperCase() }))}
          />
        </label>
        <label>
          Cidade
          <input
            value={coverage.city}
            onChange={(e) => setCoverage((v) => ({ ...v, city: e.target.value }))}
          />
        </label>
        <label>
          Ano
          <input
            type="number"
            min={2000}
            max={2100}
            value={coverage.year}
            onChange={(e) => setCoverage((v) => ({ ...v, year: Number(e.target.value) }))}
          />
        </label>
        <label className="span-full">
          Fonte oficial consultada
          <input
            required
            type="url"
            value={coverage.sourceUrl}
            onChange={(e) => setCoverage((v) => ({ ...v, sourceUrl: e.target.value }))}
            placeholder="https://..."
          />
        </label>
        <label className="span-full">
          Evidência de conferência completa
          <textarea
            required
            minLength={12}
            rows={2}
            value={coverage.evidence}
            onChange={(e) => setCoverage((v) => ({ ...v, evidence: e.target.value }))}
            placeholder="Ato normativo, dias suspensos, feriados e conferência documental"
          />
        </label>
        <label className="deadline-check span-full">
          <input
            type="checkbox"
            required
            checked={coverage.reviewAcknowledged}
            onChange={(e) => setCoverage((v) => ({ ...v, reviewAcknowledged: e.target.checked }))}
          />
          Confirmo que conferi o calendário oficial completo deste tribunal, município e ano,
          incluindo feriados e suspensões.
        </label>
        {canManage && (
          <button className="primary" disabled={busy}>
            Registrar validação
          </button>
        )}
      </form>
      <h3>Calendários por tribunal e ano</h3>
      {calendarCoverages.length === 0 ? (
        <p className="muted">
          Nenhum calendário validado. É necessário conferir o expediente oficial antes de aprovar os
          prazos.
        </p>
      ) : (
        <div className="deadline-rules-list">
          {calendarCoverages.map((item) => (
            <article key={item.id}>
              <div>
                <strong>
                  {item.tribunalCode}/{item.state} · {item.city || 'Abrangência geral'} ·{' '}
                  {item.year}
                </strong>
                <p>
                  Última conferência: {display(item.verifiedAt)} · Fonte:{' '}
                  {item.sourceUrl.startsWith('https://') ? (
                    <a href={item.sourceUrl} rel="noreferrer" target="_blank">
                      abrir documento oficial
                    </a>
                  ) : (
                    item.sourceUrl
                  )}
                </p>
                <p className="muted">{item.evidence}</p>
                <span
                  className={`deadline-status ${item.verified ? 'deadline-approved' : 'deadline-pending_review'}`}
                >
                  {item.verified ? 'Validado' : 'Revalidação necessária'}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
