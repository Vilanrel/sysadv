import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { Link } from 'react-router-dom';
import { DeadlinePreviewSection } from './DeadlinePreviewSection';
import type { Form, Preview, Process, PublicationReference, Rule } from './deadlines-model';
import { labels } from './deadlines-model';

/** Aba de cálculo de prazos (parâmetros + prévia), separada da página (R3). */

type Props = {
  form: Form;
  setForm: Dispatch<SetStateAction<Form>>;
  update: <K extends keyof Form>(key: K, value: Form[K]) => void;
  rules: Rule[];
  selected: Rule | undefined;
  processes: Process[];
  preview: Preview | null;
  setPreview: Dispatch<SetStateAction<Preview | null>>;
  display: (value: string | null) => string;
  busy: boolean;
  canWrite: boolean;
  canReadPublications: boolean;
  publicationReferences: PublicationReference[];
  publicationLoading: boolean;
  publicationError: string;
  onCalculate: (e: FormEvent) => void;
  onStore: () => void;
};

export function DeadlineCalculateSection({
  form,
  setForm,
  update,
  rules,
  selected,
  processes,
  preview,
  setPreview,
  display,
  busy,
  canWrite,
  canReadPublications,
  publicationReferences,
  publicationLoading,
  publicationError,
  onCalculate,
  onStore,
}: Props) {
  return (
    <div className="deadline-columns">
      <section className="panel">
        <div className="panel-head">
          <h2>Parâmetros do cálculo</h2>
        </div>
        <form className="entity-form" onSubmit={onCalculate}>
          <label className="span-full">
            Regra e instituto
            <select
              value={form.ruleCode}
              onChange={(e) => {
                const r = rules.find((x) => x.code === e.target.value && x.approved);
                setForm((v) => ({
                  ...v,
                  ruleCode: e.target.value,
                  natureConfirmation: (r?.nature ?? 'PROCESSUAL') as Form['natureConfirmation'],
                  natureAcknowledged: false,
                }));
                setPreview(null);
              }}
              required
            >
              {rules
                .filter((r) => r.approved)
                .map((r) => (
                  <option key={`${r.code}/${r.version}`} value={r.code}>
                    {r.label} · {labels[r.branch] ?? r.branch}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Natureza jurídica confirmada *
            <select
              value={form.natureConfirmation}
              onChange={(e) =>
                update('natureConfirmation', e.target.value as Form['natureConfirmation'])
              }
            >
              <option value="PROCESSUAL">Processual</option>
              <option value="MATERIAL">Material</option>
              <option value="ADMINISTRATIVE">Administrativo</option>
            </select>
          </label>
          <label className="deadline-check">
            <input
              type="checkbox"
              required
              checked={form.natureAcknowledged}
              onChange={(e) => update('natureAcknowledged', e.target.checked)}
            />{' '}
            Conferi a natureza e a regra aplicável
          </label>
          <div className="deadline-rule-description span-full">
            {selected && (
              <>
                <strong>
                  {labels[selected.nature] ?? selected.nature} ·{' '}
                  {selected.countMode === 'BUSINESS_DAYS'
                    ? 'Dias úteis'
                    : selected.countMode === 'CALENDAR_DAYS'
                      ? 'Dias corridos'
                      : selected.countMode === 'YEARS'
                        ? 'Anos'
                        : 'Data da audiência'}
                </strong>
                <p>
                  {selected.trigger}. {selected.caveat}
                </p>
                <a target="_blank" rel="noreferrer" href={selected.sourceUrl}>
                  Ver referência legal
                </a>
              </>
            )}
          </div>
          <label className="span-full">
            Processo (opcional)
            <select value={form.processId} onChange={(e) => update('processId', e.target.value)}>
              <option value="">Sem processo vinculado</option>
              {processes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.npu}
                </option>
              ))}
            </select>
          </label>
          {form.processId && canReadPublications && (
            <section
              className="span-full deadline-publication-references"
              aria-label="Publicações do processo para conferência"
            >
              <h3>Publicações vinculadas — consulta para conferência</h3>
              <p className="muted">
                A data de disponibilização e a data de publicação são metadados distintos. Nenhuma
                delas confirma, por si só, ciência ou início de prazo. Confira a publicação e
                informe manualmente o marco e sua evidência.
              </p>
              {publicationLoading ? (
                <p>Consultando publicações vinculadas…</p>
              ) : publicationError ? (
                <p role="alert" className="alert">
                  {publicationError}
                </p>
              ) : publicationReferences.length === 0 ? (
                <p className="muted">
                  Nenhuma publicação vinculada a este processo. Isso não significa inexistência de
                  atos ou intimações.
                </p>
              ) : (
                <div className="deadline-rules-list">
                  {publicationReferences.map((p) => (
                    <article key={p.id}>
                      <div>
                        <strong>{p.title ?? p.actType}</strong>
                        <p>
                          {p.tribunal ?? 'Tribunal não informado'} ·{' '}
                          {p.source?.name ?? 'Origem não especificada'}
                        </p>
                        <p>
                          Disponibilização: <strong>{display(p.availableOn)}</strong> · Publicação:{' '}
                          <strong>{display(p.publishedOn)}</strong>
                        </p>
                      </div>
                      <Link to="/publications" className="ghost">
                        Abrir publicações
                      </Link>
                    </article>
                  ))}
                </div>
              )}
              <p className="muted">
                Não há cálculo ou criação automática de prazo a partir dessas publicações. A revisão
                jurídica e o calendário do tribunal permanecem obrigatórios.
              </p>
            </section>
          )}
          <label>
            Data do ato / ciência comprovada *
            <input
              type="date"
              required
              value={form.anchorDate}
              onChange={(e) => update('anchorDate', e.target.value)}
            />
          </label>
          <label>
            Tipo de autos
            <select
              value={form.fileFormat}
              onChange={(e) => update('fileFormat', e.target.value as Form['fileFormat'])}
            >
              <option value="ELECTRONIC">Eletrônico</option>
              <option value="PAPER">Físico</option>
            </select>
          </label>
          <label className="span-full">
            Evidência do marco inicial *
            <textarea
              required
              minLength={8}
              rows={2}
              placeholder="Ex.: publicação de 06/11/2026, certidão no processo, intimação..."
              value={form.anchorEvidence}
              onChange={(e) => update('anchorEvidence', e.target.value)}
            />
          </label>
          <label>
            Tribunal
            <input
              required
              maxLength={24}
              value={form.tribunalCode}
              onChange={(e) => update('tribunalCode', e.target.value.toUpperCase())}
            />
          </label>
          <label>
            UF
            <input
              required
              maxLength={2}
              value={form.state}
              onChange={(e) => update('state', e.target.value.toUpperCase())}
            />
          </label>
          <label>
            Cidade
            <input value={form.city} onChange={(e) => update('city', e.target.value)} />
          </label>
          <label>
            Prazo interno (dias úteis antes)
            <input
              type="number"
              min={0}
              max={20}
              value={form.internalBusinessDays}
              onChange={(e) => update('internalBusinessDays', Number(e.target.value))}
            />
          </label>
          <label>
            Prerrogativa de prazo em dobro
            <select
              value={form.doubleBasis}
              onChange={(e) => update('doubleBasis', e.target.value as Form['doubleBasis'])}
            >
              <option value="NONE">Não se aplica</option>
              <option value="PUBLIC_ENTITY">Fazenda Pública (validar)</option>
              <option value="PUBLIC_DEFENDER">Defensoria Pública (validar)</option>
              <option value="SEPARATE_COUNSEL">
                Litisconsortes com procuradores distintos (autos físicos)
              </option>
            </select>
          </label>
          {form.doubleBasis !== 'NONE' && (
            <label className="span-full">
              Justificativa e evidência da prerrogativa
              <input
                required
                minLength={12}
                value={form.doubleJustification}
                onChange={(e) => update('doubleJustification', e.target.value)}
                placeholder="Fundamento jurídico e documentação no processo"
              />
            </label>
          )}
          {selected?.countMode === 'FIXED_EVENT' && (
            <>
              <label>
                Data e horário do ato *
                <input
                  type="datetime-local"
                  required
                  value={form.fixedDueAt}
                  onChange={(e) => update('fixedDueAt', e.target.value)}
                />
              </label>
              <label>
                Fuso do horário
                <select
                  value={form.fixedOffset}
                  onChange={(e) => update('fixedOffset', e.target.value)}
                >
                  <option value="-03:00">Brasília (UTC-03)</option>
                  <option value="-04:00">Manaus/Cuiabá (UTC-04)</option>
                  <option value="-05:00">Rio Branco (UTC-05)</option>
                  <option value="+00:00">UTC</option>
                </select>
              </label>
            </>
          )}
          <div className="actions span-full">
            <button type="submit" className="primary" disabled={busy}>
              Calcular prévia
            </button>
            {preview && canWrite && (
              <button className="ghost" type="button" disabled={busy} onClick={onStore}>
                Salvar para revisão
              </button>
            )}
          </div>
        </form>
      </section>
      <DeadlinePreviewSection preview={preview} labels={labels} display={display} />
    </div>
  );
}
