import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../auth/api';
export function DocumentsPanel({ processId }: { processId: string }) {
  const [docs, setDocs] = useState<any[]>([]);
  const load = () =>
    apiFetch(`/processes/${processId}/documents`).then(
      async (r) => r.ok && setDocs(await r.json()),
    );
  useEffect(() => {
    load();
  }, [processId]);
  const download = async (d: any) => {
    const r = await apiFetch(`/documents/${d.id}/download`);
    if (!r.ok) return;
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = d.originalName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Documentos</h2>
          <p>Original preservado com SHA-256 e trilha de auditoria.</p>
        </div>
        <div className="actions">
          <Link
            className="ghost link-button"
            to={`/templates?processId=${encodeURIComponent(processId)}`}
          >
            Gerar com modelo
          </Link>
          <label className="upload-button">
            Anexar PDF
            <input
              hidden
              type="file"
              accept="application/pdf"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const form = new FormData();
                form.append('file', f);
                const r = await apiFetch(`/processes/${processId}/documents`, {
                  method: 'POST',
                  body: form,
                });
                if (r.ok) load();
              }}
            />
          </label>
        </div>
      </div>
      {docs.length === 0 ? (
        <p className="muted">Nenhum documento anexado.</p>
      ) : (
        <ul className="doc-list">
          {docs.map((d) => (
            <li key={d.id}>
              <div>
                <strong>{d.originalName}</strong>
                <span>
                  {Math.ceil(d.sizeBytes / 1024)} KB • SHA {d.sha256.slice(0, 12)}…
                </span>
              </div>
              <button className="ghost" onClick={() => download(d)}>
                Baixar
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
