import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';

type Model = {
  id: string;
  name: string;
  category: string;
  description: string | null;
  context: string;
  version: number;
  content: string;
  header: string | null;
  footer: string | null;
  blocks?: Block[];
  updatedAt: string;
};
type Block = {
  id: string;
  name: string;
  content: string;
  scope: 'GENERIC' | 'EXCLUSIVE';
  recommended: boolean;
};
type Process = { id: string; npu: string };
const empty = {
  name: '',
  category: 'Geral',
  context: 'PROCESS',
  description: '',
  content: '',
  header: '',
  footer: '',
};
const errorMessage = (code: string) =>
  (
    ({
      MISSING_VARIABLES: 'Preencha os campos pendentes antes de gerar.',
      VERSION_CONFLICT: 'O modelo foi alterado por outra pessoa. Reabra-o para atualizar.',
      INVALID_INPUT: 'Confira os campos obrigatórios.',
      INVALID_DOCX: 'O arquivo DOCX não pôde ser interpretado.',
    }) as Record<string, string>
  )[code] || `Operação não concluída (${code}).`;
export function TemplatesPage() {
  const { has } = useAuth();
  const [params] = useSearchParams();
  const permitted = has('document.template.manage');
  const [list, setList] = useState<Model[]>([]);
  const [model, setModel] = useState<Model | null>(null);
  const [form, setForm] = useState(empty);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [processId, setProcessId] = useState(params.get('processId') || '');
  const [preview, setPreview] = useState<{ text: string; unresolved: string[] } | null>(null);
  const [format, setFormat] = useState<'PDF' | 'DOCX'>('DOCX');
  const [showBlock, setShowBlock] = useState(false);
  const [block, setBlock] = useState({
    name: '',
    content: '',
    scope: 'GENERIC' as 'GENERIC' | 'EXCLUSIVE',
  });
  const [versions, setVersions] = useState<{ version: number; createdAt: string }[]>([]);
  async function load() {
    const [a, b, c] = await Promise.all([
      apiFetch('/document-templates'),
      apiFetch('/document-templates/blocks'),
      apiFetch('/processes?pageSize=100'),
    ]);
    if (a.ok) setList(await a.json());
    if (b.ok) setBlocks(await b.json());
    if (c.ok) {
      const d = await c.json();
      setProcesses(Array.isArray(d) ? d : d.items || []);
    }
  }
  useEffect(() => {
    void load().catch(() => setMessage('Não foi possível carregar os dados.'));
  }, []);
  const visible = useMemo(
    () => list.filter((x) => `${x.name} ${x.category}`.toLowerCase().includes(query.toLowerCase())),
    [list, query],
  );
  const available = [
    ...blocks.filter((b) => b.scope === 'GENERIC'),
    ...(model?.blocks || []).filter((b) => b.scope === 'EXCLUSIVE'),
  ];
  async function open(id: string) {
    setMessage('');
    setPreview(null);
    const r = await apiFetch(`/document-templates/${id}`);
    if (!r.ok) {
      setMessage('Não foi possível abrir o modelo.');
      return;
    }
    const d: Model = await r.json();
    setModel(d);
    setForm({
      name: d.name,
      category: d.category,
      context: d.context,
      description: d.description || '',
      content: d.content,
      header: d.header || '',
      footer: d.footer || '',
    });
    setEditing(false);
    setSelected([]);
    const v = await apiFetch(`/document-templates/${id}/versions`);
    if (v.ok) setVersions(await v.json());
    else setVersions([]);
  }
  function newModel() {
    setModel(null);
    setForm(empty);
    setEditing(true);
    setSelected([]);
    setVersions([]);
    setPreview(null);
    setMessage('');
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const r = await apiFetch(model ? `/document-templates/${model.id}` : '/document-templates', {
        method: model ? 'PUT' : 'POST',
        body: JSON.stringify({
          ...form,
          description: form.description || null,
          header: form.header || null,
          footer: form.footer || null,
          ...(model ? { expectedVersion: model.version } : {}),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(errorMessage(d.error || r.status));
        return;
      }
      await load();
      await open(d.id);
      setMessage('Modelo salvo e versionado.');
    } catch {
      setMessage('Erro de comunicação ao salvar.');
    } finally {
      setBusy(false);
    }
  }
  async function doPreview() {
    if (!model) return;
    setBusy(true);
    setMessage('');
    try {
      const r = await apiFetch(`/document-templates/${model.id}/preview`, {
        method: 'POST',
        body: JSON.stringify({
          processId: processId || undefined,
          selectedBlockIds: selected,
          includeHeader: true,
          includeFooter: true,
        }),
      });
      const d = await r.json();
      if (!r.ok) {
        setMessage(errorMessage(d.error || r.status));
        return;
      }
      setPreview(d);
    } catch {
      setMessage('Falha ao montar pré-visualização.');
    } finally {
      setBusy(false);
    }
  }
  async function generate() {
    if (!model || !processId) {
      setMessage('Escolha um processo para vincular o documento.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const r = await apiFetch(`/document-templates/${model.id}/generate`, {
        method: 'POST',
        body: JSON.stringify({
          processId,
          selectedBlockIds: selected,
          includeHeader: true,
          includeFooter: true,
          format,
          isPrivate: false,
          hiddenFromClient: false,
        }),
      });
      const d = await r.json();
      if (!r.ok) {
        setMessage(`${errorMessage(d.error || r.status)} ${d.unresolved?.join(', ') || ''}`);
        return;
      }
      setMessage(
        `Documento ${format} gerado e vinculado ao processo. Acesse Documentos para baixar.`,
      );
    } catch {
      setMessage('Falha na geração do documento.');
    } finally {
      setBusy(false);
    }
  }
  async function importFile(file: File) {
    setBusy(true);
    setMessage('');
    try {
      const data = new FormData();
      data.append('file', file);
      const r = await apiFetch('/document-templates/import', { method: 'POST', body: data });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(errorMessage(d.error || r.status));
        return;
      }
      await load();
      await open(d.id);
      setMessage('DOCX importado. Revise o texto e a formatação antes de utilizá-lo.');
    } catch {
      setMessage('Falha ao importar arquivo.');
    } finally {
      setBusy(false);
    }
  }
  async function saveBlock(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await apiFetch('/document-templates/blocks', {
        method: 'POST',
        body: JSON.stringify({
          ...block,
          templateId: block.scope === 'EXCLUSIVE' ? model?.id : null,
          recommended: true,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(errorMessage(d.error || r.status));
        return;
      }
      setBlocks((old) => [...old, d]);
      setBlock({ name: '', content: '', scope: 'GENERIC' });
      setShowBlock(false);
      setMessage('Bloco criado. Utilize o marcador disponível no editor.');
      if (model) await open(model.id);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Documentos · Biblioteca Jurídica</span>
          <h1>Modelos de documentos</h1>
          <p>Modelos versionados, blocos reutilizáveis e geração vinculada a processos.</p>
        </div>
        <div className="row-actions">
          {permitted && (
            <>
              <label className="ghost template-upload">
                Importar DOCX
                <input
                  type="file"
                  accept=".docx"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void importFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <button className="primary" onClick={newModel}>
                + Novo modelo
              </button>
            </>
          )}
        </div>
      </div>
      {message && (
        <div className="integration-banner" role="status">
          {message}
        </div>
      )}
      <div className="templates-layout">
        <section className="panel template-library">
          <label className="template-search">
            Buscar modelo
            <input
              aria-label="Buscar modelo"
              placeholder="Nome ou categoria"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="template-results">
            {visible.length === 0 ? (
              <p className="muted">Nenhum modelo encontrado.</p>
            ) : (
              visible.map((t) => (
                <button
                  className={`template-result ${t.id === model?.id ? 'selected' : ''}`}
                  key={t.id}
                  onClick={() => void open(t.id)}
                >
                  <strong>{t.name}</strong>
                  <span>
                    {t.category} · v{t.version}
                  </span>
                </button>
              ))
            )}
          </div>
          <p className="muted template-note">{list.length} modelo(s) cadastrados</p>
        </section>
        <div className="template-main">
          {editing ? (
            <form className="panel form-grid" onSubmit={save}>
              <div className="span-2 panel-head">
                <div>
                  <h2>{model ? 'Editar modelo' : 'Criar modelo'}</h2>
                  <p>Use variáveis como {'{{processo.numero}}'} no conteúdo.</p>
                </div>
                <button type="button" className="ghost" onClick={() => setEditing(false)}>
                  Cancelar
                </button>
              </div>
              <label>
                Nome
                <input
                  required
                  minLength={3}
                  maxLength={140}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <label>
                Categoria
                <input
                  required
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                />
              </label>
              <label>
                Contexto
                <select
                  value={form.context}
                  onChange={(e) => setForm({ ...form, context: e.target.value })}
                >
                  <option value="PROCESS">Processo</option>
                  <option value="GENERAL">Geral</option>
                </select>
              </label>
              <label>
                Descrição
                <input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </label>
              <label className="span-2">
                Cabeçalho
                <textarea
                  rows={3}
                  value={form.header}
                  onChange={(e) => setForm({ ...form, header: e.target.value })}
                />
              </label>
              <label className="span-2">
                Conteúdo do modelo
                <textarea
                  rows={15}
                  required
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                />
              </label>
              <label className="span-2">
                Rodapé
                <textarea
                  rows={3}
                  value={form.footer}
                  onChange={(e) => setForm({ ...form, footer: e.target.value })}
                />
              </label>
              <div className="span-2 template-variables">
                <strong>Inserir variável:</strong>
                {[
                  'processo.numero',
                  'processo.autor',
                  'processo.reu',
                  'processo.tribunal',
                  'processo.advogado',
                  'usuario.nome',
                  'data.atual',
                ].map((key) => (
                  <button
                    type="button"
                    className="ghost"
                    key={key}
                    onClick={() => setForm((f) => ({ ...f, content: f.content + `{{${key}}}` }))}
                  >
                    {key}
                  </button>
                ))}
              </div>
              <div className="span-2 template-variables">
                <strong>Inserir bloco:</strong>
                {available.map((b) => (
                  <button
                    type="button"
                    className="ghost"
                    key={b.id}
                    onClick={() =>
                      setForm((f) => ({ ...f, content: f.content + `\n{{bloco:${b.id}}}` }))
                    }
                  >
                    {b.name}
                  </button>
                ))}
                {available.length === 0 && (
                  <small className="muted">Salve o modelo e crie blocos para reutilizá-los.</small>
                )}
              </div>
              <div className="span-2 form-actions">
                <button className="primary" disabled={busy || !permitted}>
                  Salvar modelo
                </button>
              </div>
            </form>
          ) : model ? (
            <>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <span className="eyebrow">
                      {model.category} · versão {model.version}
                    </span>
                    <h2>{model.name}</h2>
                    <p>{model.description || 'Sem descrição.'}</p>
                  </div>
                  {permitted && (
                    <button className="ghost" onClick={() => setEditing(true)}>
                      Editar modelo
                    </button>
                  )}
                </div>
                <div className="template-document">
                  {model.header && <p>{model.header}</p>}
                  <pre>{model.content}</pre>
                  {model.footer && <p>{model.footer}</p>}
                </div>
                {versions.length > 0 && (
                  <small className="muted">
                    Histórico:{' '}
                    {versions
                      .slice(0, 5)
                      .map((v) => `v${v.version}`)
                      .join(' · ')}
                  </small>
                )}
              </section>
              <section className="panel template-generator">
                <h2>Gerar documento</h2>
                <p>
                  Selecione um processo, escolha os blocos e valide as variáveis antes de gerar.
                </p>
                <label>
                  Processo
                  <select
                    value={processId}
                    onChange={(e) => {
                      setProcessId(e.target.value);
                      setPreview(null);
                    }}
                  >
                    <option value="">Selecione um processo</option>
                    {processes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.npu}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="template-blocks">
                  <strong>Blocos opcionais</strong>
                  {available.length === 0 ? (
                    <p className="muted">Nenhum bloco disponível.</p>
                  ) : (
                    available.map((b) => (
                      <label key={b.id} className="checkbox-line">
                        <input
                          type="checkbox"
                          checked={selected.includes(b.id)}
                          onChange={(e) => {
                            setSelected((old) =>
                              e.target.checked ? [...old, b.id] : old.filter((id) => id !== b.id),
                            );
                            setPreview(null);
                          }}
                        />
                        {b.name}{' '}
                        <small className="muted">
                          ({b.scope === 'GENERIC' ? 'Compartilhado' : 'Exclusivo'})
                        </small>
                      </label>
                    ))
                  )}
                </div>
                {permitted && (
                  <>
                    <button
                      className="ghost"
                      type="button"
                      onClick={() => setShowBlock(!showBlock)}
                    >
                      {showBlock ? 'Cancelar bloco' : '+ Criar bloco'}
                    </button>
                    {showBlock && (
                      <form className="template-block-form" onSubmit={saveBlock}>
                        <input
                          aria-label="Nome do bloco"
                          required
                          placeholder="Nome do bloco"
                          value={block.name}
                          onChange={(e) => setBlock({ ...block, name: e.target.value })}
                        />
                        <select
                          value={block.scope}
                          onChange={(e) =>
                            setBlock({ ...block, scope: e.target.value as 'GENERIC' | 'EXCLUSIVE' })
                          }
                        >
                          <option value="GENERIC">Genérico</option>
                          <option value="EXCLUSIVE">Exclusivo deste modelo</option>
                        </select>
                        <textarea
                          required
                          rows={5}
                          placeholder="Texto do bloco"
                          value={block.content}
                          onChange={(e) => setBlock({ ...block, content: e.target.value })}
                        />
                        <button className="primary" disabled={busy}>
                          Salvar bloco
                        </button>
                      </form>
                    )}
                  </>
                )}
                <div className="row-actions template-actions">
                  <button className="ghost" disabled={busy} onClick={() => void doPreview()}>
                    Pré-visualizar
                  </button>
                  <select
                    aria-label="Formato de saída"
                    value={format}
                    onChange={(e) => setFormat(e.target.value as 'PDF' | 'DOCX')}
                  >
                    <option value="DOCX">Word (.docx)</option>
                    <option value="PDF">PDF</option>
                  </select>
                  <button
                    className="primary"
                    disabled={busy || !processId || !has('document.generate')}
                    onClick={() => void generate()}
                  >
                    Gerar documento
                  </button>
                </div>
                {preview && (
                  <div className="template-preview">
                    <h3>Pré-visualização</h3>
                    {preview.unresolved.length > 0 && (
                      <div className="alert">
                        Variáveis pendentes: {preview.unresolved.join(', ')}
                      </div>
                    )}
                    <pre>{preview.text}</pre>
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="panel template-placeholder">
              <h2>Biblioteca de modelos jurídicos</h2>
              <p>Selecione um modelo à esquerda ou crie um documento reutilizável para iniciar.</p>
              <div className="template-tips">
                <strong>Recursos:</strong> versionamento, variáveis automáticas, blocos
                compartilhados e exclusivos, pré-visualização e geração PDF/DOCX.
              </div>
              <Link to="/documents">Ver documentos gerados</Link>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
