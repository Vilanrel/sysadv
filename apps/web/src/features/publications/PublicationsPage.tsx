import { useEffect, useState } from 'react';
import { useFeedback } from '../../components/feedback';
import { Link } from 'react-router-dom';
import { apiFetch } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';
import { displayPublicationDate } from './publication-date';
export function PublicationsPage() {
  const fb = useFeedback();
  const { has } = useAuth();
  const [taskAction, setTaskAction] = useState('');
  async function createTaskFromPublication(publication: any) {
    setTaskAction(publication.id);
    const r = await apiFetch(`/publications/${publication.id}/tasks`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const data = await r.json().catch(() => ({}));
    fb.toast(
      r.ok
        ? data.created
          ? 'Tarefa de triagem criada.'
          : 'Já existe tarefa de triagem para esta publicação.'
        : `Não foi possível criar tarefa: ${data.error ?? r.status}`,
    );
    setTaskAction('');
  }

  const [items, setItems] = useState<any[]>([]);
  const [filters, setFilters] = useState({ npu: '', q: '', tribunal: '', actType: '' });
  const [selected, setSelected] = useState<any>();
  async function load() {
    const qs = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => Boolean(v)) as [string, string][],
    );
    const r = await apiFetch(`/publications?${qs}`);
    if (r.ok) setItems(await r.json());
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Judicial Data Gateway</span>
          <h1>Publicações Oficiais</h1>
          <p>
            Publicações vinculadas aos processos, preservando a origem e a correlação com
            movimentações.
          </p>
        </div>
      </div>
      <section className="panel">
        <div className="filters">
          <input
            placeholder="NPU"
            value={filters.npu}
            onChange={(e) => setFilters({ ...filters, npu: e.target.value })}
          />
          <input
            placeholder="Parte, advogado ou conteúdo"
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          />
          <input
            placeholder="Tribunal"
            value={filters.tribunal}
            onChange={(e) => setFilters({ ...filters, tribunal: e.target.value })}
          />
          <input
            placeholder="Tipo de ato"
            value={filters.actType}
            onChange={(e) => setFilters({ ...filters, actType: e.target.value })}
          />
          <button className="primary" onClick={() => void load()}>
            Pesquisar
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Publicação</th>
                <th scope="col">NPU</th>
                <th scope="col">Fonte</th>
                <th scope="col">Tipo</th>
                <th scope="col">Tribunal</th>
                <th scope="col">Partes / Advogados</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty">
                    Nenhuma publicação localizada.
                  </td>
                </tr>
              ) : (
                items.map((i) => (
                  <tr key={i.id}>
                    <td>{displayPublicationDate(i.publishedOn, i.publishedAt)}</td>
                    <td>
                      {i.process ? <Link to={`/processes/${i.process.id}`}>{i.npu}</Link> : i.npu}
                    </td>
                    <td>{i.source?.name || 'Importação'}</td>
                    <td>
                      <span className="status-pill">{i.actType}</span>
                    </td>
                    <td>{i.tribunal || '—'}</td>
                    <td>
                      {[
                        ...(i.parties || []).map((p: any) => p.name),
                        ...(i.lawyers || []).map(
                          (a: any) => `${a.name}${a.oabNumber ? ` OAB ${a.oabNumber}` : ''}`,
                        ),
                      ]
                        .slice(0, 3)
                        .join(' · ') || '—'}
                    </td>
                    <td>
                      <div className="row-actions">
                        <button className="ghost" onClick={() => setSelected(i)}>
                          Detalhes
                        </button>
                        {has('task.write') && (
                          <button
                            className="ghost"
                            disabled={taskAction === i.id}
                            onClick={() => void createTaskFromPublication(i)}
                          >
                            Criar tarefa
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
      {selected && (
        <section className="panel publication-detail">
          <div className="panel-head">
            <div>
              <span className="eyebrow">{selected.source?.name || 'Fonte oficial'}</span>
              <h2>{selected.title || selected.actType}</h2>
            </div>
            <button className="ghost" onClick={() => setSelected(undefined)}>
              Fechar
            </button>
          </div>
          <div className="detail-grid">
            <div>
              <span>NPU</span>
              <strong>{selected.npu}</strong>
            </div>
            <div>
              <span>Tribunal</span>
              <strong>{selected.tribunal || '—'}</strong>
            </div>
            <div>
              <span>Órgão julgador</span>
              <strong>{selected.judgingBody || '—'}</strong>
            </div>
            <div>
              <span>Publicação</span>
              <strong>{displayPublicationDate(selected.publishedOn, selected.publishedAt)}</strong>
            </div>
          </div>
          <div className="publication-content">{selected.content}</div>
        </section>
      )}
    </>
  );
}
