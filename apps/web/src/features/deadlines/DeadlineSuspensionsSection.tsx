import type { Dispatch, FormEvent, SetStateAction } from 'react';
import type { Suspension } from './deadlines-model';

/** Seção de suspensões de expediente da tela de prazos, separada da página (R3). */

export type SuspensionForm = {
  tribunalCode: string;
  state: string;
  city: string;
  from: string;
  to: string;
  reason: string;
  sourceUrl: string;
  evidence: string;
};

type Props = {
  suspensions: Suspension[];
  suspensionYear: number;
  onSuspensionYearChange: (year: number) => void;
  suspensionForm: SuspensionForm;
  setSuspensionForm: Dispatch<SetStateAction<SuspensionForm>>;
  display: (value: string | null) => string;
  canManage: boolean;
  busy: boolean;
  onRegister: (e: FormEvent) => void;
  onRevoke: (item: Suspension) => void;
};

export function DeadlineSuspensionsSection({
  suspensions,
  suspensionYear,
  onSuspensionYearChange,
  suspensionForm,
  setSuspensionForm,
  display,
  canManage,
  busy,
  onRegister,
  onRevoke,
}: Props) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Suspensões de expediente por tribunal</h2>
          <p>
            Registre portarias de suspensão, período de vigência, tribunal, município e evidência da
            fonte oficial.
          </p>
        </div>
      </div>
      {canManage && (
        <form className="entity-form" onSubmit={onRegister}>
          <label>
            Tribunal
            <input
              required
              maxLength={24}
              value={suspensionForm.tribunalCode}
              onChange={(e) =>
                setSuspensionForm((v) => ({
                  ...v,
                  tribunalCode: e.target.value.toUpperCase(),
                }))
              }
            />
          </label>
          <label>
            UF
            <input
              required
              maxLength={2}
              value={suspensionForm.state}
              onChange={(e) =>
                setSuspensionForm((v) => ({ ...v, state: e.target.value.toUpperCase() }))
              }
            />
          </label>
          <label>
            Cidade (opcional)
            <input
              value={suspensionForm.city}
              onChange={(e) => setSuspensionForm((v) => ({ ...v, city: e.target.value }))}
              placeholder="Em branco: todas as cidades do tribunal"
            />
          </label>
          <label>
            Início
            <input
              type="date"
              required
              value={suspensionForm.from}
              onChange={(e) => setSuspensionForm((v) => ({ ...v, from: e.target.value }))}
            />
          </label>
          <label>
            Fim
            <input
              type="date"
              required
              min={suspensionForm.from || undefined}
              value={suspensionForm.to}
              onChange={(e) => setSuspensionForm((v) => ({ ...v, to: e.target.value }))}
            />
          </label>
          <label className="span-full">
            Motivo
            <input
              required
              minLength={5}
              maxLength={200}
              value={suspensionForm.reason}
              onChange={(e) => setSuspensionForm((v) => ({ ...v, reason: e.target.value }))}
            />
          </label>
          <label className="span-full">
            URL da fonte oficial (HTTPS)
            <input
              required
              type="url"
              pattern="https://.*"
              value={suspensionForm.sourceUrl}
              onChange={(e) => setSuspensionForm((v) => ({ ...v, sourceUrl: e.target.value }))}
            />
          </label>
          <label className="span-full">
            Evidência documental
            <textarea
              required
              minLength={12}
              rows={2}
              value={suspensionForm.evidence}
              onChange={(e) => setSuspensionForm((v) => ({ ...v, evidence: e.target.value }))}
              placeholder="Portaria, resolução, expediente suspenso e conferência documental"
            />
          </label>
          <div className="actions span-full">
            <button disabled={busy} className="primary">
              Cadastrar suspensão
            </button>
          </div>
        </form>
      )}
      <div className="actions">
        <label>
          Ano da consulta
          <input
            type="number"
            min={2000}
            max={2100}
            value={suspensionYear}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (v >= 2000 && v <= 2100) onSuspensionYearChange(v);
            }}
          />
        </label>
      </div>
      {suspensions.length === 0 ? (
        <p className="muted">
          Nenhuma suspensão cadastrada neste ano. Confirme o expediente nas fontes oficiais.
        </p>
      ) : (
        <div className="deadline-rules-list">
          {suspensions.map((item) => (
            <article key={item.id}>
              <div>
                <strong>{item.reason}</strong>
                <p>
                  {item.tribunalCode}/{item.state} · {item.city || 'Todas as cidades'} ·{' '}
                  {display(item.from)} até {display(item.to)}
                </p>
                <p className="muted">{item.evidence}</p>
                <span
                  className={`deadline-status ${item.active ? 'deadline-approved' : 'deadline-cancelled'}`}
                >
                  {item.active ? 'Ativa' : 'Revogada'}
                </span>
              </div>
              {item.active && has('calendar.manage') && (
                <button
                  className="ghost"
                  type="button"
                  disabled={busy}
                  onClick={() => onRevoke(item)}
                >
                  Revogar com justificativa
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="muted">
        Suspensões revogadas continuam registradas para auditoria e deixam de integrar o cálculo. A
        alteração exige revalidação dos calendários atingidos.
      </p>
    </section>
  );
}
