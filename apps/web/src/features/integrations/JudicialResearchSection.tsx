import type { Dispatch, FormEvent, SetStateAction } from 'react';
import type { Connection } from './judicial-model';

/** Pesquisa TJDFT e catálogo STJ da tela judicial, separados da página (R3). */

export type JurisForm = { connectionId: string; query: string; pagina: number; tamanho: number };
export type StjForm = { connectionId: string; q: string };

type Props = {
  ready: (code: string) => Connection[];
  juris: JurisForm;
  setJuris: Dispatch<SetStateAction<JurisForm>>;
  jurisResults: any[];
  onResearch: (e: FormEvent) => void;
  stj: StjForm;
  setStj: Dispatch<SetStateAction<StjForm>>;
  stjResults: any[];
  onCatalog: (e: FormEvent) => void;
};

export function JudicialResearchSection({
  ready,
  juris,
  setJuris,
  jurisResults,
  onResearch,
  stj,
  setStj,
  stjResults,
  onCatalog,
}: Props) {
  return (
    <>
      <section className="panel">
        <h2>Pesquisa de jurisprudência · TJDFT</h2>
        <form className="judicial-toolbar" onSubmit={onResearch}>
          <label>
            Conexão
            <select
              value={juris.connectionId}
              required
              onChange={(e) => setJuris({ ...juris, connectionId: e.target.value })}
            >
              <option value="">Selecione</option>
              {ready('TJDFT_JURISDF').map((c) => (
                <option key={c.id} value={c.id}>
                  {c.environment}
                </option>
              ))}
            </select>
          </label>
          <label>
            Termo
            <input
              required
              minLength={2}
              value={juris.query}
              onChange={(e) => setJuris({ ...juris, query: e.target.value })}
            />
          </label>
          <label>
            Página (a partir de 0)
            <input
              type="number"
              min={0}
              value={juris.pagina}
              onChange={(e) => setJuris({ ...juris, pagina: Number(e.target.value) })}
            />
          </label>
          <button disabled={!juris.connectionId} className="primary">
            Pesquisar
          </button>
        </form>
        {jurisResults.map((r, i) => (
          <article className="judicial-result" key={String(r.uuid ?? i)}>
            <strong>{String(r.processo ?? r.identificador ?? 'Decisão')}</strong>
            <small>{String(r.descricaoOrgaoJulgador ?? 'TJDFT')}</small>
            <p>{String(r.ementa ?? 'Sem ementa').slice(0, 1400)}</p>
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>Dados abertos · STJ</h2>
        <form className="judicial-toolbar" onSubmit={onCatalog}>
          <label>
            Conexão
            <select
              required
              value={stj.connectionId}
              onChange={(e) => setStj({ ...stj, connectionId: e.target.value })}
            >
              <option value="">Selecione</option>
              {ready('STJ_CKAN').map((c) => (
                <option key={c.id} value={c.id}>
                  {c.environment}
                </option>
              ))}
            </select>
          </label>
          <label>
            Pesquisar conjuntos CKAN
            <input
              value={stj.q}
              required
              minLength={2}
              onChange={(e) => setStj({ ...stj, q: e.target.value })}
            />
          </label>
          <button disabled={!stj.connectionId} className="primary">
            Consultar catálogo
          </button>
        </form>
        {stjResults.map((r, i) => (
          <article className="judicial-result" key={String(r.id ?? i)}>
            <strong>{String(r.title ?? r.name ?? 'Conjunto de dados')}</strong>
            <p>{String(r.notes ?? 'Metadados STJ').slice(0, 700)}</p>
          </article>
        ))}
      </section>
    </>
  );
}
