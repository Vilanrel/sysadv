import { describe, it, expect } from 'vitest';
import { matchTotp, sessionAllowed } from './mfa.js';

describe('TOTP e autorização de sessão', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  it('aceita o vetor SHA-1 de RFC 6238 truncado em seis dígitos e rejeita repetição, expiração e código incorreto', () => {
    expect(matchTotp(secret, '287082', null, 59000)).toBe(1);
    expect(matchTotp(secret, '287082', 1, 59000)).toBeNull();
    expect(matchTotp(secret, '287082', null, 150000)).toBeNull();
    expect(matchTotp(secret, '000000', null, 59000)).toBeNull();
  });
  it.each([
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ] as const)('confere o vetor SHA-1 para o segundo %i', (time, code) => {
    expect(matchTotp(secret, code, null, time * 1000)).toBe(Math.floor(time / 30));
  });
  const account = { status: 'ACTIVE', lockedUntil: null, mfaRequired: true, mfaEnabled: true };
  const session = {
    authVersion: 1,
    expiresAt: new Date(Date.now() + 60000),
    revokedAt: null,
    mfaVerifiedAt: new Date(),
  };
  it('recusa sessões pré-migração inclusive quando a obrigatoriedade é removida', () => {
    expect(
      sessionAllowed(
        { ...session, authVersion: 0 },
        { ...account, mfaRequired: false, mfaEnabled: false },
      ),
    ).toBe(false);
  });
  it('nega revogação, MFA sem prova, cadastro incompleto, bloqueio e inatividade', () => {
    expect(sessionAllowed(session, account)).toBe(true);
    expect(sessionAllowed({ ...session, revokedAt: new Date() }, account)).toBe(false);
    expect(sessionAllowed({ ...session, mfaVerifiedAt: null }, account)).toBe(false);
    expect(sessionAllowed(session, { ...account, mfaEnabled: false })).toBe(false);
    expect(sessionAllowed(session, { ...account, status: 'INACTIVE' })).toBe(false);
    expect(sessionAllowed(session, { ...account, status: 'LOCKED' })).toBe(false);
  });
});
