import type { Dispatch, SetStateAction } from 'react';
import { Link } from 'react-router-dom';
import type { Preview, ProcessSummary, TemplateBlock, TemplateForm } from './templates-model';

/** Seção de gerar documento da tela de modelos, separada da página (R3). */

type Props = {
  form: TemplateForm;
  processes: ProcessSummary[];
  processId: string;
  onProcessChange: (id: string) => void;
  selectedBlocks: string[];
  onSelectedBlocksChange: Dispatch<SetStateAction<string[]>>;
  preview: Preview | null;
  onBuildPreview: () => void;
  onGenerate: () => void;
  exportFormat: 'PDF' | 'DOCX';
  setExportFormat: Dispatch<SetStateAction<'PDF' | 'DOCX'>>;
  fileName: string;
  setFileName: Dispatch<SetStateAction<string>>;
  includeHeader: boolean;
  setIncludeHeader: Dispatch<SetStateAction<boolean>>;
  includeFooter: boolean;
  setIncludeFooter: Dispatch<SetStateAction<boolean>>;
  privateFile: boolean;
  setPrivateFile: Dispatch<SetStateAction<boolean>>;
  hideClient: boolean;
  setHideClient: Dispatch<SetStateAction<boolean>>;
  blocks: TemplateBlock[];
  working: boolean;
  canGenerate: boolean;
};

export function TemplatesGenerateSection({
  form,
  processes,
  processId,
  onProcessChange,
  selectedBlocks,
  onSelectedBlocksChange,
  preview,
  onBuildPreview,
  onGenerate,
  exportFormat,
  setExportFormat,
  fileName,
  setFileName,
  includeHeader,
  setIncludeHeader,
  includeFooter,
  setIncludeFooter,
  privateFile,
  setPrivateFile,
  hideClient,
  setHideClient,
  blocks,
  working,
  canGenerate,
}: Props) {
  return (
    <section className="panel template-generate">
      <div className="panel-head">
        <div>
          <h2>Gerar documento</h2>
          <p>Pré-visualize antes de vincular a um processo.</p>
        </div>
        {form.id && <span className="status-pill ok">Modelo v{form.version}</span>}
      </div>
      <div className="template-fields">
        <label className="span-2">
          Processo
          <select
            aria-label="Selecionar processo"
            value={processId}
            onChange={(e) => {
              onProcessChange(e.target.value);
            }}
          >
            <option value="">Selecione um processo</option>
            {processes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.npu} {p.claimant ? `- ${p.claimant}` : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          Formato de saida
          <select
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as 'PDF' | 'DOCX')}
          >
            <option value="PDF">PDF</option>
            <option value="DOCX">DOCX (Word)</option>
          </select>
        </label>
        <label>
          Nome do documento
          <input
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            placeholder={form.name || 'Nome do arquivo'}
          />
        </label>
      </div>
      <div className="template-options">
        <label>
          <input
            type="checkbox"
            checked={includeHeader}
            onChange={(e) => setIncludeHeader(e.target.checked)}
          />{' '}
          Incluir cabecalho
        </label>
        <label>
          <input
            type="checkbox"
            checked={includeFooter}
            onChange={(e) => setIncludeFooter(e.target.checked)}
          />{' '}
          Incluir rodape
        </label>
        <label>
          <input
            type="checkbox"
            checked={privateFile}
            onChange={(e) => setPrivateFile(e.target.checked)}
          />{' '}
          Documento privado
        </label>
        <label>
          <input
            type="checkbox"
            checked={hideClient}
            onChange={(e) => setHideClient(e.target.checked)}
          />{' '}
          Ocultar do portal do cliente
        </label>
      </div>
      {blocks.length > 0 && (
        <div className="template-block-selector">
          <h3>Blocos opcionais</h3>
          <div className="template-options">
            {blocks.map((block) => (
              <label key={block.id}>
                <input
                  type="checkbox"
                  checked={selectedBlocks.includes(block.id)}
                  onChange={(e) => {
                    onSelectedBlocksChange((old) =>
                      e.target.checked ? [...old, block.id] : old.filter((x) => x !== block.id),
                    );
                  }}
                />{' '}
                {block.name}
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="actions">
        <button className="ghost" disabled={!form.id || working} onClick={onBuildPreview}>
          Pré-visualizar
        </button>
        {canGenerate && (
          <button
            className="primary"
            disabled={!form.id || !processId || working}
            onClick={onGenerate}
          >
            Gerar e salvar no processo
          </button>
        )}
      </div>
      {preview && (
        <div className="document-preview">
          <div className="panel-head">
            <strong>Previa • versao {preview.templateVersion}</strong>
            <span>
              {preview.unresolved.length
                ? `${preview.unresolved.length} variaveis pendentes`
                : 'Campos preenchidos'}
            </span>
          </div>
          {preview.unresolved.length > 0 && (
            <div className="alert" role="alert">
              Confira os campos ausentes: {preview.unresolved.join(', ')}.
            </div>
          )}
          <div className="document-page-preview">{preview.text}</div>
        </div>
      )}
      {processId && (
        <p className="muted">
          O documento gerado sera armazenado e vinculado ao{' '}
          <Link to={`/processes/${processId}`}>processo selecionado</Link>.
        </p>
      )}
    </section>
  );
}
