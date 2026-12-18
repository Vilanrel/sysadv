import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiFetch } from '../auth/api';
import { useFeedback } from '../../components/feedback';
const roles = [
  ['ADMIN', 'Administrador'],
  ['LAWYER', 'Advogado'],
  ['CALCULATOR', 'Calculista'],
  ['VIEWER', 'Consulta'],
];
function sessionStatus(session: {
  revokedAt?: string | null;
  authVersion?: number;
  expiresAt: string;
}) {
  if (session.revokedAt) return 'Revogada';
  if (session.authVersion === 0) return 'Anterior à atualização';
  if (new Date(session.expiresAt) <= new Date()) return 'Expirada';
  return 'Ativa';
}
export function UsersPage() {
  const fb = useFeedback();
  const [users, setUsers] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<any>();
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState({ name: '', email: '', password: '', roleCodes: ['LAWYER'] });
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    roleCodes: ['VIEWER'],
    mfaRequired: false,
  });
  const [message, setMessage] = useState('');
  const load = () => apiFetch('/users').then(async (r) => r.ok && setUsers(await r.json()));
  useEffect(() => {
    void load();
  }, []);
  const filtered = useMemo(
    () =>
      users.filter((u) =>
        `${u.name} ${u.email} ${u.status}`.toLowerCase().includes(filter.toLowerCase()),
      ),
    [users, filter],
  );
  async function create(e: FormEvent) {
    e.preventDefault();
    const r = await apiFetch('/users', { method: 'POST', body: JSON.stringify(form) });
    if (r.ok) {
      setOpen(false);
      setForm({ name: '', email: '', password: '', roleCodes: ['LAWYER'] });
      setMessage('Usuário criado. Será exigida troca de senha inicial.');
      await load();
    } else
      setMessage(`Não foi possível criar: ${(await r.json().catch(() => ({}))).error || r.status}`);
  }
  async function detail(id: string) {
    const r = await apiFetch(`/users/${id}`);
    if (r.ok) {
      const u = await r.json();
      setSelected(u);
      setEditForm({
        name: u.name,
        email: u.email,
        roleCodes: [u.roles?.[0]?.role?.code || 'VIEWER'],
        mfaRequired: Boolean(u.mfaRequired),
      });
    }
  }
  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const r = await apiFetch(`/users/${selected.id}`, {
      method: 'PATCH',
      body: JSON.stringify(editForm),
    });
    const d = await r.json().catch(() => ({}));
    setMessage(
      r.ok
        ? 'Usuário alterado.'
        : d.error === 'LAST_ACTIVE_ADMIN'
          ? 'O último administrador ativo não pode perder o perfil ADMIN.'
          : `Falha: ${d.error || r.status}`,
    );
    if (r.ok) {
      await detail(selected.id);
      await load();
    }
  }
  async function status(u: any, value: string) {
    const reason = await fb.prompt({
      title: `Motivo para ${value === 'LOCKED' ? 'bloquear' : value === 'INACTIVE' ? 'inativar' : 'ativar'} o usuário:`,
      input: { label: 'Motivo', required: true },
    });
    if (!reason) return;
    const r = await apiFetch(`/users/${u.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: value, reason }),
    });
    const d = await r.json().catch(() => ({}));
    setMessage(
      r.ok
        ? 'Status atualizado. Sessões foram tratadas conforme a política.'
        : d.error === 'LAST_ACTIVE_ADMIN'
          ? 'Não é permitido inativar/bloquear o último administrador ativo.'
          : `Falha: ${d.error || r.status}`,
    );
    await load();
    if (selected?.id === u.id) await detail(u.id);
  }
  async function reset(u: any) {
    if (
      !(await fb.confirm({
        title: `Gerar redefinição de senha para ${u.name}? As sessões ativas serão revogadas.`,
        tone: 'danger',
      }))
    )
      return;
    const r = await apiFetch(`/users/${u.id}/password-reset`, { method: 'POST' });
    const d = await r.json().catch(() => ({}));
    setMessage(
      r.ok
        ? `Redefinição solicitada.${d.developmentToken ? ' Token de desenvolvimento: ' + d.developmentToken : ''}`
        : 'Falha ao solicitar redefinição.',
    );
    if (selected?.id === u.id) await detail(u.id);
  }
  async function revoke(u: any) {
    if (!(await fb.confirm({ title: `Encerrar todas as sessões de ${u.name}?`, tone: 'danger' })))
      return;
    const r = await apiFetch(`/users/${u.id}/sessions`, { method: 'DELETE' });
    const d = await r.json().catch(() => ({}));
    setMessage(r.ok ? `${d.revoked} sessão(ões) revogada(s).` : 'Falha ao revogar sessões.');
    await detail(u.id);
    await load();
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Segurança e acesso</span>
          <h1>Usuários</h1>
          <p>Ciclo de vida, perfis, MFA, sessões e eventos de segurança.</p>
        </div>
        <button className="primary" onClick={() => setOpen((v) => !v)}>
          {open ? 'Cancelar' : '+ Novo usuário'}
        </button>
      </div>
      {message && <div className="integration-banner">{message}</div>}
      {open && (
        <form className="panel form-grid" onSubmit={create}>
          <label>
            Nome
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>
            E-mail / Login
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label>
            Senha inicial
            <input
              required
              type="password"
              minLength={12}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </label>
          <label>
            Perfil
            <select
              value={form.roleCodes[0]}
              onChange={(e) => setForm({ ...form, roleCodes: [e.target.value] })}
            >
              {roles.map(([v, l]) => (
                <option value={v} key={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <div className="span-2 form-actions">
            <button className="primary">Criar usuário</button>
          </div>
        </form>
      )}
      <section className="panel">
        <div className="filters">
          <input
            placeholder="Pesquisar usuário, e-mail ou status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">E-mail</th>
                <th scope="col">Status</th>
                <th scope="col">Perfis</th>
                <th scope="col">MFA</th>
                <th scope="col">Último acesso</th>
                <th scope="col">Sessões</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.name}</strong>
                  </td>
                  <td>{u.email}</td>
                  <td>
                    <span
                      className={`status-pill ${u.status === 'ACTIVE' ? 'ok' : u.status === 'LOCKED' ? 'error' : 'warn'}`}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td>{u.roles.map((r: any) => r.role.name).join(', ')}</td>
                  <td>{u.mfaEnabled ? 'Ativo' : u.mfaRequired ? 'Obrigatório' : 'Não'}</td>
                  <td>
                    {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('pt-BR') : 'Nunca'}
                  </td>
                  <td>{u.sessions?.length ?? 0}</td>
                  <td>
                    <div className="row-actions">
                      <button className="ghost" onClick={() => void detail(u.id)}>
                        Gerenciar
                      </button>
                      <select value={u.status} onChange={(e) => void status(u, e.target.value)}>
                        <option value="ACTIVE">Ativo</option>
                        <option value="INACTIVE">Inativo</option>
                        <option value="LOCKED">Bloqueado</option>
                      </select>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {selected && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>{selected.name}</h2>
              <p>{selected.email}</p>
            </div>
            <button className="ghost" onClick={() => setSelected(undefined)}>
              Fechar
            </button>
          </div>
          <form className="form-grid" onSubmit={saveEdit}>
            <label>
              Nome
              <input
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              />
            </label>
            <label>
              E-mail / Login
              <input
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              />
            </label>
            <label>
              Perfil
              <select
                value={editForm.roleCodes[0]}
                onChange={(e) => setEditForm({ ...editForm, roleCodes: [e.target.value] })}
              >
                {roles.map(([v, l]) => (
                  <option value={v} key={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="checkbox-line">
              <input
                type="checkbox"
                checked={editForm.mfaRequired}
                onChange={(e) => setEditForm({ ...editForm, mfaRequired: e.target.checked })}
              />{' '}
              Exigir MFA
            </label>
            <div className="span-2 form-actions">
              <button className="primary">Salvar alterações</button>
            </div>
          </form>
          <div className="security-actions">
            <button className="ghost" onClick={() => void reset(selected)}>
              Redefinir senha
            </button>
            <button className="danger" onClick={() => void revoke(selected)}>
              Encerrar todas as sessões
            </button>
          </div>
          <h3>Sessões</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Criada</th>
                  <th scope="col">Último uso</th>
                  <th scope="col">Expira</th>
                  <th scope="col">IP</th>
                  <th scope="col">User Agent</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {selected.sessions?.length ? (
                  selected.sessions.map((s: any) => (
                    <tr key={s.id}>
                      <td>{new Date(s.createdAt).toLocaleString('pt-BR')}</td>
                      <td>{new Date(s.lastUsedAt).toLocaleString('pt-BR')}</td>
                      <td>{new Date(s.expiresAt).toLocaleString('pt-BR')}</td>
                      <td>{s.ipAddress || '—'}</td>
                      <td className="truncate">{s.userAgent || '—'}</td>
                      <td>{sessionStatus(s)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="empty">
                      Sem sessões.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <h3>Eventos de segurança</h3>
          <div className="timeline">
            {selected.securityEvents?.length ? (
              selected.securityEvents.map((e: any) => (
                <div key={e.id}>
                  <span>{new Date(e.createdAt).toLocaleString('pt-BR')}</span>
                  <strong>{e.type}</strong>
                  <span>{e.reason || '—'}</span>
                </div>
              ))
            ) : (
              <p className="muted">Sem eventos registrados.</p>
            )}
          </div>
        </section>
      )}
    </>
  );
}
