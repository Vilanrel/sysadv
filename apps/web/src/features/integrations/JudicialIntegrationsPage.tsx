import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';

type Source = {
  code: string;
  name: string;
  capability: string;
  documented: boolean;
  requiresCredential: boolean;
  operationalAdapter: boolean;
  legalNote: string;
  documentation: string;
};
type Connection = {
  id: string;
  sourceCode: string;
  environment: string;
  status: string;
  purpose: string;
  tribunal: string | null;
  contractHash?: string | null;
  legalBasis?: string | null;
  config?: Record<string, unknown>;
};
type Job = {
  jobId: string;
  status: string;
  completeness: string;
  received: number;
  inserted: number;
  updated: number;
  duplicates: number;
  unlinked: number;
  nextPage: number;
  error?: string;
  createdAt: string;
  source: string;
};
type Triage = {
  id: string;
  npu: string;
  tribunal: string | null;
  title: string | null;
  updatedAt: string;
};
const defaultConfig = {
  itemsPath: 'items',
  totalPath: 'totalPages',
  fieldMapping: {
    externalId: 'hash',
    npu: 'numeroProcesso',
    content: 'texto',
    tribunal: 'siglaTribunal',
    availableOn: 'dataDisponibilizacao',
    publishedOn: 'dataPublicacao',
    actType: 'tipoComunicacao',
  },
};
const currentDay = () => new Date().toLocaleDateString('sv-SE');
async function apiData(path: string, init?: RequestInit) {
  const response = await apiFetch(path, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}
export function JudicialIntegrationsPage() {
  const { has } = useAuth();
  const [sources, setSources] = useState<Source[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [triage, setTriage] = useState<Triage[]>([]);
  const [metrics, setMetrics] = useState<any>({});
  const [flags, setFlags] = useState({
    dataJudNonCommercialEnabled: false,
    djenContractValidated: false,
  });
  const [notice, setNotice] = useState('');
  const [create, setCreate] = useState({
    sourceCode: 'DJEN',
    purpose: 'Monitoramento de publicações autorizadas',
    environment: 'PRODUCTION',
    tribunal: '',
  });
  const [approving, setApproving] = useState<string | null>(null);
  const [approval, setApproval] = useState({
    authorizationReference: '',
    legalBasis: '',
    contractHash: '',
    termsAccepted: false,
    configText: JSON.stringify(defaultConfig, null, 2),
  });
  const [sync, setSync] = useState({
    connectionId: '',
    from: currentDay(),
    to: currentDay(),
    tribunal: '',
    oabNumber: '',
    oabState: '',
    npu: '',
  });
  const [juris, setJuris] = useState({ connectionId: '', query: '', pagina: 0, tamanho: 10 });
  const [jurisResults, setJurisResults] = useState<any[]>([]);
  const [stj, setStj] = useState({ connectionId: '', q: 'acordaos' });
  const [stjResults, setStjResults] = useState<any[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  async function reload() {
    const [a, b, c, d, e] = await Promise.all([
      apiData('/integracoes/fontes'),
      apiData('/integracoes/conexoes'),
      apiData('/integracoes/jobs'),
      apiData('/integracoes/triagem'),
      apiData('/integracoes/indicadores'),
    ]);
    setSources(a.sources);
    setFlags({
      dataJudNonCommercialEnabled: a.dataJudNonCommercialEnabled,
      djenContractValidated: a.djenContractValidated,
    });
    setConnections(b.connections);
    setJobs(c.jobs);
    setTriage(d.publications);
    setMetrics(e);
  }
  useEffect(() => {
    void reload().catch((e) => setNotice(e.message));
  }, []);
  async function execute(action: () => Promise<unknown>, message: string) {
    try {
      await action();
      setNotice(message);
      await reload();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Falha inesperada');
    }
  }
  async function createConnection(e: FormEvent) {
    e.preventDefault();
    await execute(
      () =>
        apiData('/integracoes/conexoes', {
          method: 'POST',
          body: JSON.stringify({
            ...create,
            tribunal: create.tribunal || undefined,
            config: create.sourceCode === 'DJEN' ? defaultConfig : undefined,
          }),
        }),
      'Conexão criada com status pendente.',
    );
  }
  async function activate(e: FormEvent) {
    e.preventDefault();
    if (!approving) return;
    let config: unknown;
    try {
      config = JSON.parse(approval.configText);
    } catch {
      setNotice('O mapeamento JSON precisa ser válido.');
      return;
    }
    await execute(
      () =>
        apiData(`/integracoes/conexoes/${approving}/ativar`, {
          method: 'POST',
          body: JSON.stringify({ ...approval, config }),
        }),
      'Conexão liberada internamente. Homologação externa ainda depende de evidências.',
    );
    setApproving(null);
  }
  async function queue(e: FormEvent) {
    e.preventDefault();
    await execute(
      () =>
        apiData('/integracoes/sincronizacoes', {
          method: 'POST',
          headers: { 'Idempotency-Key': `djen:${crypto.randomUUID()}` },
          body: JSON.stringify({
            connectionId: sync.connectionId,
            filters: {
              from: sync.from,
              to: sync.to,
              pageSize: 50,
              ...(sync.tribunal ? { tribunal: sync.tribunal.toUpperCase() } : {}),
              ...(sync.oabNumber ? { oabNumber: sync.oabNumber } : {}),
              ...(sync.oabState ? { oabState: sync.oabState.toUpperCase() } : {}),
              ...(sync.npu ? { npu: sync.npu } : {}),
            },
          }),
        }),
      'Sincronização enfileirada. Consulte o estado do job.',
    );
  }
  async function research(e: FormEvent) {
    e.preventDefault();
    try {
      const data = await apiData('/integracoes/jurisprudencia/tjdft/pesquisar', {
        method: 'POST',
        body: JSON.stringify(juris),
      });
      setJurisResults(data.registros);
      setNotice(
        `${data.total} decisões encontradas; ${data.saved} registros conferidos para a biblioteca.`,
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Falha');
    }
  }
  async function catalog(e: FormEvent) {
    e.preventDefault();
    try {
      const params = new URLSearchParams({ connectionId: stj.connectionId, q: stj.q, rows: '10' });
      const data = await apiData(`/integracoes/stj/catalogo?${params}`);
      setStjResults(data.results);
      setNotice(`${data.count} conjuntos no catálogo STJ. Nenhum ZIP foi baixado.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Falha');
    }
  }
  const ready = (code: string) =>
    connections.filter((c) => c.sourceCode === code && c.status === 'READY');
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">SysADV · Justiça brasileira</span>
          <h1>Integrações Judiciais</h1>
          <p>
            Fontes oficiais, credenciamento, publicações, jurisprudência e observabilidade em um só
            lugar.
          </p>
        </div>
        <button className="ghost" onClick={() => void execute(reload, 'Dados atualizados.')}>
          Atualizar
        </button>
      </div>
      <div className="integration-banner">
        <strong>Limites jurídicos:</strong> DataJud bloqueado para exploração comercial. Leitura
        interna não representa ciência processual. Conectores autorizados não equivalem a
        homologação oficial.{' '}
        {flags.dataJudNonCommercialEnabled
          ? 'Modo DataJud não comercial configurado.'
          : 'DataJud desabilitado no servidor.'}{' '}
        {flags.djenContractValidated
          ? 'Contrato DJEN assinalado como validado.'
          : 'DJEN bloqueado até conferir o OpenAPI integral.'}
      </div>
      {notice && (
        <div className="integration-banner" role="status">
          {notice}
        </div>
      )}
      <div className="metrics">
        <article>
          <span>Fontes catalogadas</span>
          <strong>{sources.length}</strong>
          <small>Rotas não são automaticamente ativadas</small>
        </article>
        <article>
          <span>Conexões liberadas</span>
          <strong>{connections.filter((c) => c.status === 'READY').length}</strong>
          <small>Por escritório</small>
        </article>
        <article>
          <span>Publicações para triagem</span>
          <strong>{metrics.unlinked ?? 0}</strong>
          <small>Sem vínculo processual</small>
        </article>
        <article>
          <span>Notificações internas pendentes</span>
          <strong>{metrics.internalNotificationsPending ?? 0}</strong>
          <small>Outbox; sem ciência oficial</small>
        </article>
      </div>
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
      <section className="panel">
        <h2>Conexões por escritório</h2>
        {has('source.manage') && (
          <form className="judicial-toolbar" onSubmit={createConnection}>
            <label>
              Fonte
              <select
                value={create.sourceCode}
                onChange={(e) => setCreate({ ...create, sourceCode: e.target.value })}
              >
                {sources.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Finalidade
              <input
                required
                minLength={8}
                value={create.purpose}
                onChange={(e) => setCreate({ ...create, purpose: e.target.value })}
              />
            </label>
            <label>
              Ambiente
              <select
                value={create.environment}
                onChange={(e) => setCreate({ ...create, environment: e.target.value })}
              >
                <option value="PRODUCTION">Produção</option>
                <option value="HOMOLOGATION">Homologação</option>
              </select>
            </label>
            <label>
              Tribunal (opcional)
              <input
                value={create.tribunal}
                onChange={(e) => setCreate({ ...create, tribunal: e.target.value.toUpperCase() })}
              />
            </label>
            <button className="primary">Criar conexão pendente</button>
          </form>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Fonte</th>
                <th scope="col">Finalidade</th>
                <th scope="col">Ambiente</th>
                <th scope="col">Situação</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {!connections.length ? (
                <tr>
                  <td colSpan={5} className="empty">
                    Nenhuma conexão cadastrada.
                  </td>
                </tr>
              ) : (
                connections.map((c) => (
                  <tr key={c.id}>
                    <td>
                      {c.sourceCode}
                      <small className="judicial-subline">{c.tribunal}</small>
                    </td>
                    <td>{c.purpose}</td>
                    <td>{c.environment}</td>
                    <td>
                      <span className={`status-pill ${c.status === 'READY' ? 'ok' : 'warn'}`}>
                        {c.status}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        {has('source.manage') && c.status !== 'READY' && (
                          <button
                            className="ghost"
                            onClick={() => {
                              setApproving(c.id);
                              setApproval({
                                ...approval,
                                configText: JSON.stringify(c.config || defaultConfig, null, 2),
                                termsAccepted: false,
                              });
                            }}
                          >
                            Revisar liberação
                          </button>
                        )}
                        {has('source.manage') && c.status === 'READY' && (
                          <button
                            className="ghost"
                            onClick={() =>
                              void execute(
                                () =>
                                  apiData(`/integracoes/conexoes/${c.id}/bloquear`, {
                                    method: 'POST',
                                  }),
                                'Conexão bloqueada.',
                              )
                            }
                          >
                            Bloquear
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
        {approving && (
          <form className="judicial-approval" onSubmit={activate}>
            <h3>Registro de aprovação interna</h3>
            <p>
              Informe a referência da autorização, base legal e SHA-256 do contrato conferido. Esse
              registro não substitui credenciamento no órgão.
            </p>
            <div className="judicial-toolbar">
              <label>
                Referência de autorização
                <input
                  required
                  minLength={8}
                  value={approval.authorizationReference}
                  onChange={(e) =>
                    setApproval({ ...approval, authorizationReference: e.target.value })
                  }
                />
              </label>
              <label>
                Base legal / finalidade
                <input
                  required
                  minLength={8}
                  value={approval.legalBasis}
                  onChange={(e) => setApproval({ ...approval, legalBasis: e.target.value })}
                />
              </label>
              <label>
                SHA-256 do contrato
                <input
                  required
                  pattern="[a-fA-F0-9]{64}"
                  value={approval.contractHash}
                  onChange={(e) => setApproval({ ...approval, contractHash: e.target.value })}
                />
              </label>
            </div>
            <label>
              Mapeamento verificado (JSON)
              <textarea
                rows={8}
                value={approval.configText}
                onChange={(e) => setApproval({ ...approval, configText: e.target.value })}
              />
            </label>
            <label className="judicial-check">
              <input
                type="checkbox"
                required
                checked={approval.termsAccepted}
                onChange={(e) => setApproval({ ...approval, termsAccepted: e.target.checked })}
              />{' '}
              Confirmo análise dos termos, autorização e credenciamento aplicáveis.
            </label>
            <div className="row-actions">
              <button className="primary">Registrar análise e habilitar</button>
              <button type="button" className="ghost" onClick={() => setApproving(null)}>
                Cancelar
              </button>
            </div>
          </form>
        )}
      </section>
      <section className="panel">
        <h2>Captura DJEN</h2>
        <p>
          Fila com paginação transacional, republicações e triagem. O contrato e o mapeamento
          precisam estar validados.
        </p>
        <form className="judicial-toolbar" onSubmit={queue}>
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
                        (['partial', 'failed', 'blocked'].includes(j.status) &&
                        has('publication.sync') ? (
                          <button
                            className="ghost"
                            onClick={() =>
                              void execute(
                                () =>
                                  apiData(`/integracoes/jobs/${j.jobId}/retomar`, {
                                    method: 'POST',
                                  }),
                                'Job reenfileirado.',
                              )
                            }
                          >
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
                      <button
                        className="ghost"
                        disabled={!links[p.id]}
                        onClick={() =>
                          void execute(
                            () =>
                              apiData(`/publicacoes/${p.id}/vincular`, {
                                method: 'POST',
                                body: JSON.stringify({
                                  processId: links[p.id],
                                  expectedUpdatedAt: p.updatedAt,
                                }),
                              }),
                            'Publicação vinculada e auditada.',
                          )
                        }
                      >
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
      <section className="panel">
        <h2>Pesquisa de jurisprudência · TJDFT</h2>
        <form className="judicial-toolbar" onSubmit={research}>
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
        <form className="judicial-toolbar" onSubmit={catalog}>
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
