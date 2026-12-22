import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { fresh } from './finance-model';
import type { Entry } from './finance-model';
import { PersonLookup, Selection, useOfficeReferences } from './OfficeShared';

/** Formulário de lançamento financeiro, separado da página (R3). */

export type FinanceForm = typeof fresh;

type Props = {
  editing: Entry | null;
  form: FinanceForm;
  setForm: Dispatch<SetStateAction<FinanceForm>>;
  busy: boolean;
  onClose: () => void;
  onSave: (e: FormEvent) => void;
};

export function FinanceEditSection({ editing, form, setForm, busy, onClose, onSave }: Props) {
  const refs = useOfficeReferences();
  return (
    <section className="panel office-edit-panel">
      <div className="panel-head">
        <h2>{editing ? 'Editar lançamento' : 'Novo lançamento financeiro'}</h2>
        <button className="ghost" onClick={() => onClose()}>
          Fechar
        </button>
      </div>
      <form className="office-form" onSubmit={(e) => onSave(e)}>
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
          <button type="button" className="ghost" onClick={() => onClose()}>
            Cancelar
          </button>
        </div>
      </form>
    </section>
  );
}
