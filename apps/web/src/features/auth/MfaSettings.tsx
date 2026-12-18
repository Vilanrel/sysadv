import { useEffect, useState, type FormEvent } from 'react';
import { mfaChallengeSchema, type MfaChallenge } from '@sysadv/contracts';
import { apiJson, ApiError } from './api';
import { MfaChallengeForm } from './MfaChallengeForm';

type Status = { mfaEnabled: boolean; mfaRequired: boolean };
export function MfaSettings() {
  const [status, setStatus] = useState<Status | null>(null);
  const [currentCode, setCurrentCode] = useState('');
  const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    apiJson<Status>('/auth/mfa/status')
      .then((value) => {
        if (live) setStatus(value);
      })
      .catch(() => {
        if (live) setError('Falha ao carregar a configuração de segurança.');
      });
    return () => {
      live = false;
    };
  }, []);
  async function enroll(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      setChallenge(
        mfaChallengeSchema.parse(
          await apiJson('/auth/mfa/enroll', {
            method: 'POST',
            body: JSON.stringify({ password, currentCode: currentCode.trim() || undefined }),
          }),
        ),
      );
    } catch (error) {
      setError(
        error instanceof ApiError && error.code === 'MFA_REAUTH_REQUIRED'
          ? 'Confirme um código atual do autenticador ou de recuperação para trocar o aparelho.'
          : 'Confira sua senha e tente novamente.',
      );
    } finally {
      setPassword('');
      setCurrentCode('');
      setBusy(false);
    }
  }
  return (
    <section className="panel office-edit-panel">
      <h2>Segurança da minha conta</h2>
      {status && (
        <p>
          Autenticação em duas etapas {status.mfaEnabled ? 'ativada' : 'desativada'}.{' '}
          {status.mfaRequired && 'Obrigatória para esta conta.'}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {challenge ? (
        <MfaChallengeForm
          challenge={challenge}
          onCancel={() => setChallenge(null)}
          onDone={() => {
            setStatus((old) => old && { ...old, mfaEnabled: true });
            setChallenge(null);
          }}
        />
      ) : (
        status && (
          <form onSubmit={enroll}>
            <label>
              Senha atual
              <input
                required
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {status.mfaEnabled && (
              <>
                <p>
                  Ao trocar de autenticador, guarde os novos códigos de recuperação. A troca encerra
                  as sessões anteriores depois que o novo código for confirmado.
                </p>
                <label>
                  Código atual do autenticador ou de recuperação
                  <input
                    autoComplete="one-time-code"
                    value={currentCode}
                    maxLength={32}
                    onChange={(e) => setCurrentCode(e.target.value)}
                  />
                </label>
                <small>
                  Se confirmou o segundo fator nesta sessão há menos de cinco minutos, basta a
                  senha.
                </small>
              </>
            )}
            <button disabled={busy}>
              {status.mfaEnabled ? 'Trocar autenticador' : 'Configurar autenticador'}
            </button>
          </form>
        )
      )}
    </section>
  );
}
