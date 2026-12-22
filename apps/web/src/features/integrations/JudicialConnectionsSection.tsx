import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { defaultConfig } from './judicial-model';
import type { Connection, Source } from './judicial-model';

/** Conexões por escritório, separadas da página (R3). */

export type CreateConnectionForm = {
  sourceCode: string;
  purpose: string;
  environment: string;
  tribunal: string;
};
export type ApprovalForm = {
  authorizationReference: string;
  legalBasis: string;
  contractHash: string;
  termsAccepted: boolean;
  configText: string;
};

type Props = {
  sources: Source[];
  connections: Connection[];
  canManage: boolean;
  create: CreateConnectionForm;
  setCreate: Dispatch<SetStateAction<CreateConnectionForm>>;
  approving: string | null;
  setApproving: Dispatch<SetStateAction<string | null>>;
  approval: ApprovalForm;
  setApproval: Dispatch<SetStateAction<ApprovalForm>>;
  onCreateConnection: (e: FormEvent) => void;
  onActivate: (e: FormEvent) => void;
  onBlock: (connection: Connection) => void;
};

export function JudicialConnectionsSection({
  sources,
  connections,
  canManage,
  create,
  setCreate,
  approving,
  setApproving,
  approval,
  setApproval,
  onCreateConnection,
  onActivate,
  onBlock,
}: Props) {
  return (
    <section className="panel">
      <h2>Conexões por escritório</h2>
      {canManage && (
        <form className="judicial-toolbar" onSubmit={onCreateConnection}>
          <label>
            Fonte
            <select
              value={create.sourceCode}
              onChange={(e) => setCreate({ ...create, sourceCode: e.target.value })}
            >
              {sources.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Finalidade
            <input
              required
              minLength={8}
              value={create.purpose}
              onChange={(e) => setCreate({ ...create, purpose: e.target.value })}
            />
          </label>
          <label>
            Ambiente
            <select
              value={create.environment}
              onChange={(e) => setCreate({ ...create, environment: e.target.value })}
            >
              <option value="PRODUCTION">Produção</option>
              <option value="HOMOLOGATION">Homologação</option>
            </select>
          </label>
          <label>
            Tribunal (opcional)
            <input
              value={create.tribunal}
              onChange={(e) => setCreate({ ...create, tribunal: e.target.value.toUpperCase() })}
            />
          </label>
          <button className="primary">Criar conexão pendente</button>
        </form>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Fonte</th>
              <th scope="col">Finalidade</th>
              <th scope="col">Ambiente</th>
              <th scope="col">Situação</th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {!connections.length ? (
              <tr>
                <td colSpan={5} className="empty">
                  Nenhuma conexão cadastrada.
                </td>
              </tr>
            ) : (
              connections.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.sourceCode}
                    <small className="judicial-subline">{c.tribunal}</small>
                  </td>
                  <td>{c.purpose}</td>
                  <td>{c.environment}</td>
                  <td>
                    <span className={`status-pill ${c.status === 'READY' ? 'ok' : 'warn'}`}>
                      {c.status}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      {canManage && c.status !== 'READY' && (
                        <button
                          className="ghost"
                          onClick={() => {
                            setApproving(c.id);
                            setApproval({
                              ...approval,
                              configText: JSON.stringify(c.config || defaultConfig, null, 2),
                              termsAccepted: false,
                            });
                          }}
                        >
                          Revisar liberação
                        </button>
                      )}
                      {canManage && c.status === 'READY' && (
                        <button className="ghost" onClick={() => onBlock(c)}>
                          Bloquear
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {approving && (
        <form className="judicial-approval" onSubmit={onActivate}>
          <h3>Registro de aprovação interna</h3>
          <p>
            Informe a referência da autorização, base legal e SHA-256 do contrato conferido. Esse
            registro não substitui credenciamento no órgão.
          </p>
          <div className="judicial-toolbar">
            <label>
              Referência de autorização
              <input
                required
                minLength={8}
                value={approval.authorizationReference}
                onChange={(e) =>
                  setApproval({ ...approval, authorizationReference: e.target.value })
                }
              />
            </label>
            <label>
              Base legal / finalidade
              <input
                required
                minLength={8}
                value={approval.legalBasis}
                onChange={(e) => setApproval({ ...approval, legalBasis: e.target.value })}
              />
            </label>
            <label>
              SHA-256 do contrato
              <input
                required
                pattern="[a-fA-F0-9]{64}"
                value={approval.contractHash}
                onChange={(e) => setApproval({ ...approval, contractHash: e.target.value })}
              />
            </label>
          </div>
          <label>
            Mapeamento verificado (JSON)
            <textarea
              rows={8}
              value={approval.configText}
              onChange={(e) => setApproval({ ...approval, configText: e.target.value })}
            />
          </label>
          <label className="judicial-check">
            <input
              type="checkbox"
              required
              checked={approval.termsAccepted}
              onChange={(e) => setApproval({ ...approval, termsAccepted: e.target.checked })}
            />{' '}
            Confirmo análise dos termos, autorização e credenciamento aplicáveis.
          </label>
          <div className="row-actions">
            <button className="primary">Registrar análise e habilitar</button>
            <button type="button" className="ghost" onClick={() => setApproving(null)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
