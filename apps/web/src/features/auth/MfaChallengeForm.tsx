import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { MfaChallenge } from '@sysadv/contracts';
import { useAuth } from './AuthProvider';

export function MfaChallengeForm({
  challenge,
  onDone,
  onCancel,
}: {
  challenge: MfaChallenge;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { verifyMfa } = useAuth();
  const [code, setCode] = useState('');
  const [recovered, setRecovered] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await verifyMfa(challenge.challengeToken, code.trim());
      setCode('');
      if (result.recoveryCodes.length) setRecoveryCodes(result.recoveryCodes);
      else if (result.usedRecoveryCode) setRecovered(true);
      else onDone();
    } catch {
      setError('Código inválido ou desafio expirado. Tente novamente ou reinicie o acesso.');
    } finally {
      setBusy(false);
    }
  }
  if (recovered)
    return (
      <section className="panel">
        <h2>Acesso recuperado</h2>
        <p>
          Você usou um código de recuperação. Se perdeu o aparelho, troque o autenticador na seção
          Segurança da minha conta.
        </p>
        <Link to="/settings">Trocar meu autenticador</Link>
        <button type="button" onClick={onDone}>
          Continuar para o sistema
        </button>
      </section>
    );
  if (recoveryCodes.length)
    return (
      <section className="panel">
        <h2>Guarde os códigos de recuperação</h2>
        <p>
          Cada código permite um acesso se você perder o autenticador. Copie-os agora e guarde-os em
          local seguro.
        </p>
        <ul>
          {recoveryCodes.map((value) => (
            <li key={value}>
              <code>{value}</code>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onDone}>
          Guardei os códigos. Continuar
        </button>
      </section>
    );
  const enroll = challenge.stage === 'enroll';
  return (
    <form className="login-card login-card-ds" onSubmit={submit}>
      <h2>{enroll ? 'Configurar autenticador' : 'Confirmar acesso'}</h2>
      {enroll && (
        <>
          <p>
            No aplicativo autenticador, adicione uma conta SysADV com chave manual e código baseado
            em tempo.
          </p>
          <code>{challenge.setupKey}</code>
        </>
      )}
      <label>
        {enroll ? 'Código do autenticador' : 'Código do autenticador ou de recuperação'}
        <input
          required
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          maxLength={32}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        Confirmar código
      </button>
      <button type="button" disabled={busy} onClick={onCancel}>
        Voltar
      </button>
    </form>
  );
}
