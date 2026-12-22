import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';
import {
  Source,
  Connection,
  Job,
  Triage,
  defaultConfig,
  currentDay,
  apiData,
} from './judicial-model';
import { JudicialCatalogSection } from './JudicialCatalogSection';
import { JudicialResearchSection } from './JudicialResearchSection';
import { JudicialTriageSection } from './JudicialTriageSection';
import { JudicialDjenSection } from './JudicialDjenSection';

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
      <JudicialCatalogSection sources={sources} />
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
      <JudicialDjenSection
        ready={ready}
        sync={sync}
        setSync={setSync}
        jobs={jobs}
        canSync={has('publication.sync')}
        onQueue={queue}
        onResume={(j) =>
          void execute(
            () => apiData(`/integracoes/jobs/${j.jobId}/retomar`, { method: 'POST' }),
            'Job reenfileirado.',
          )
        }
      />
      <JudicialTriageSection
        triage={triage}
        links={links}
        setLinks={setLinks}
        onLink={(p) =>
          void execute(
            () =>
              apiData(`/publicacoes/${p.id}/vincular`, {
                method: 'POST',
                body: JSON.stringify({ processId: links[p.id], expectedUpdatedAt: p.updatedAt }),
              }),
            'Publicação vinculada e auditada.',
          )
        }
      />
      <JudicialResearchSection
        ready={ready}
        juris={juris}
        setJuris={setJuris}
        jurisResults={jurisResults}
        onResearch={research}
        stj={stj}
        setStj={setStj}
        stjResults={stjResults}
        onCatalog={catalog}
      />
    </>
  );
}
