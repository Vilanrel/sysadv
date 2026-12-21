import type { TemplateSummary } from './templates-model';

/** Biblioteca de modelos da tela de documentos, separada da página (R3). */

type Props = {
  filtered: TemplateSummary[];
  query: string;
  onQueryChange: (query: string) => void;
  selectedId: string | undefined;
  onOpen: (id: string) => void;
};

export function TemplatesLibrarySection({
  filtered,
  query,
  onQueryChange,
  selectedId,
  onOpen,
}: Props) {
  return (
    <aside className="panel templates-list">
      <div className="panel-head">
        <h2>Biblioteca</h2>
        <span className="template-count">{filtered.length}</span>
      </div>
      <input
        aria-label="Pesquisar modelos"
        placeholder="Buscar nome ou categoria"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
      />
      <div className="template-list-items">
        {filtered.length === 0 ? (
          <p className="muted">Nenhum modelo cadastrado.</p>
        ) : (
          filtered.map((item) => (
            <button
              key={item.id}
              className={`template-list-item ${selectedId === item.id ? 'active' : ''}`}
              onClick={() => onOpen(item.id)}
            >
              <span className="template-category">{item.category}</span>
              <strong>{item.name}</strong>
              <small>
                Versao {item.version} • {new Date(item.updatedAt).toLocaleDateString('pt-BR')}
              </small>
            </button>
          ))
        )}
      </div>
    </aside>
  );
}
