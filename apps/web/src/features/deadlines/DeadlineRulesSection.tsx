import { useState } from 'react';
import type { Rule } from './deadlines-model';

/** Seção de regras de contagem da tela de prazos, separada da página (R3). */

export type RuleForm = {
  code: string;
  label: string;
  branch: string;
  nature: string;
  countMode: string;
  quantity: number;
  endRoll: string;
  recess: boolean;
  doubleEligible: boolean;
  trigger: string;
  sourceUrl: string;
  caveat: string;
  active: boolean;
};

type Props = {
  rules: Rule[];
  labels: Record<string, string>;
  canManage: boolean;
  busy: boolean;
  onCreate: (form: RuleForm) => void;
  onApprove: (rule: Rule) => void;
};

export function DeadlineRulesSection({
  rules,
  labels,
  canManage,
  busy,
  onCreate,
  onApprove,
}: Props) {
  const [ruleForm, setRuleForm] = useState<RuleForm>({
    code: '',
    label: '',
    branch: 'CIVIL',
    nature: 'PROCESSUAL',
    countMode: 'BUSINESS_DAYS',
    quantity: 5,
    endRoll: 'NONE',
    recess: true,
    doubleEligible: false,
    trigger: '',
    sourceUrl: '',
    caveat: '',
    active: true,
  });
  const [newRule, setNewRule] = useState(false);
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Regras de contagem</h2>
          <p>Modelos legais e regras internas customizadas, com versões e aprovação.</p>
        </div>
        {canManage && (
          <button className="primary" onClick={() => setNewRule((v) => !v)}>
            {newRule ? 'Fechar' : 'Criar regra'}
          </button>
        )}
      </div>
      {newRule && (
        <form
          className="entity-form"
          onSubmit={(e) => {
            e.preventDefault();
            onCreate(ruleForm);
            setNewRule(false);
          }}
        >
          {(
            [
              ['code', 'Código (letras e underscore)'],
              ['label', 'Título'],
              ['trigger', 'Evento que inicia o prazo'],
              ['sourceUrl', 'URL da fonte legal'],
              ['caveat', 'Exceções / observações'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="span-full">
              {label}
              <input
                required
                value={ruleForm[key]}
                onChange={(e) =>
                  setRuleForm((v) => ({
                    ...v,
                    [key]: key === 'code' ? e.target.value.toUpperCase() : e.target.value,
                  }))
                }
              />
            </label>
          ))}
          <label>
            Ramo
            <select
              value={ruleForm.branch}
              onChange={(e) => setRuleForm((v) => ({ ...v, branch: e.target.value }))}
            >
              {[
                'CIVIL',
                'BUSINESS',
                'CRIMINAL',
                'LABOR',
                'SOCIAL_SECURITY_ADMIN',
                'INSOLVENCY',
              ].map((k) => (
                <option value={k} key={k}>
                  {labels[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Natureza
            <select
              value={ruleForm.nature}
              onChange={(e) => setRuleForm((v) => ({ ...v, nature: e.target.value }))}
            >
              {['PROCESSUAL', 'MATERIAL', 'ADMINISTRATIVE'].map((k) => (
                <option key={k} value={k}>
                  {labels[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Contagem
            <select
              value={ruleForm.countMode}
              onChange={(e) => setRuleForm((v) => ({ ...v, countMode: e.target.value }))}
            >
              {['BUSINESS_DAYS', 'CALENDAR_DAYS', 'YEARS', 'FIXED_EVENT'].map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label>
            Quantidade
            <input
              type="number"
              min={0}
              max={5000}
              value={ruleForm.quantity}
              onChange={(e) => setRuleForm((v) => ({ ...v, quantity: Number(e.target.value) }))}
            />
          </label>
          <label>
            Vencimento
            <select
              value={ruleForm.endRoll}
              onChange={(e) => setRuleForm((v) => ({ ...v, endRoll: e.target.value }))}
            >
              <option value="NONE">Sem prorrogação automática</option>
              <option value="NEXT_BUSINESS">Próximo dia útil</option>
            </select>
          </label>
          <label className="deadline-check">
            <input
              type="checkbox"
              checked={ruleForm.recess}
              onChange={(e) => setRuleForm((v) => ({ ...v, recess: e.target.checked }))}
            />{' '}
            Suspender no recesso 20/12–20/01
          </label>
          <label className="deadline-check">
            <input
              type="checkbox"
              checked={ruleForm.doubleEligible}
              onChange={(e) => setRuleForm((v) => ({ ...v, doubleEligible: e.target.checked }))}
            />{' '}
            Elegível a prazo em dobro
          </label>
          <div className="actions span-full">
            <button className="primary" disabled={busy}>
              Salvar nova versão
            </button>
          </div>
        </form>
      )}
      <div className="deadline-rules-list">
        {rules.map((r) => (
          <article key={`${r.code}-${r.version}`}>
            <div>
              <strong>{r.label}</strong>
              <p>
                {labels[r.branch] ?? r.branch} · {labels[r.nature] ?? r.nature} · versão {r.version}{' '}
                · {r.preset ? 'Modelo de referência' : 'Personalizada'}
              </p>
            </div>
            <div className="actions">
              <span
                className={`deadline-status ${r.approved ? 'deadline-approved' : 'deadline-pending_review'}`}
              >
                {r.approved ? 'Disponível' : 'Não aprovada'}
              </span>
              {!r.approved && r.id && canManage && (
                <button className="ghost" onClick={() => onApprove(r)}>
                  Aprovar
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
