import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { LoginPage } from './LoginPage';
import { AuthProvider } from './AuthProvider';
import { authToken } from './api';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  authToken.set(null);
});
describe('Acesso com desafio', () => {
  it('mantém sessão anônima e apresenta cadastro após validar a senha', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/login')
          ? Response.json({ stage: 'enroll', challengeToken: 'opaque', setupKey: 'ABCD2345' })
          : Response.json({}, { status: 401 }),
      ),
    );
    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@example.org' } });
    fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'example' } });
    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    expect(await screen.findByText('ABCD2345')).toBeVisible();
    expect(authToken.get()).toBeNull();
    expect(screen.getByLabelText(/código do autenticador/i)).toBeVisible();
  });
  it('apresenta o erro do desafio e mostra códigos de recuperação após confirmação', async () => {
    let valid = false;
    const user = {
      id: 'u',
      name: 'Ana',
      email: 'ana@example.org',
      roleCodes: [],
      permissionCodes: [],
    };
    const endpoint = vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/login'))
        return Response.json({ stage: 'enroll', challengeToken: 'opaque', setupKey: 'ABCD2345' });
      if (url.endsWith('/verify')) {
        const proof = JSON.parse(String(init.body));
        valid = proof.challengeToken === 'opaque' && proof.code === '123456';
        return valid
          ? Response.json({ accessToken: 'issued', recoveryCodes: ['RECOVERY-EXAMPLE'] })
          : Response.json({ error: 'INVALID_MFA' }, { status: 401 });
      }
      return valid && url.endsWith('/me')
        ? Response.json(user)
        : Response.json({}, { status: 401 });
    });
    vi.stubGlobal('fetch', endpoint);
    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: user.email } });
    fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'example' } });
    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    const input = await screen.findByLabelText(/código do autenticador/i);
    fireEvent.change(input, { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: /confirmar código/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/código inválido/i);
    expect(authToken.get()).toBeNull();
    fireEvent.change(input, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /confirmar código/i }));
    expect(await screen.findByText('RECOVERY-EXAMPLE')).toBeVisible();
    expect(authToken.get()).toBe('issued');
    expect(screen.getByRole('button', { name: /guardei os códigos/i })).toBeVisible();
  });
});
