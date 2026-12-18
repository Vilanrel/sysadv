import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiJson } from '../auth/api';
import { useFeedback } from '../../components/feedback';

export interface ProcessTag {
  id: string;
  name: string;
  color: string;
  _count?: { processes: number };
}

export function TagChips({ tags }: { tags?: Array<{ tag: ProcessTag }> }) {
  if (!tags?.length) return <span className="cell-muted">—</span>;
  return (
    <span className="tag-chips">
      {tags.map(({ tag }) => (
        <span
          key={tag.id}
          className="tag-chip"
          style={{ borderColor: tag.color, color: tag.color }}
        >
          {tag.name}
        </span>
      ))}
    </span>
  );
}

export function useProcessTags() {
  return useQuery({
    queryKey: ['process-tags'],
    queryFn: () => apiJson<ProcessTag[]>('/processes/tags'),
  });
}

/** Painel para atribuir etiquetas a um processo e criar novas no catálogo. */
export function ProcessTagsPanel({
  processId,
  currentTagIds,
  onClose,
}: {
  processId: string;
  currentTagIds: string[];
  onClose: () => void;
}) {
  const client = useQueryClient();
  const { toast } = useFeedback();
  const catalog = useProcessTags();
  const [selected, setSelected] = useState<string[]>(currentTagIds);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#2563eb');

  const invalidate = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ['processes'] }),
      client.invalidateQueries({ queryKey: ['process-tags'] }),
    ]);

  const save = useMutation({
    mutationFn: () =>
      apiJson(`/processes/${processId}/tags`, {
        method: 'PUT',
        body: JSON.stringify({ tagIds: selected }),
      }),
    onSuccess: async () => {
      toast('Etiquetas atualizadas.');
      await invalidate();
      onClose();
    },
    onError: () => toast('Não foi possível salvar as etiquetas.', 'error'),
  });

  const create = useMutation({
    mutationFn: () =>
      apiJson<ProcessTag>('/processes/tags', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), color }),
      }),
    onSuccess: async (tag) => {
      setName('');
      setSelected((current) => [...current, tag.id]);
      await client.invalidateQueries({ queryKey: ['process-tags'] });
    },
    onError: () => toast('Não foi possível criar a etiqueta (nome já existe?).', 'error'),
  });

  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );

  return (
    <section className="panel office-edit-panel" aria-label="Etiquetas do processo">
      <div className="panel-head">
        <h2>Etiquetas do processo</h2>
        <button className="ghost" type="button" onClick={onClose}>
          Fechar
        </button>
      </div>
      {catalog.isPending ? (
        <p>Carregando etiquetas…</p>
      ) : catalog.isError ? (
        <p className="alert" role="alert">
          Não foi possível carregar o catálogo de etiquetas.
        </p>
      ) : (
        <>
          <div className="tag-options">
            {(catalog.data ?? []).map((tag) => (
              <label key={tag.id} className="tag-option">
                <input
                  type="checkbox"
                  checked={selected.includes(tag.id)}
                  onChange={() => toggle(tag.id)}
                />
                <span className="tag-chip" style={{ borderColor: tag.color, color: tag.color }}>
                  {tag.name}
                </span>
              </label>
            ))}
            {(catalog.data ?? []).length === 0 && (
              <p className="muted">Nenhuma etiqueta no catálogo ainda. Crie a primeira abaixo.</p>
            )}
          </div>
          <form
            className="office-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim().length >= 2) create.mutate();
            }}
          >
            <label>
              Nova etiqueta
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                placeholder="Ex.: Urgente, Acordo, Trabalhista"
              />
            </label>
            <label>
              Cor
              <input
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
              />
            </label>
            <div className="office-form-actions">
              <button className="ghost" type="submit" disabled={create.isPending}>
                Criar etiqueta
              </button>
              <button
                className="primary"
                type="button"
                disabled={save.isPending}
                onClick={() => save.mutate()}
              >
                Salvar etiquetas
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
