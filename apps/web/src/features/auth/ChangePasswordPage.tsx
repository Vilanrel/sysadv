import { useState, type FormEvent } from 'react';
import { apiFetch } from './api';
import { useAuth } from './AuthProvider';

/** Troca obrigatória da senha provisória antes de acessar o sistema. */
export function ChangePasswordPage() {
  const { reload, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (newPassword.length < 12) {
      setError('A nova senha precisa de pelo menos 12 caracteres.');
      return;
    }
    if (newPassword !== confirmation) {
      setError('A confirmação não confere com a nova senha.');
      return;
    }
    setBusy(true);
    try {
      const response = await apiFetch('/auth/password/change', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(
          body.error === 'INVALID_CURRENT_PASSWORD'
            ? 'Senha atual incorreta.'
            : body.error === 'PASSWORD_UNCHANGED'
              ? 'A nova senha precisa ser diferente da provisória.'
              : 'Não foi possível trocar a senha. Tente novamente.',
        );
        return;
      }
      await reload();
    } catch {
      setError('Não foi possível trocar a senha. Verifique a conexão.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="panel login-card">
        <h1>Troque sua senha</h1>
        <p className="muted">
          Sua conta foi criada com uma senha provisória. Defina uma senha pessoal para continuar.
        </p>
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <form className="office-form" onSubmit={(event) => void submit(event)}>
          <label>
            Senha provisória atual
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </label>
          <label>
            Nova senha (mínimo 12 caracteres)
            <input
              type="password"
              required
              minLength={12}
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </label>
          <label>
            Confirme a nova senha
            <input
              type="password"
              required
              minLength={12}
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </label>
          <div className="office-form-actions">
            <button className="primary" type="submit" disabled={busy}>
              {busy ? 'Trocando…' : 'Trocar senha e entrar'}
            </button>
            <button className="ghost" type="button" onClick={() => void logout()}>
              Sair
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
