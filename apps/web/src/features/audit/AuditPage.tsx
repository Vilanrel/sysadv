import { useEffect, useState } from 'react';
import { apiFetch } from '../auth/api';
export function AuditPage() {
  const [items, setItems] = useState<any[]>([]);
  const [action, setAction] = useState('');
  const load = async () => {
    const q = action ? `?action=${encodeURIComponent(action)}` : '';
    const r = await apiFetch(`/audit${q}`);
    if (r.ok) setItems((await r.json()).items || []);
  };
  useEffect(() => {
    void load();
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Rastreabilidade</span>
          <h1>Auditoria</h1>
          <p>Acessos e alterações relevantes do ambiente.</p>
        </div>
      </div>
      <section className="panel">
        <div className="filters">
          <input
            placeholder="Filtrar por ação"
            value={action}
            onChange={(e) => setAction(e.target.value)}
          />
          <button className="ghost" onClick={() => void load()}>
            Pesquisar
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Ação</th>
                <th scope="col">Entidade</th>
                <th scope="col">Processo</th>
                <th scope="col">Usuário</th>
                <th scope="col">Origem</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td className="empty" colSpan={6}>
                    Nenhum evento encontrado.
                  </td>
                </tr>
              ) : (
                items.map((i) => (
                  <tr key={i.id}>
                    <td>{new Date(i.createdAt).toLocaleString('pt-BR')}</td>
                    <td>{i.action}</td>
                    <td>{i.entityType}</td>
                    <td>{i.process?.npu || '—'}</td>
                    <td>{i.user?.name || 'Sistema'}</td>
                    <td>{i.source}</td>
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
