import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { PRIORITY, blank } from './tasks-model';
import type { Priority } from './tasks-model';

/** Formulário de cadastro de tarefa, separado da página (R3). */

export type TaskDraft = typeof blank;

type Props = {
  draft: TaskDraft;
  setDraft: Dispatch<SetStateAction<TaskDraft>>;
  users: { id: string; name: string }[];
  processes: { id: string; npu: string }[];
  people: { id: string; name: string }[];
  canReadPeople: boolean;
  busy: string | null;
  onClose: () => void;
  onCreate: (e: FormEvent) => void;
};

export function TasksCreateSection({
  draft,
  setDraft,
  users,
  processes,
  people,
  canReadPeople,
  busy,
  onClose,
  onCreate,
}: Props) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Cadastrar tarefa</h2>
        <button className="ghost" onClick={() => onClose()}>
          Fechar
        </button>
      </div>
      <form className="entity-form" onSubmit={(e) => onCreate(e)}>
        <label className="span-full">
          Título *
          <input
            required
            minLength={2}
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </label>
        <label>
          Prioridade
          <select
            value={draft.priority}
            onChange={(e) => setDraft({ ...draft, priority: e.target.value as Priority })}
          >
            {Object.entries(PRIORITY).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Prazo previsto
          <input
            type="datetime-local"
            value={draft.dueAt}
            onChange={(e) => setDraft({ ...draft, dueAt: e.target.value })}
          />
        </label>
        <label>
          Responsável
          <select
            value={draft.assignedToId}
            onChange={(e) => setDraft({ ...draft, assignedToId: e.target.value })}
          >
            <option value="">Não atribuído</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Processo
          <select
            value={draft.processId}
            onChange={(e) => setDraft({ ...draft, processId: e.target.value })}
          >
            <option value="">Sem vínculo</option>
            {processes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.npu}
              </option>
            ))}
          </select>
        </label>
        {canReadPeople && (
          <label>
            Pessoa
            <select
              value={draft.personId}
              onChange={(e) => setDraft({ ...draft, personId: e.target.value })}
            >
              <option value="">Sem vínculo</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="span-full">
          Descrição
          <textarea
            rows={3}
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          />
        </label>
        <button type="submit" className="primary" disabled={busy === 'create'}>
          Salvar tarefa
        </button>
      </form>
    </section>
  );
}
