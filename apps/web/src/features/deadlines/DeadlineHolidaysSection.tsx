import type { Dispatch, FormEvent, SetStateAction } from 'react';
import {
  holidayScopeLabels,
  holidaySource,
  type Holiday,
  type HolidayScope,
} from './deadlines-model';

/** Seção de feriados da tela de prazos, separada da página (R3). */

export type HolidayForm = {
  scope: HolidayScope;
  name: string;
  date: string;
  tribunalCode: string;
  state: string;
  city: string;
  sourceUrl: string;
  evidence: string;
};

type Props = {
  holidays: Holiday[];
  holidayYear: number;
  onHolidayYearChange: (year: number) => void;
  holidayForm: HolidayForm;
  setHolidayForm: Dispatch<SetStateAction<HolidayForm>>;
  display: (value: string | null) => string;
  canManage: boolean;
  busy: boolean;
  onRegister: (e: FormEvent) => void;
  onDeactivate: (item: Holiday) => void;
};

export function DeadlineHolidaysSection({
  holidays,
  holidayYear,
  onHolidayYearChange,
  holidayForm,
  setHolidayForm,
  display,
  canManage,
  busy,
  onRegister,
  onDeactivate,
}: Props) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Feriados judiciais e locais</h2>
          <p>
            Registre feriados nacionais, estaduais, do tribunal e municipais, sempre com fonte
            documental. Correções preservam a auditoria.
          </p>
        </div>
      </div>
      {canManage && (
        <form className="entity-form" onSubmit={onRegister}>
          <label>
            Abrangência
            <select
              value={holidayForm.scope}
              onChange={(e) =>
                setHolidayForm((v) => ({ ...v, scope: e.target.value as HolidayScope }))
              }
            >
              {(Object.keys(holidayScopeLabels) as HolidayScope[]).map((key) => (
                <option key={key} value={key}>
                  {holidayScopeLabels[key]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Data do feriado
            <input
              type="date"
              required
              value={holidayForm.date}
              onChange={(e) => setHolidayForm((v) => ({ ...v, date: e.target.value }))}
            />
          </label>
          <label className="span-full">
            Nome do feriado
            <input
              required
              minLength={4}
              maxLength={160}
              value={holidayForm.name}
              onChange={(e) => setHolidayForm((v) => ({ ...v, name: e.target.value }))}
            />
          </label>
          {holidayForm.scope !== 'NATIONAL' && (
            <label>
              UF
              <input
                required
                maxLength={2}
                value={holidayForm.state}
                onChange={(e) =>
                  setHolidayForm((v) => ({ ...v, state: e.target.value.toUpperCase() }))
                }
              />
            </label>
          )}
          {(holidayForm.scope === 'TRIBUNAL' || holidayForm.scope === 'CITY') && (
            <label>
              Tribunal
              <input
                required
                maxLength={24}
                value={holidayForm.tribunalCode}
                onChange={(e) =>
                  setHolidayForm((v) => ({
                    ...v,
                    tribunalCode: e.target.value.toUpperCase(),
                  }))
                }
              />
            </label>
          )}
          {holidayForm.scope === 'CITY' && (
            <label>
              Cidade
              <input
                required
                minLength={2}
                maxLength={100}
                value={holidayForm.city}
                onChange={(e) => setHolidayForm((v) => ({ ...v, city: e.target.value }))}
              />
            </label>
          )}
          <label className="span-full">
            URL da fonte oficial (HTTPS)
            <input
              type="url"
              required
              pattern="https://.*"
              value={holidayForm.sourceUrl}
              onChange={(e) => setHolidayForm((v) => ({ ...v, sourceUrl: e.target.value }))}
              placeholder="https://..."
            />
          </label>
          <label className="span-full">
            Evidência documental
            <textarea
              required
              minLength={12}
              rows={2}
              value={holidayForm.evidence}
              onChange={(e) => setHolidayForm((v) => ({ ...v, evidence: e.target.value }))}
              placeholder="Ato normativo, portaria, calendário ou decisão oficial conferida"
            />
          </label>
          <div className="actions span-full">
            <button className="primary" disabled={busy}>
              Registrar feriado
            </button>
          </div>
        </form>
      )}
      <div className="actions">
        <label>
          Ano da consulta{' '}
          <input
            type="number"
            min={2000}
            max={2100}
            value={holidayYear}
            onChange={(e) => {
              const year = Number(e.target.value);
              if (year >= 2000 && year <= 2100) onHolidayYearChange(year);
            }}
          />
        </label>
      </div>
      {holidays.length === 0 ? (
        <p className="muted">
          Nenhum feriado cadastrado neste ano. Isso não comprova inexistência de feriados.
        </p>
      ) : (
        <div className="deadline-rules-list">
          {holidays.map((item) => (
            <article key={item.id}>
              <div>
                <strong>
                  {item.name} · {display(item.date)}
                </strong>
                <p>
                  {item.tribunalCode ?? 'Todos os tribunais'} · {item.state ?? 'Brasil'} ·{' '}
                  {item.city ?? 'Todas as cidades'}
                </p>
                <p className="muted">{holidaySource(item.notes)}</p>
                <span
                  className={`deadline-status ${item.active ? 'deadline-approved' : 'deadline-cancelled'}`}
                >
                  {item.active ? 'Ativo' : 'Inativo'}
                </span>
              </div>
              {item.active && canManage && (
                <button
                  className="ghost"
                  type="button"
                  disabled={busy}
                  onClick={() => onDeactivate(item)}
                >
                  Desativar
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="muted">
        O registro de um feriado não valida todo o calendário anual. Alterações nos feriados exigem
        revisar os cálculos pendentes.
      </p>
    </section>
  );
}
