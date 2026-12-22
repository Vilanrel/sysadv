import type { Dispatch, FormEvent, SetStateAction } from 'react';
import type { Connection, Job } from './judicial-model';

/** Captura DJEN e histórico de jobs da tela judicial, separados da página (R3). */

export type SyncForm = {
  connectionId: string;
  from: string;
  to: string;
  tribunal: string;
  oabNumber: string;
  oabState: string;
  npu: string;
};

type Props = {
  ready: (code: string) => Connection[];
  sync: SyncForm;
  setSync: Dispatch<SetStateAction<SyncForm>>;
  jobs: Job[];
  canSync: boolean;
  onQueue: (e: FormEvent) => void;
  onResume: (job: Job) => void;
};

export function JudicialDjenSection({
  ready,
  sync,
  setSync,
  jobs,
  canSync,
  onQueue,
  onResume,
}: Props) {
  return (
    <section className="panel">
      <h2>Captura DJEN</h2>
      <p>
        Fila com paginação transacional, republicações e triagem. O contrato e o mapeamento precisam
        estar validados.
      </p>
      <form className="judicial-toolbar" onSubmit={onQueue}>
        <label>
          Conexão DJEN
          <select
            required
            value={sync.connectionId}
            onChange={(e) => setSync({ ...sync, connectionId: e.target.value })}
          >
            <option value="">Selecione</option>
            {ready('DJEN').map((c) => (
              <option key={c.id} value={c.id}>
                {c.environment} · {c.tribunal || 'Todos os tribunais'}
              </option>
            ))}
          </select>
        </label>
        <label>
          De
          <input
            type="date"
            required
            value={sync.from}
            onChange={(e) => setSync({ ...sync, from: e.target.value })}
          />
        </label>
        <label>
          Até
          <input
            type="date"
            required
            value={sync.to}
            onChange={(e) => setSync({ ...sync, to: e.target.value })}
          />
        </label>
        <label>
          Tribunal
          <input
            placeholder="TJSP"
            value={sync.tribunal}
            onChange={(e) => setSync({ ...sync, tribunal: e.target.value })}
          />
        </label>
        <label>
          OAB
          <input
            value={sync.oabNumber}
            onChange={(e) => setSync({ ...sync, oabNumber: e.target.value })}
          />
        </label>
        <label>
          UF OAB
          <input
            maxLength={2}
            value={sync.oabState}
            onChange={(e) => setSync({ ...sync, oabState: e.target.value })}
          />
        </label>
        <button disabled={!sync.connectionId} className="primary">
          Enfileirar captura
        </button>
      </form>
      <h3>Histórico de jobs</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">Status</th>
              <th scope="col">Completude</th>
              <th scope="col">Recebidos</th>
              <th scope="col">Novos</th>
              <th scope="col">Revisões</th>
              <th scope="col">Duplicados</th>
              <th scope="col">Triagem</th>
              <th scope="col">Falha / ação</th>
            </tr>
          </thead>
          <tbody>
            {!jobs.length ? (
              <tr>
                <td colSpan={9} className="empty">
                  Sem jobs de integração.
                </td>
              </tr>
            ) : (
              jobs.map((j) => (
                <tr key={j.jobId}>
                  <td>{new Date(j.createdAt).toLocaleString('pt-BR')}</td>
                  <td>
                    <span className="status-pill">{j.status}</span>
                  </td>
                  <td>{j.completeness}</td>
                  <td>{j.received}</td>
                  <td>{j.inserted}</td>
                  <td>{j.updated}</td>
                  <td>{j.duplicates}</td>
                  <td>{j.unlinked}</td>
                  <td>
                    {j.error ||
                      (['partial', 'failed', 'blocked'].includes(j.status) && canSync ? (
                        <button className="ghost" onClick={() => onResume(j)}>
                          Retomar
                        </button>
                      ) : (
                        '—'
                      ))}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
