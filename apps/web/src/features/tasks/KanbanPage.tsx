import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';
import { useFeedback } from '../../components/feedback';
type Card = {
  id: string;
  title: string;
  priority: string;
  status: string;
  dueAt: string | null;
  assignedTo?: { id: string; name: string } | null;
  checklist: { id: string; completed: boolean }[];
  process?: { id: string; npu: string } | null;
};
type Column = {
  id: string;
  name: string;
  position: number;
  mappedStatus?: string | null;
  tasks: Card[];
};
type Board = { id: string; name: string; isDefault: boolean; columns: Column[] };
export function KanbanPage() {
  const { has, user } = useAuth();
  const [boards, setBoards] = useState<Board[]>([]);
  const [boardId, setBoardId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const { prompt, toast } = useFeedback();
  const [dropTarget, setDropTarget] = useState('');
  const load = useCallback(async () => {
    try {
      const r = await apiFetch('/kanban/boards');
      if (!r.ok) throw new Error();
      const data = (await r.json()) as Board[];
      setBoards(data);
      setBoardId((id) => (id && data.some((b) => b.id === id) ? id : data[0]?.id || ''));
    } catch {
      setError('Não foi possível carregar o quadro Kanban.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const board = boards.find((b) => b.id === boardId);
  /** Movimento otimista: o cartão muda de coluna na hora; em caso de erro o quadro volta ao estado do servidor. */
  async function move(taskId: string, columnId: string) {
    if (!has('task.write')) return;
    setBusy(true);
    setError('');
    setNotice('');
    const snapshot = boards;
    setBoards((current) => {
      const moved = current
        .flatMap((b) => b.columns)
        .flatMap((c) => c.tasks)
        .find((t) => t.id === taskId);
      if (!moved) return current;
      return current.map((b) => ({
        ...b,
        columns: b.columns.map((c) => {
          const tasks = c.tasks.filter((t) => t.id !== taskId);
          return { ...c, tasks: c.id === columnId ? [...tasks, moved] : tasks };
        }),
      }));
    });
    try {
      const r = await apiFetch(`/tasks/${taskId}/move`, {
        method: 'POST',
        body: JSON.stringify({ columnId }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'ERROR');
      toast('Cartão movido e histórico atualizado.');
      void load();
    } catch (e) {
      setBoards(snapshot);
      setError(
        e instanceof Error && e.message === 'CHECKLIST_INCOMPLETE'
          ? 'A tarefa tem itens obrigatórios pendentes.'
          : `Não foi possível movimentar o cartão (${e instanceof Error ? e.message : 'ERROR'}).`,
      );
    } finally {
      setBusy(false);
    }
  }
  async function addBoard() {
    const name = await prompt({
      title: 'Novo quadro Kanban',
      input: { label: 'Nome do quadro', required: true },
      confirmLabel: 'Criar quadro',
    });
    if (!name?.trim()) return;
    setBusy(true);
    try {
      const r = await apiFetch('/kanban/boards', {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
      const item = await r.json();
      if (!r.ok) throw new Error(item.error);
      await load();
      setBoardId(item.id);
    } catch (e) {
      setError(`Não foi possível criar o quadro: ${e instanceof Error ? e.message : 'ERROR'}`);
    } finally {
      setBusy(false);
    }
  }
  async function addColumn() {
    if (!board) return;
    const name = await prompt({
      title: `Nova coluna em ${board.name}`,
      input: { label: 'Nome da coluna', required: true },
      confirmLabel: 'Criar coluna',
    });
    if (!name?.trim()) return;
    setBusy(true);
    try {
      const r = await apiFetch(`/kanban/boards/${board.id}/columns`, {
        method: 'POST',
        body: JSON.stringify({ name, mappedStatus: null }),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      await load();
    } catch (e) {
      setError(`Não foi possível criar a coluna: ${e instanceof Error ? e.message : 'ERROR'}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Produtividade visual · RF-KAN</span>
          <h1>Quadro Kanban</h1>
          <p>
            Mova tarefas entre etapas; as alterações ficam registradas e são preservadas ao
            atualizar a página.
          </p>
        </div>
        <div className="actions">
          <Link className="ghost link-button" to="/tasks">
            Lista de tarefas
          </Link>
          {has('task.manage') && (
            <button className="ghost" onClick={() => void addBoard()} disabled={busy}>
              + Novo quadro
            </button>
          )}
        </div>
      </div>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <p className="notice-success" role="status">
          {notice}
        </p>
      )}
      <section className="kanban-toolbar panel">
        <label>
          Quadro
          <select value={boardId} onChange={(e) => setBoardId(e.target.value)}>
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="check-inline">
          <input
            type="checkbox"
            checked={onlyMine}
            onChange={(e) => setOnlyMine(e.target.checked)}
          />{' '}
          Somente minhas tarefas atribuídas
        </label>
        <div className="actions">
          {has('task.manage') && board && (
            <button className="ghost" disabled={busy} onClick={() => void addColumn()}>
              + Coluna
            </button>
          )}
          <button className="ghost" onClick={() => void load()} disabled={busy}>
            Atualizar
          </button>
        </div>
      </section>
      {!board ? (
        <section className="panel">
          <p className="muted">Nenhum quadro cadastrado.</p>
        </section>
      ) : (
        <div
          className="kanban-board"
          role="region"
          tabIndex={0}
          aria-description="Deslize horizontalmente ou use as setas para percorrer as colunas. As tarefas também podem ser movidas pelos seletores."
          aria-label={`Quadro ${board.name}`}
        >
          {board.columns.map((column) => (
            <section
              className={`kanban-column${dropTarget === column.id ? ' is-drop-target' : ''}`}
              key={column.id}
              aria-label={column.name}
              onDragOver={(e) => {
                if (has('task.write')) {
                  e.preventDefault();
                  if (dropTarget !== column.id) setDropTarget(column.id);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropTarget('');
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDropTarget('');
                const id = e.dataTransfer.getData('text/plain');
                if (id) void move(id, column.id);
              }}
            >
              <div className="kanban-column-head">
                <h2>{column.name}</h2>
                <span>{column.tasks.length}</span>
              </div>
              <div className="kanban-cards">
                {column.tasks
                  .filter((t) => !onlyMine || t.assignedTo?.id === user?.id)
                  .map((t) => (
                    <article
                      className="kanban-card"
                      key={t.id}
                      draggable={has('task.write') && !busy}
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
                    >
                      <div className="kanban-card-top">
                        <span className={`priority-chip priority-${t.priority.toLowerCase()}`}>
                          {t.priority}
                        </span>
                        <span className="muted">
                          {t.checklist.filter((x) => x.completed).length}/{t.checklist.length}
                        </span>
                      </div>
                      <h3>{t.title}</h3>
                      {t.process && (
                        <Link to={`/processes/${t.process.id}`} className="muted">
                          {t.process.npu}
                        </Link>
                      )}
                      <div className="kanban-card-meta">
                        <small>{t.assignedTo?.name || 'Não atribuída'}</small>
                        <small
                          className={t.dueAt && new Date(t.dueAt) < new Date() ? 'text-danger' : ''}
                        >
                          {t.dueAt ? new Date(t.dueAt).toLocaleDateString('pt-BR') : 'Sem prazo'}
                        </small>
                      </div>
                      {has('task.write') && (
                        <label className="kanban-move">
                          Mover para
                          <select
                            aria-label={`Mover ${t.title} para outra coluna`}
                            value={column.id}
                            disabled={busy}
                            onChange={(e) => void move(t.id, e.target.value)}
                          >
                            {boards.map((b) => (
                              <optgroup key={b.id} label={b.name}>
                                {b.columns.map((c) => (
                                  <option value={c.id} key={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </label>
                      )}
                    </article>
                  ))}
                {column.tasks.length === 0 && (
                  <p className="muted kanban-empty">Arraste cartões para esta coluna</p>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
      <p className="muted compact-meta">
        Você também pode mover os cartões pelos seletores, sem arrastar. Cada coluna pode mapear um
        status; completar tarefas exige concluir o checklist obrigatório.
      </p>
    </>
  );
}
