import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../auth/api';

type SourceForm = {
  code: string;
  name: string;
  type: string;
  description: string;
  environment: string;
  status: string;
  priority: number | string;
  baseUrl: string;
  authType: string;
  timeoutMs: number | string;
  retryCount: number | string;
  backoffMs: number | string;
  rateLimitPerMinute: number | string;
  rateLimitPerHour: number | string;
  rateLimitPerDay: number | string;
  syncMode: string;
  syncIntervalMinutes: number | string;
  lookbackDays: number | string;
  pageSize: number | string;
  headersText: string;
  settingsText: string;
};
const blank: SourceForm = {
  code: '',
  name: '',
  type: 'REST_API',
  description: '',
  environment: 'PRODUCTION',
  status: 'INACTIVE',
  priority: 100,
  baseUrl: '',
  authType: 'NONE',
  timeoutMs: 30000,
  retryCount: 3,
  backoffMs: 2000,
  rateLimitPerMinute: '',
  rateLimitPerHour: '',
  rateLimitPerDay: '',
  syncMode: 'MANUAL',
  syncIntervalMinutes: '',
  lookbackDays: 30,
  pageSize: 100,
  headersText: '{}',
  settingsText: '{}',
};
const num = (v: number | string) => (v === '' ? undefined : Number(v));
export function DataSourcesPage() {
  const [sources, setSources] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [requests, setRequests] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>();
  const [form, setForm] = useState<SourceForm>(blank);
  const [secret, setSecret] = useState({ secretType: 'API_KEY', value: '' });
  const [message, setMessage] = useState('');
  async function load() {
    const [a, b, c] = await Promise.all([
      apiFetch('/data-sources'),
      apiFetch('/integrations/datajud/summary'),
      apiFetch('/integrations/datajud/requests?pageSize=20'),
    ]);
    if (a.ok) setSources(await a.json());
    if (b.ok) setSummary(await b.json());
    if (c.ok) setRequests((await c.json()).items || []);
  }
  useEffect(() => {
    void load();
  }, []);
  function edit(s: any) {
    setEditing(s);
    setForm({
      code: s.code,
      name: s.name,
      type: s.type,
      description: s.description || '',
      environment: s.environment,
      status: s.status,
      priority: s.priority,
      baseUrl: s.baseUrl || '',
      authType: s.authType,
      timeoutMs: s.timeoutMs,
      retryCount: s.retryCount,
      backoffMs: s.backoffMs,
      rateLimitPerMinute: s.rateLimitPerMinute ?? '',
      rateLimitPerHour: s.rateLimitPerHour ?? '',
      rateLimitPerDay: s.rateLimitPerDay ?? '',
      syncMode: s.syncMode,
      syncIntervalMinutes: s.syncIntervalMinutes ?? '',
      lookbackDays: s.lookbackDays,
      pageSize: s.pageSize,
      headersText: JSON.stringify(s.headers || {}, null, 2),
      settingsText: JSON.stringify(s.settings || {}, null, 2),
    });
    setMessage('');
  }
  function payload() {
    let headers: Record<string, string> = {},
      settings: Record<string, unknown> = {};
    try {
      headers = JSON.parse(form.headersText || '{}');
      settings = JSON.parse(form.settingsText || '{}');
    } catch {
      throw new Error('JSON_INVALIDO');
    }
    return {
      code: form.code,
      name: form.name,
      type: form.type,
      description: form.description || undefined,
      environment: form.environment,
      status: form.status,
      priority: Number(form.priority),
      baseUrl: form.baseUrl || undefined,
      authType: form.authType,
      timeoutMs: Number(form.timeoutMs),
      retryCount: Number(form.retryCount),
      backoffMs: Number(form.backoffMs),
      rateLimitPerMinute: num(form.rateLimitPerMinute),
      rateLimitPerHour: num(form.rateLimitPerHour),
      rateLimitPerDay: num(form.rateLimitPerDay),
      syncMode: form.syncMode,
      syncIntervalMinutes: num(form.syncIntervalMinutes),
      lookbackDays: Number(form.lookbackDays),
      pageSize: Number(form.pageSize),
      headers,
      settings,
    };
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    let body;
    try {
      body = payload();
    } catch {
      setMessage('Headers/Configuração avançada devem ser JSON válido.');
      return;
    }
    const path = editing?.id ? `/data-sources/${editing.id}` : '/data-sources';
    const r = await apiFetch(path, {
      method: editing?.id ? 'PATCH' : 'POST',
      body: JSON.stringify(body),
    });
    if (r.ok) {
      setEditing(undefined);
      setForm(blank);
      setMessage('Fonte salva.');
      await load();
    } else
      setMessage(
        `Não foi possível salvar (${(await r.json().catch(() => ({}))).error || r.status}).`,
      );
  }
  async function rotateSecret() {
    if (!editing?.id || !secret.value) return;
    const r = await apiFetch(`/data-sources/${editing.id}/secrets`, {
      method: 'POST',
      body: JSON.stringify(secret),
    });
    setMessage(
      r.ok
        ? 'Credencial gravada com segurança. O valor não será exibido novamente.'
        : 'Falha ao gravar credencial.',
    );
    if (r.ok) {
      setSecret({ ...secret, value: '' });
      await load();
    }
  }
  async function test(id: string) {
    setMessage('Testando conexão...');
    const r = await apiFetch(`/data-sources/${id}/test`, { method: 'POST' });
    const d = await r.json().catch(() => ({}));
    setMessage(
      r.ok
        ? `Teste concluído: ${d.success ? 'sucesso' : 'falha'} · HTTP ${d.httpStatus ?? '—'} · ${d.latencyMs ?? 0} ms`
        : `Teste não executado: ${d.error || r.status}`,
    );
    await load();
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Integrações</span>
          <h1>Fontes de Dados</h1>
          <p>Configuração centralizada de conexões, credenciais, sincronização, limites e saúde.</p>
        </div>
        <button
          className="primary"
          onClick={() => {
            setEditing({ id: null });
            setForm(blank);
          }}
        >
          + Nova fonte
        </button>
      </div>
      {message && <div className="integration-banner">{message}</div>}
      <div className="metrics">
        <article>
          <span>Fontes cadastradas</span>
          <strong>{sources.length}</strong>
          <small>Judicial Data Gateway</small>
        </article>
        <article>
          <span>Chamadas hoje</span>
          <strong>{summary.today ?? 0}</strong>
          <small>Integrações</small>
        </article>
        <article>
          <span>Falhas no mês</span>
          <strong>{summary.failedMonth ?? 0}</strong>
          <small>Telemetria</small>
        </article>
        <article>
          <span>Latência média</span>
          <strong>{summary.averageDurationMs ?? 0} ms</strong>
          <small>DataJud</small>
        </article>
      </div>
      <section className="panel">
        <h2>Gerenciamento das fontes</h2>
        <p className="muted">
          Segredos são criptografados e nunca retornam integralmente após a gravação.
        </p>
        <div className="source-cards">
          {sources.map((s) => (
            <article className="source-card" key={s.id}>
              <div className="source-card-head">
                <div>
                  <strong>{s.name}</strong>
                  <small>
                    {s.code} · {s.environment}
                  </small>
                </div>
                <span
                  className={`status-pill ${s.status === 'ACTIVE' ? 'ok' : s.status === 'ERROR' ? 'error' : 'warn'}`}
                >
                  {s.status}
                </span>
              </div>
              <dl>
                <div>
                  <dt>Tipo</dt>
                  <dd>{s.type}</dd>
                </div>
                <div>
                  <dt>Autenticação</dt>
                  <dd>{s.authType}</dd>
                </div>
                <div>
                  <dt>URL Base</dt>
                  <dd>{s.baseUrl || 'Não informada'}</dd>
                </div>
                <div>
                  <dt>Timeout / Retry</dt>
                  <dd>
                    {s.timeoutMs} ms / {s.retryCount}
                  </dd>
                </div>
                <div>
                  <dt>Sincronização</dt>
                  <dd>
                    {s.syncMode}
                    {s.syncIntervalMinutes ? ` / ${s.syncIntervalMinutes} min` : ''}
                  </dd>
                </div>
                <div>
                  <dt>Segredos</dt>
                  <dd>{s.secretTypes?.length ? s.secretTypes.join(', ') : 'Nenhum'}</dd>
                </div>
                <div>
                  <dt>Último teste</dt>
                  <dd>
                    {s.healthChecks?.[0]
                      ? `${s.healthChecks[0].success ? 'OK' : 'Falha'} · ${s.healthChecks[0].latencyMs} ms`
                      : 'Nunca'}
                  </dd>
                </div>
              </dl>
              <div className="row-actions">
                <button className="ghost" onClick={() => edit(s)}>
                  Configurar
                </button>
                <button className="ghost" onClick={() => void test(s.id)}>
                  Testar conexão
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
      {editing && (
        <form className="panel form-grid" onSubmit={save}>
          <div className="span-2 panel-head">
            <div>
              <h2>{editing.id ? 'Configurar fonte' : 'Nova fonte'}</h2>
              <p>Parâmetros operacionais da conexão.</p>
            </div>
            <button type="button" className="ghost" onClick={() => setEditing(undefined)}>
              Fechar
            </button>
          </div>
          {[
            ['Código', 'code'],
            ['Nome', 'name'],
            ['Descrição', 'description'],
            ['Ambiente', 'environment'],
            ['URL Base', 'baseUrl'],
            ['Prioridade', 'priority'],
            ['Timeout (ms)', 'timeoutMs'],
            ['Tentativas', 'retryCount'],
            ['Backoff (ms)', 'backoffMs'],
            ['Limite/minuto', 'rateLimitPerMinute'],
            ['Limite/hora', 'rateLimitPerHour'],
            ['Limite/dia', 'rateLimitPerDay'],
            ['Intervalo sincronização (min)', 'syncIntervalMinutes'],
            ['Lookback (dias)', 'lookbackDays'],
            ['Tamanho do lote', 'pageSize'],
          ].map(([label, key]) => (
            <label key={key}>
              {label}
              <input
                required={['code', 'name'].includes(key)}
                value={(form as any)[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </label>
          ))}
          <label>
            Tipo
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option>REST_API</option>
              <option>PUBLIC_PORTAL</option>
              <option>SERVICE</option>
              <option>MANUAL</option>
            </select>
          </label>
          <label>
            Status
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option>ACTIVE</option>
              <option>INACTIVE</option>
              <option>ERROR</option>
            </select>
          </label>
          <label>
            Autenticação
            <select
              value={form.authType}
              onChange={(e) => setForm({ ...form, authType: e.target.value })}
            >
              <option>NONE</option>
              <option>API_KEY</option>
              <option>BASIC</option>
              <option>BEARER</option>
              <option>OAUTH2</option>
            </select>
          </label>
          <label>
            Sincronização
            <select
              value={form.syncMode}
              onChange={(e) => setForm({ ...form, syncMode: e.target.value })}
            >
              <option>MANUAL</option>
              <option>SCHEDULED</option>
            </select>
          </label>
          <label className="span-2">
            Headers adicionais (JSON)
            <textarea
              rows={5}
              value={form.headersText}
              onChange={(e) => setForm({ ...form, headersText: e.target.value })}
            />
          </label>
          <label className="span-2">
            Configuração avançada (JSON)
            <textarea
              rows={8}
              value={form.settingsText}
              onChange={(e) => setForm({ ...form, settingsText: e.target.value })}
            />
            <small>
              Ex.: testPath, testMethod, apiKeyHeader, apiKeyPrefix, publicationSearchPath,
              searchMethod, itemsPath e fieldMapping.
            </small>
          </label>
          {editing.id && (
            <>
              <label>
                Tipo de segredo
                <select
                  value={secret.secretType}
                  onChange={(e) => setSecret({ ...secret, secretType: e.target.value })}
                >
                  <option>API_KEY</option>
                  <option>BEARER_TOKEN</option>
                  <option>USERNAME</option>
                  <option>PASSWORD</option>
                  <option>CLIENT_ID</option>
                  <option>CLIENT_SECRET</option>
                </select>
              </label>
              <label>
                Novo valor do segredo
                <input
                  type="password"
                  value={secret.value}
                  onChange={(e) => setSecret({ ...secret, value: e.target.value })}
                />
              </label>
              <div className="span-2 form-actions">
                <button type="button" className="ghost" onClick={() => void rotateSecret()}>
                  Gravar / rotacionar credencial
                </button>
              </div>
            </>
          )}
          <div className="span-2 form-actions">
            <button className="primary">Salvar fonte</button>
          </div>
        </form>
      )}
      <section className="panel">
        <h2>Últimas chamadas</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">NPU</th>
                <th scope="col">Fonte</th>
                <th scope="col">Tribunal</th>
                <th scope="col">HTTP</th>
                <th scope="col">Resultado</th>
                <th scope="col">Tempo</th>
              </tr>
            </thead>
            <tbody>
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty">
                    Sem consumo registrado.
                  </td>
                </tr>
              ) : (
                requests.map((i) => (
                  <tr key={i.id}>
                    <td>{new Date(i.createdAt).toLocaleString('pt-BR')}</td>
                    <td>{i.process?.npu || i.npu || '—'}</td>
                    <td>{i.provider}</td>
                    <td>{i.tribunal || i.trt || '—'}</td>
                    <td>{i.httpStatus ?? '—'}</td>
                    <td>
                      <span className={`status-pill ${i.success ? 'ok' : 'error'}`}>
                        {i.success ? 'Sucesso' : 'Falha'}
                      </span>
                    </td>
                    <td>{i.durationMs} ms</td>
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
