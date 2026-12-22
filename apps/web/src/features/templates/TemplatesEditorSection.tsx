import type { Dispatch, SetStateAction } from 'react';
import type { HistoryItem, TemplateBlock, TemplateForm } from './templates-model';

/** Editor de modelo (campos, histórico e blocos), separado da página (R3). */

export type NewBlockForm = { name: string; content: string; scope: 'EXCLUSIVE' | 'GENERIC' };

type Props = {
  form: TemplateForm;
  change: <K extends keyof TemplateForm>(key: K, value: TemplateForm[K]) => void;
  insert: (text: string) => void;
  variables: readonly (readonly [string, string])[];
  canManage: boolean;
  working: boolean;
  onSave: () => void;
  onArchive: () => void;
  onShowHistory: () => void;
  showVersions: boolean;
  setShowVersions: Dispatch<SetStateAction<boolean>>;
  versions: HistoryItem[];
  onRestoreFrom: (item: HistoryItem) => void;
  showBlocks: boolean;
  setShowBlocks: Dispatch<SetStateAction<boolean>>;
  blocks: TemplateBlock[];
  newBlock: NewBlockForm;
  setNewBlock: Dispatch<SetStateAction<NewBlockForm>>;
  onAddBlock: () => void;
  onRemoveBlock: (id: string) => void;
};

export function TemplatesEditorSection({
  form,
  change,
  insert,
  variables,
  canManage,
  working,
  onSave,
  onArchive,
  onShowHistory,
  showVersions,
  setShowVersions,
  versions,
  onRestoreFrom,
  showBlocks,
  setShowBlocks,
  blocks,
  newBlock,
  setNewBlock,
  onAddBlock,
  onRemoveBlock,
}: Props) {
  return (
    <section className="panel template-editor">
      <div className="panel-head">
        <div>
          <h2>{form.id ? 'Editar modelo' : 'Novo modelo'}</h2>
          <p>{form.id ? `Versao atual: ${form.version}` : 'O modelo nao esta salvo.'}</p>
        </div>
        <div className="actions">
          {form.id && (
            <button className="ghost" onClick={() => onShowHistory()}>
              Historico
            </button>
          )}
          {canManage && form.id && (
            <button className="danger" onClick={() => onArchive()}>
              Arquivar
            </button>
          )}
          {canManage && (
            <button
              disabled={working || !form.name.trim() || !form.content.trim()}
              className="primary"
              onClick={() => onSave()}
            >
              {working ? 'Salvando...' : 'Salvar modelo'}
            </button>
          )}
        </div>
      </div>
      <div className="template-fields">
        <label>
          Nome do modelo
          <input
            disabled={!canManage}
            value={form.name}
            onChange={(e) => change('name', e.target.value)}
            placeholder="Ex.: Manifestacao processual"
          />
        </label>
        <label>
          Categoria
          <input
            disabled={!canManage}
            value={form.category}
            onChange={(e) => change('category', e.target.value)}
            placeholder="Peticoes, Contratos..."
          />
        </label>
        <label>
          Tipo de modelo
          <select
            disabled={!canManage}
            value={form.context}
            onChange={(e) => change('context', e.target.value as TemplateForm['context'])}
          >
            <option value="PROCESS">Processo</option>
            <option value="GENERAL">Geral</option>
          </select>
        </label>
        <label className="span-2">
          Descricao
          <input
            disabled={!canManage}
            value={form.description}
            onChange={(e) => change('description', e.target.value)}
          />
        </label>
      </div>
      <div className="template-toolbar">
        <span>Inserir variavel:</span>
        <select
          aria-label="Inserir variavel"
          defaultValue=""
          disabled={!canManage}
          onChange={(e) => {
            if (e.target.value) insert(`{{${e.target.value}}}`);
            e.target.value = '';
          }}
        >
          <option value="">Selecione...</option>
          {variables.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        <button className="ghost" onClick={() => setShowBlocks((v) => !v)}>
          Blocos ({blocks.length})
        </button>
      </div>
      <label className="template-body-label">
        Conteudo do modelo
        <textarea
          className="template-body"
          disabled={!canManage}
          spellCheck
          value={form.content}
          onChange={(e) => change('content', e.target.value)}
          placeholder="Digite o texto do modelo. Utilize {{processo.numero}} para inserir variaveis..."
        />
      </label>
      <details className="template-settings">
        <summary>Cabeçalho e rodape</summary>
        <label>
          Cabeçalho
          <textarea
            disabled={!canManage}
            rows={2}
            value={form.header}
            onChange={(e) => change('header', e.target.value)}
          />
        </label>
        <label>
          Rodape
          <textarea
            disabled={!canManage}
            rows={2}
            value={form.footer}
            onChange={(e) => change('footer', e.target.value)}
          />
        </label>
      </details>
      {showVersions && (
        <div className="template-history">
          <div className="panel-head">
            <h3>Historico de versoes</h3>
            <button className="ghost" onClick={() => setShowVersions(false)}>
              Fechar
            </button>
          </div>
          {versions.map((v) => (
            <div key={v.id} className="template-history-row">
              <span>
                Versao {v.version} • {new Date(v.createdAt).toLocaleString('pt-BR')}
              </span>
              {canManage && (
                <button className="ghost" onClick={() => onRestoreFrom(v)}>
                  Carregar versao
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {showBlocks && (
        <div className="template-blocks">
          <div className="panel-head">
            <div>
              <h3>Blocos reutilizaveis</h3>
              <p>Escolha os blocos opcionais ao gerar uma peca.</p>
            </div>
          </div>
          {blocks.length > 0 && (
            <div className="template-blocks-list">
              {blocks.map((b) => (
                <div key={b.id} className="template-block-row">
                  <span>
                    <strong>{b.name}</strong>
                    <small>{b.scope === 'GENERIC' ? 'Generico' : 'Exclusivo'}</small>
                  </span>
                  <div className="actions">
                    <button
                      className="ghost"
                      disabled={!canManage}
                      onClick={() => insert(`{{bloco:${b.id}}}`)}
                    >
                      Inserir marcador
                    </button>
                    {canManage && (
                      <button
                        className="danger"
                        onClick={() => onRemoveBlock(b.id)}
                        aria-label={`Excluir bloco ${b.name}`}
                      >
                        Excluir
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {canManage && (
            <div className="new-block-form">
              <input
                aria-label="Nome do bloco"
                placeholder="Nome do bloco"
                value={newBlock.name}
                onChange={(e) => setNewBlock((b) => ({ ...b, name: e.target.value }))}
              />
              <select
                aria-label="Tipo do bloco"
                value={newBlock.scope}
                onChange={(e) =>
                  setNewBlock((b) => ({
                    ...b,
                    scope: e.target.value as 'GENERIC' | 'EXCLUSIVE',
                  }))
                }
              >
                <option value="EXCLUSIVE">Exclusivo deste modelo</option>
                <option value="GENERIC">Generico (outros modelos)</option>
              </select>
              <textarea
                rows={3}
                aria-label="Conteudo do bloco"
                placeholder="Texto do bloco"
                value={newBlock.content}
                onChange={(e) => setNewBlock((b) => ({ ...b, content: e.target.value }))}
              />
              <button className="ghost" onClick={() => onAddBlock()}>
                + Criar bloco
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
