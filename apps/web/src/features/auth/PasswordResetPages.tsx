import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { APP_VERSION } from '../../app/version';

function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="login-page login-page-ds">
      <img
        className="login-justice-side"
        src="/brand/justice-hero.webp"
        alt=""
        aria-hidden="true"
      />
      <section className="login-panel login-panel-ds" aria-label={title}>
        <div className="login-card login-card-ds">
          <div className="login-card-identity">
            <img
              src="/brand/ds-logo.webp"
              alt="DS Advocacia Especializada"
              width="82"
              height="82"
            />
            <strong>
              Sys<span>ADV</span>
            </strong>
            <small>Acesso à plataforma jurídica</small>
          </div>
          {children}
        </div>
        <p className="login-copyright">
          DS Advocacia Especializada · SysADV {APP_VERSION} · Gestão Jurídica
        </p>
      </section>
    </main>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await fetch('/api/auth/password/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
    } catch {
      // Resposta genérica também em falha de rede.
    }
    setBusy(false);
    setSent(true);
  };

  return (
    <AuthShell title="Recuperação de senha">
      <div className="login-form-title">
        <span className="eyebrow">Recuperação de acesso</span>
        <h2>Esqueci minha senha</h2>
        <p>Informe seu e-mail para receber o link de redefinição.</p>
      </div>
      {sent ? (
        <p>
          Se existir uma conta com esse e-mail, enviamos um link de redefinição válido por 15
          minutos. Verifique também a caixa de spam.
        </p>
      ) : (
        <form className="login-card" style={{ padding: 0, boxShadow: 'none' }} onSubmit={submit}>
          <label>
            E-mail
            <input
              autoComplete="username"
              type="email"
              required
              placeholder="seu@email.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <button className="primary login-submit" type="submit" disabled={busy}>
            {busy ? 'Enviando...' : 'Enviar link de redefinição'}
          </button>
        </form>
      )}
      <p className="privacy">
        <Link to="/login">Voltar para o login</Link>
      </p>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < 12) {
      setError('A nova senha precisa ter pelo menos 12 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('As senhas não conferem.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: password }),
      });
      if (!response.ok) throw new Error('invalid');
      navigate('/login');
    } catch {
      setError('Link inválido ou expirado. Solicite um novo link de redefinição.');
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Redefinição de senha">
      <div className="login-form-title">
        <span className="eyebrow">Recuperação de acesso</span>
        <h2>Defina uma nova senha</h2>
        <p>Mínimo de 12 caracteres. Todas as sessões abertas serão encerradas.</p>
      </div>
      {!token ? (
        <p>Link incompleto. Solicite um novo link de redefinição.</p>
      ) : (
        <form className="login-card" style={{ padding: 0, boxShadow: 'none' }} onSubmit={submit}>
          <label>
            Nova senha
            <input
              autoComplete="new-password"
              type="password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <label>
            Confirmar nova senha
            <input
              autoComplete="new-password"
              type="password"
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </label>
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          <button className="primary login-submit" type="submit" disabled={busy}>
            {busy ? 'Salvando...' : 'Redefinir senha'}
          </button>
        </form>
      )}
      <p className="privacy">
        <Link to="/forgot-password">Solicitar novo link</Link>
      </p>
    </AuthShell>
  );
}
