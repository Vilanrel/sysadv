import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../auth/api';
export function DocumentsPage() {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    apiFetch('/documents').then(async (r) => r.ok && setItems(await r.json()));
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Documentos</span>
          <h1>Documentos</h1>
          <p>Arquivos vinculados aos processos acessíveis à organização.</p>
        </div>
        <Link className="primary link-button" to="/templates">
          Modelos de documentos
        </Link>
      </div>
      <section className="panel">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Documento</th>
                <th scope="col">Tipo</th>
                <th scope="col">Processo</th>
                <th scope="col">Tamanho</th>
                <th scope="col">Data</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty">
                    Nenhum documento cadastrado.
                  </td>
                </tr>
              ) : (
                items.map((d) => (
                  <tr key={d.id}>
                    <td>{d.originalName}</td>
                    <td>{d.type}</td>
                    <td>
                      <Link to={`/processes/${d.process.id}`}>{d.process.npu}</Link>
                    </td>
                    <td>{Math.ceil(d.sizeBytes / 1024)} KB</td>
                    <td>{new Date(d.createdAt).toLocaleString('pt-BR')}</td>
                    <td>
                      <button
                        className="ghost"
                        onClick={async () => {
                          const r = await apiFetch(`/documents/${d.id}/download`);
                          if (!r.ok) return;
                          const blob = await r.blob();
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = d.originalName;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                      >
                        Baixar
                      </button>
                    </td>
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
