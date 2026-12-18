import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { DeadlinesPage } from './DeadlinesPage';
const has = () => true;
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ has }) }));
vi.mock('../../components/feedback', () => ({ useFeedback: () => ({}) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('shows the impact queue, requests a recalculation and leaves approval as a separate action', async () => {
  let recalculated = false;
  const fetcher = vi.fn(async (path: string, init: RequestInit) => {
    let items: unknown[] = [];
    if (path === '/api/deadlines/case1/recalculate' && init.method === 'POST') recalculated = true;
    if (path === '/api/deadlines?status=NEEDS_REVIEW' && !recalculated) {
      items = [
        {
          id: 'case1',
          ruleCode: 'REGRA',
          status: 'NEEDS_REVIEW',
          legalDueOn: '2026-11-20',
          internalDueOn: '2026-11-12',
        },
      ];
    }
    return new Response(JSON.stringify({ items }));
  });
  vi.stubGlobal('fetch', fetcher);
  const user = userEvent.setup();
  render(<DeadlinesPage />);
  await user.click(screen.getByRole('tab', { name: 'Prazos do escritório' }));
  await user.selectOptions(screen.getByLabelText('Fila de prazos'), 'NEEDS_REVIEW');
  const button = await screen.findByRole('button', { name: 'Recalcular' });
  expect(screen.queryByRole('button', { name: 'Revisar' })).toBeNull();
  await user.click(button);
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Recalcular' })).toBeNull());
  expect(recalculated).toBe(true);
  expect(fetcher.mock.calls.some(([url]) => url.endsWith('/approve'))).toBe(false);
});
