import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { types } from './agenda-model';
import type { EventForm } from './agenda-model';

/** Formulário de compromisso da agenda, separado da página (R3). */

type Props = {
  editingId: string | null;
  form: EventForm;
  setForm: Dispatch<SetStateAction<EventForm>>;
  users: { id: string; name: string }[];
  processes: { id: string; npu: string }[];
  busy: boolean;
  onClose: () => void;
  onSave: (e: FormEvent) => void;
  onCancelEvent: () => void;
};

export function AgendaEventSection({
  editingId,
  form,
  setForm,
  users,
  processes,
  busy,
  onClose,
  onSave,
  onCancelEvent,
}: Props) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{editingId ? 'Alterar compromisso' : 'Novo compromisso'}</h2>
        <button className="ghost" onClick={() => onClose()}>
          Fechar
        </button>
      </div>
      <form className="entity-form" onSubmit={(e) => onSave(e)}>
        <label className="span-full">
          Título *
          <input
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </label>
        <label>
          Tipo
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            {['HEARING', 'MEETING', 'DEADLINE', 'OTHER'].map((k) => (
              <option key={k} value={k}>
                {types[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Responsável
          <select
            value={form.responsibleId}
            onChange={(e) => setForm({ ...form, responsibleId: e.target.value })}
          >
            <option value="">Sem atribuição</option>
            {users.map((u) => (
              <option value={u.id} key={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Início *
          <input
            type="datetime-local"
            required
            value={form.startsAt}
            onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
          />
        </label>
        <label>
          Término
          <input
            type="datetime-local"
            value={form.endsAt}
            onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
          />
        </label>
        <label>
          Processo
          <select
            value={form.processId}
            onChange={(e) => setForm({ ...form, processId: e.target.value })}
          >
            <option value="">Sem processo</option>
            {processes.map((p) => (
              <option value={p.id} key={p.id}>
                {p.npu}
              </option>
            ))}
          </select>
        </label>
        <label>
          Local
          <input
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
          />
        </label>
        <label className="span-full">
          Link da reunião
          <input
            type="url"
            placeholder="https://"
            value={form.meetingUrl}
            onChange={(e) => setForm({ ...form, meetingUrl: e.target.value })}
          />
        </label>
        <label className="span-full">
          Orientações
          <textarea
            rows={3}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </label>
        <div className="actions span-full">
          <button className="primary" type="submit" disabled={busy}>
            Salvar
          </button>
          {editingId && (
            <button
              className="danger"
              type="button"
              disabled={busy}
              onClick={() => onCancelEvent()}
            >
              Cancelar evento
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
