import type { Dispatch, SetStateAction } from 'react';
import { Link } from 'react-router-dom';
import type { Triage } from './judicial-model';

/** Triagem de publicações sem vínculo da tela judicial, separada da página (R3). */

type Props = {
  triage: Triage[];
  links: Record<string, string>;
  setLinks: Dispatch<SetStateAction<Record<string, string>>>;
  onLink: (item: Triage) => void;
};

export function JudicialTriageSection({ triage, links, setLinks, onLink }: Props) {
  return (
    <section className="panel">
      <h2>Publicações sem vínculo — triagem</h2>
      <p>
        Nenhum vínculo é criado por semelhança de nomes. A vinculação requer número do processo
        idêntico e versão atual.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">NPU</th>
              <th scope="col">Tribunal</th>
              <th scope="col">Publicação</th>
              <th scope="col">Processo do escritório (ID)</th>
              <th scope="col">Ação</th>
            </tr>
          </thead>
          <tbody>
            {!triage.length ? (
              <tr>
                <td colSpan={5} className="empty">
                  Sem publicações pendentes.
                </td>
              </tr>
            ) : (
              triage.map((p) => (
                <tr key={p.id}>
                  <td>{p.npu}</td>
                  <td>{p.tribunal || '—'}</td>
                  <td>{p.title || 'Publicação'}</td>
                  <td>
                    <input
                      aria-label={`Processo para ${p.npu}`}
                      value={links[p.id] || ''}
                      onChange={(e) => setLinks({ ...links, [p.id]: e.target.value })}
                    />
                  </td>
                  <td>
                    <button className="ghost" disabled={!links[p.id]} onClick={() => onLink(p)}>
                      Vincular
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p>
        <Link to="/publications">Abrir módulo de publicações</Link>
      </p>
    </section>
  );
}
