import { Link } from 'react-router-dom';
import type { Deadline } from './deadlines-model';

/** Seção de prazos cadastrados da tela de prazos, separada da página (R3). */

type Props = {
  cases: Deadline[];
  caseStatus: string;
  onCaseStatusChange: (status: string) => void;
  labels: Record<string, string>;
  display: (value: string | null) => string;
  canWrite: boolean;
  canManage: boolean;
  busy: boolean;
  onReload: () => void;
  onRecalculate: (item: Deadline) => void;
  onApprove: (item: Deadline) => void;
  onCancel: (item: Deadline) => void;
};

export function DeadlineCasesSection({
  cases,
  caseStatus,
  onCaseStatusChange,
  labels,
  display,
  canWrite,
  canManage,
  busy,
  onReload,
  onRecalculate,
  onApprove,
  onCancel,
}: Props) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Prazos cadastrados</h2>
          <p>
            Após uma alteração de calendário, confira a cobertura, recalcule e solicite nova
            aprovação.
          </p>
          <label>
            Fila de prazos
            <select value={caseStatus} onChange={(e) => onCaseStatusChange(e.target.value)}>
              <option value="">Todos os prazos</option>
              <option value="NEEDS_REVIEW">Impactados pelo calendário</option>
              <option value="PENDING_REVIEW">Aguardando revisão</option>
            </select>
          </label>
        </div>
        <button className="ghost" onClick={onReload}>
          Atualizar
        </button>
      </div>
      {!cases.length ? (
        <p className="muted">Nenhum prazo nesta fila.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Regra / Processo</th>
                <th scope="col">Fatal</th>
                <th scope="col">Interno</th>
                <th scope="col">Status</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.ruleCode}</strong>
                    <br />
                    {item.process ? (
                      <Link to={`/processes/${item.process.id}`}>{item.process.npu}</Link>
                    ) : (
                      <small>Sem processo</small>
                    )}
                  </td>
                  <td>{display(item.legalDueOn)}</td>
                  <td>{display(item.internalDueOn)}</td>
                  <td>
                    <span className={`deadline-status deadline-${item.status.toLowerCase()}`}>
                      {labels[item.status] ?? item.status}
                    </span>
                  </td>
                  <td className="actions">
                    {['NEEDS_REVIEW', 'PENDING_REVIEW'].includes(item.status) && canWrite && (
                      <button className="ghost" disabled={busy} onClick={() => onRecalculate(item)}>
                        Recalcular
                      </button>
                    )}
                    {item.status === 'PENDING_REVIEW' && canManage && (
                      <button className="ghost" disabled={busy} onClick={() => onApprove(item)}>
                        Revisar
                      </button>
                    )}
                    {item.status !== 'CANCELLED' && canManage && (
                      <button className="ghost" disabled={busy} onClick={() => onCancel(item)}>
                        Cancelar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
