import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../auth/api';
import { statusLabel } from './calculation-model';
export function CalculationsPage() {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    void apiFetch('/calculations').then(async (r) => r.ok && setItems(await r.json()));
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Cálculos</span>
          <h1>Workspace PJe-Calc</h1>
          <p>Prepare, valide, versione e acompanhe o intercâmbio com o PJe-Calc.</p>
        </div>
      </div>
      <section className="panel">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Processo</th>
                <th scope="col">Partes</th>
                <th scope="col">Status</th>
                <th scope="col">Versão</th>
                <th scope="col">Artefatos</th>
                <th scope="col">Ação</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty">
                    Nenhum cálculo preparado.
                  </td>
                </tr>
              ) : (
                items.map((c) => (
                  <tr key={c.id}>
                    <td>{c.process.npu}</td>
                    <td>
                      {c.process.claimant || '—'} × {c.process.defendant || '—'}
                    </td>
                    <td>{statusLabel(c.status)}</td>
                    <td>{c.currentVersion}</td>
                    <td>{c._count?.artifacts ?? 0}</td>
                    <td>
                      <Link className="button" to={`/calculations/${c.id}`}>
                        Abrir cálculo
                      </Link>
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
