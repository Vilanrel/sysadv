import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { Link } from 'react-router-dom';
import { kinds, linkRoles } from './people-model';
import type { Form, Person } from './people-model';

/** Detalhe/cadastro de pessoa, separado da página (R3). */

type Props = {
  selected: Person | null;
  formOpen: boolean;
  setFormOpen: Dispatch<SetStateAction<boolean>>;
  draft: Form;
  setDraft: Dispatch<SetStateAction<Form>>;
  advanced: boolean;
  setAdvanced: Dispatch<SetStateAction<boolean>>;
  busy: boolean;
  canUpdate: boolean;
  canReadProcesses: boolean;
  processes: { id: string; npu: string }[];
  processId: string;
  setProcessId: Dispatch<SetStateAction<string>>;
  linkRole: string;
  setLinkRole: Dispatch<SetStateAction<string>>;
  onSave: (e: FormEvent) => void;
  onChangeActive: () => void;
  onAddProcessLink: () => void;
  onRemoveProcessLink: (linkId: string) => void;
};

export function PeopleDetailSection({
  selected,
  formOpen,
  setFormOpen,
  draft,
  setDraft,
  advanced,
  setAdvanced,
  busy,
  canUpdate,
  canReadProcesses,
  processes,
  processId,
  setProcessId,
  linkRole,
  setLinkRole,
  onSave,
  onChangeActive,
  onAddProcessLink,
  onRemoveProcessLink,
}: Props) {
  return (
    <section className="panel entity-detail" aria-label="Cadastro de pessoa">
      {!selected && !formOpen ? (
        <div className="empty-detail">
          <span aria-hidden="true">⚖</span>
          <h2>Cadastro de pessoas</h2>
          <p>
            Selecione uma pessoa para conferir os dados e vínculos, ou cadastre um novo cliente.
          </p>
        </div>
      ) : (
        <>
          <div className="panel-head">
            <div>
              <span className="eyebrow">
                {selected
                  ? selected.active
                    ? 'Cadastro ativo'
                    : 'Cadastro inativo'
                  : 'Novo cadastro'}
              </span>
              <h2>{selected?.name ?? 'Adicionar pessoa'}</h2>
            </div>
            <div className="actions">
              {selected && !formOpen && canUpdate && (
                <button className="ghost" onClick={() => setFormOpen(true)}>
                  Editar
                </button>
              )}
              {selected && canUpdate && (
                <button className="ghost" disabled={busy} onClick={() => onChangeActive()}>
                  {selected.active ? 'Inativar' : 'Reativar'}
                </button>
              )}
              {formOpen && (
                <button className="ghost" onClick={() => setFormOpen(false)}>
                  Fechar
                </button>
              )}
            </div>
          </div>
          {formOpen ? (
            <form onSubmit={(e) => onSave(e)} className="entity-form">
              <label className="span-full">
                Nome / Razão social *
                <input
                  required
                  minLength={2}
                  maxLength={180}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </label>
              <label>
                Tipo de pessoa
                <select
                  value={draft.kind}
                  onChange={(e) =>
                    setDraft({ ...draft, kind: e.target.value as Form['kind'], taxId: '' })
                  }
                >
                  <option value="INDIVIDUAL">Pessoa física</option>
                  <option value="ORGANIZATION">Pessoa jurídica</option>
                </select>
              </label>
              <label>
                CPF / CNPJ
                <input
                  inputMode="numeric"
                  placeholder={
                    draft.kind === 'INDIVIDUAL' ? '000.000.000-00' : '00.000.000/0000-00'
                  }
                  value={draft.taxId}
                  onChange={(e) => setDraft({ ...draft, taxId: e.target.value })}
                />
              </label>
              <label>
                E-mail
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                />
              </label>
              <label>
                Telefone
                <input
                  type="tel"
                  value={draft.phone}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                />
              </label>
              <fieldset className="span-full entity-roles">
                <legend>Papéis no escritório</legend>
                {kinds.map((k) => (
                  <label key={k.id}>
                    <input
                      type="checkbox"
                      checked={draft.roles.includes(k.id)}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          roles: e.target.checked
                            ? [...draft.roles, k.id]
                            : draft.roles.filter((r) => r !== k.id),
                        })
                      }
                    />
                    {k.name}
                  </label>
                ))}
              </fieldset>
              <div className="span-full">
                <button
                  className="ghost"
                  type="button"
                  aria-expanded={advanced}
                  onClick={() => setAdvanced((a) => !a)}
                >
                  {advanced ? 'Ocultar' : 'Exibir'} endereço e dados adicionais
                </button>
              </div>
              {advanced && (
                <>
                  <label className="span-full">
                    Endereço
                    <input
                      value={draft.street}
                      onChange={(e) => setDraft({ ...draft, street: e.target.value })}
                    />
                  </label>
                  <label>
                    Número
                    <input
                      value={draft.streetNumber}
                      onChange={(e) => setDraft({ ...draft, streetNumber: e.target.value })}
                    />
                  </label>
                  <label>
                    Complemento
                    <input
                      value={draft.complement}
                      onChange={(e) => setDraft({ ...draft, complement: e.target.value })}
                    />
                  </label>
                  <label>
                    Bairro
                    <input
                      value={draft.district}
                      onChange={(e) => setDraft({ ...draft, district: e.target.value })}
                    />
                  </label>
                  <label>
                    Cidade
                    <input
                      value={draft.city}
                      onChange={(e) => setDraft({ ...draft, city: e.target.value })}
                    />
                  </label>
                  <label>
                    UF
                    <input
                      maxLength={2}
                      value={draft.state}
                      onChange={(e) => setDraft({ ...draft, state: e.target.value.toUpperCase() })}
                    />
                  </label>
                  <label>
                    CEP
                    <input
                      value={draft.zipCode}
                      onChange={(e) => setDraft({ ...draft, zipCode: e.target.value })}
                    />
                  </label>
                  <label className="span-full">
                    Observações
                    <textarea
                      rows={3}
                      value={draft.notes}
                      onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                    />
                  </label>
                </>
              )}
              <div className="span-full actions">
                <button className="primary" type="submit" disabled={busy}>
                  {busy ? 'Salvando...' : 'Salvar cadastro'}
                </button>
                <button className="ghost" type="button" onClick={() => setFormOpen(false)}>
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            selected && (
              <>
                <div className="detail-grid">
                  <div>
                    <span>Tipo</span>
                    <strong>
                      {selected.kind === 'INDIVIDUAL' ? 'Pessoa física' : 'Pessoa jurídica'}
                    </strong>
                  </div>
                  <div>
                    <span>CPF/CNPJ</span>
                    <strong>{selected.taxId || '—'}</strong>
                  </div>
                  <div>
                    <span>E-mail</span>
                    <strong>{selected.email || '—'}</strong>
                  </div>
                  <div>
                    <span>Telefone</span>
                    <strong>{selected.phone || '—'}</strong>
                  </div>
                  <div>
                    <span>Papéis</span>
                    <strong>{selected.roles.join(' · ') || '—'}</strong>
                  </div>
                  <div>
                    <span>Cidade/UF</span>
                    <strong>
                      {[selected.city, selected.state].filter(Boolean).join('/') || '—'}
                    </strong>
                  </div>
                </div>
                <h3 className="entity-section-title">Vínculos processuais</h3>
                {!selected.processLinks?.length ? (
                  <p className="muted">Nenhum processo relacionado.</p>
                ) : (
                  <div className="entity-links">
                    {selected.processLinks.map((link) => (
                      <div key={link.id}>
                        <Link to={`/processes/${link.process.id}`}>{link.process.npu}</Link>
                        <span>{linkRoles.find((x) => x.id === link.role)?.label || link.role}</span>
                        {canUpdate && (
                          <button
                            className="ghost"
                            disabled={busy}
                            onClick={() => onRemoveProcessLink(link.id)}
                          >
                            Desvincular
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {canUpdate && canReadProcesses && (
                  <div className="entity-link-form">
                    <label>
                      Processo
                      <select value={processId} onChange={(e) => setProcessId(e.target.value)}>
                        <option value="">Selecione um processo</option>
                        {processes.map((proc) => (
                          <option key={proc.id} value={proc.id}>
                            {proc.npu}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Papel
                      <select value={linkRole} onChange={(e) => setLinkRole(e.target.value)}>
                        {linkRoles.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      className="ghost"
                      disabled={!processId || busy}
                      onClick={() => onAddProcessLink()}
                    >
                      + Vincular
                    </button>
                  </div>
                )}
              </>
            )
          )}
        </>
      )}
    </section>
  );
}
