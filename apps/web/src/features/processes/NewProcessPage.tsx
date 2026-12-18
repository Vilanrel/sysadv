import { useNavigate } from 'react-router-dom';
import { ProcessForm } from './ProcessForm';
import { apiFetch } from '../auth/api';
export function NewProcessPage() {
  const nav = useNavigate();
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Novo cadastro</span>
          <h1>Novo processo</h1>
          <p>Campos não encontrados podem permanecer pendentes.</p>
        </div>
      </div>
      <ProcessForm
        onSubmit={async (data) => {
          const r = await apiFetch('/processes', { method: 'POST', body: JSON.stringify(data) });
          if (!r.ok) throw new Error('Falha ao salvar');
          const p = await r.json();
          nav(`/processes/${p.id}`);
        }}
      />
    </>
  );
}
