import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../auth/api';
import { CALCULATION_TABS, statusLabel } from './calculation-model';
export function CalculationWorkspace() {
  const { id } = useParams();
  const [calc, setCalc] = useState<any>();
  const [tab, setTab] = useState('summary');
  const [text, setText] = useState('{}');
  const [message, setMessage] = useState('');
  const load = async () => {
    const r = await apiFetch(`/calculations/${id}`);
    if (r.ok) {
      const c = await r.json();
      setCalc(c);
      setText(JSON.stringify(c.parameters?.[tab] ?? {}, null, 2));
    }
  };
  useEffect(() => {
    void load();
  }, [id]);
  useEffect(() => {
    if (calc) setText(JSON.stringify(calc.parameters?.[tab] ?? {}, null, 2));
  }, [tab]);
  const active = useMemo(() => CALCULATION_TABS.find((t) => t.id === tab), [tab]);
  if (!calc) return <section className="panel">Carregando cálculo...</section>;
  async function save() {
    try {
      const value = JSON.parse(text);
      const parameters = { ...(calc.parameters ?? {}), [tab]: value };
      const r = await apiFetch(`/calculations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ parameters }),
      });
      setMessage(r.ok ? 'Parâmetros salvos para revisão.' : 'Não foi possível salvar.');
      await load();
    } catch {
      setMessage('JSON inválido. Revise os parâmetros.');
    }
  }
  async function action(path: string) {
    const r = await apiFetch(`/calculations/${id}${path}`, { method: 'POST', body: '{}' });
    const body = await r.json().catch(() => ({}));
    setMessage(
      r.ok ? (body.message ?? 'Operação concluída.') : `${body.error ?? 'Falha na operação.'}`,
    );
    await load();
  }
  async function importPjc(file: File) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    bytes.forEach((b) => (binary += String.fromCharCode(b)));
    const r = await apiFetch(`/calculations/${id}/pjecalc/import`, {
      method: 'POST',
      body: JSON.stringify({ fileName: file.name, contentBase64: btoa(binary) }),
    });
    const body = await r.json().catch(() => ({}));
    setMessage(
      r.ok ? 'Arquivo .PJC incorporado ao histórico.' : (body.error ?? 'Falha ao importar.'),
    );
    await load();
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Cálculo trabalhista</span>
          <h1>{calc.process.npu}</h1>
          <p>
            {calc.process.claimant || '—'} × {calc.process.defendant || '—'} •{' '}
            <strong>{statusLabel(calc.status)}</strong>
          </p>
        </div>
        <Link className="button ghost" to="/calculations">
          Voltar
        </Link>
      </div>
      {message && <div className="alert">{message}</div>}
      <div className="calc-workspace">
        <nav className="calc-tabs">
          {CALCULATION_TABS.map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? 'active' : ''}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <section className="panel calc-editor">
          <h2>{active?.label}</h2>
          {tab === 'summary' ? (
            <div className="metric-grid">
              <div>
                <span>Status</span>
                <strong>{statusLabel(calc.status)}</strong>
              </div>
              <div>
                <span>Versão</span>
                <strong>{calc.currentVersion}</strong>
              </div>
              <div>
                <span>Artefatos</span>
                <strong>{calc.artifacts?.length ?? 0}</strong>
              </div>
              <div>
                <span>Execuções</span>
                <strong>{calc.executions?.length ?? 0}</strong>
              </div>
            </div>
          ) : tab === 'pjecalc' ? (
            <div className="stack">
              <p>
                Integração segura por intercâmbio de arquivo e agente local. O SysADV não presume
                uma API remota do PJe-Calc.
              </p>
              <div className="toolbar">
                <button className="primary" onClick={() => void action('/validate')}>
                  Validar cálculo
                </button>
                <button onClick={() => void action('/pjecalc/package')}>
                  Gerar pacote de preparação
                </button>
                <button onClick={() => void action('/pjecalc/executions')}>
                  Enviar ao agente local
                </button>
                <label className="button ghost">
                  Importar .PJC
                  <input
                    hidden
                    type="file"
                    accept=".pjc"
                    onChange={(e) => e.target.files?.[0] && void importPjc(e.target.files[0])}
                  />
                </label>
              </div>
              <h3>Execuções</h3>
              {calc.executions?.length ? (
                calc.executions.map((x: any) => (
                  <div className="timeline-item" key={x.id}>
                    {x.status} • {new Date(x.createdAt).toLocaleString('pt-BR')}
                  </div>
                ))
              ) : (
                <p className="muted">Nenhuma execução.</p>
              )}
              <h3>Artefatos</h3>
              {calc.artifacts?.length ? (
                calc.artifacts.map((x: any) => (
                  <div className="timeline-item" key={x.id}>
                    {x.kind} • {x.fileName} • SHA-256 {x.sha256.slice(0, 12)}…
                  </div>
                ))
              ) : (
                <p className="muted">Nenhum artefato.</p>
              )}
            </div>
          ) : (
            <>
              <p className="muted">
                Parâmetros estruturados desta etapa. O conteúdo é versionado quando o cálculo é
                validado.
              </p>
              <textarea
                className="json-editor"
                value={text}
                onChange={(e) => setText(e.target.value)}
                spellCheck={false}
              />
              <div className="toolbar">
                <button className="primary" onClick={() => void save()}>
                  Salvar parâmetros
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
