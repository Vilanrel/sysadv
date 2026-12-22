import type { Source } from './judicial-model';

/** Catálogo de fontes oficiais da tela judicial, separado da página (R3). */

export function JudicialCatalogSection({ sources }: { sources: Source[] }) {
  return (
    <section className="panel">
      <h2>Catálogo de fontes oficiais</h2>
      <p className="muted">
        Catálogo documental da versão 1.0. Fontes condicionadas não executam atos processuais.
      </p>
      <div className="source-cards">
        {sources.map((s) => (
          <article className="source-card" key={s.code}>
            <div className="source-card-head">
              <div>
                <strong>{s.name}</strong>
                <small>
                  {s.code} · {s.capability}
                </small>
              </div>
              <span className={`status-pill ${s.operationalAdapter ? 'warn' : ''}`}>
                {s.operationalAdapter ? 'Adapter disponível' : 'Credenciamento pendente'}
              </span>
            </div>
            <p>{s.legalNote}</p>
            <a href={s.documentation} target="_blank" rel="noreferrer">
              Referência oficial
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
