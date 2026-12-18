import { useEffect, useState } from 'react';
import { apiFetch } from '../auth/api';
export function ApiConsumptionPage() {
  const [summary, setSummary] = useState<any>({});
  const [items, setItems] = useState<any[]>([]);
  const [status, setStatus] = useState<any>({});
  const [sources, setSources] = useState<any[]>([]);
  useEffect(() => {
    void Promise.all([
      apiFetch('/integrations/datajud/summary')
        .then((r) => (r.ok ? r.json() : {}))
        .then(setSummary),
      apiFetch('/integrations/datajud/requests?pageSize=50')
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => setItems(d.items || [])),
      apiFetch('/integrations/datajud/status')
        .then((r) => (r.ok ? r.json() : {}))
        .then(setStatus),
      apiFetch('/integrations/sources')
        .then((r) => (r.ok ? r.json() : { sources: [] }))
        .then((d) => setSources(d.sources || [])),
    ]);
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Integrações</span>
          <h1>Consumo da API</h1>
          <p>
            Acompanhamento das consultas judiciais com proveniência e sem exposição de credenciais.
          </p>
        </div>
        <span className={`status-pill ${status.configured ? 'ok' : 'warn'}`}>
          {status.configured ? 'DataJud configurado' : 'DataJud não configurado'}
        </span>
      </div>
      <section className="panel">
        <h2>Fontes Judiciais</h2>
        <p className="muted">
          Catálogo do Judicial Data Gateway. Fontes planejadas não executam coleta nesta versão.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Fonte</th>
                <th scope="col">Status</th>
                <th scope="col">Capacidades</th>
                <th scope="col">Acesso</th>
                <th scope="col">Observação</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.provider}>
                  <td>
                    <strong>{s.label}</strong>
                    <br />
                    <small>{s.provider}</small>
                  </td>
                  <td>
                    <span
                      className={`status-pill ${s.availability === 'ACTIVE' ? 'ok' : s.availability === 'FALLBACK' ? 'warn' : ''}`}
                    >
                      {s.availability}
                    </span>
                  </td>
                  <td>{(s.capabilities || []).join(', ')}</td>
                  <td>
                    {s.publicAccess ? 'Público' : 'Interno'}
                    {s.requiresAuthentication ? ' / autenticação' : ''}
                  </td>
                  <td>{s.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="metrics">
        <article>
          <span>Chamadas hoje</span>
          <strong>{summary.today ?? 0}</strong>
          <small>DataJud</small>
        </article>
        <article>
          <span>Chamadas no mês</span>
          <strong>{summary.month ?? 0}</strong>
          <small>Total</small>
        </article>
        <article>
          <span>Falhas no mês</span>
          <strong>{summary.failedMonth ?? 0}</strong>
          <small>Requer atenção</small>
        </article>
        <article>
          <span>Latência média</span>
          <strong>{summary.averageDurationMs ?? 0} ms</strong>
          <small>Mês atual</small>
        </article>
      </div>
      <section className="panel">
        <h2>Últimas chamadas</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">NPU</th>
                <th scope="col">Finalidade</th>
                <th scope="col">Segmento</th>
                <th scope="col">Tribunal</th>
                <th scope="col">HTTP</th>
                <th scope="col">Resultado</th>
                <th scope="col">Tempo</th>
                <th scope="col">Usuário</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td className="empty" colSpan={9}>
                    Nenhum consumo registrado.
                  </td>
                </tr>
              ) : (
                items.map((i) => (
                  <tr key={i.id}>
                    <td>{new Date(i.createdAt).toLocaleString('pt-BR')}</td>
                    <td>{i.process?.npu || i.npu || '—'}</td>
                    <td>{i.purpose}</td>
                    <td>{i.judicialSegment || '—'}</td>
                    <td>{i.tribunal || i.trt || '—'}</td>
                    <td>{i.httpStatus ?? '—'}</td>
                    <td>
                      <span className={`status-pill ${i.success ? 'ok' : 'error'}`}>
                        {i.success ? (i.found === false ? 'Não localizado' : 'Sucesso') : 'Falha'}
                      </span>
                    </td>
                    <td>{i.durationMs} ms</td>
                    <td>{i.user?.name || 'Sistema'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
