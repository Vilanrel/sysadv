import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ProcessDetailsPage } from '../processes/ProcessDetailsPage';
import { PublicationsPage } from './PublicationsPage';

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ has: () => false }) }));
vi.mock('../../components/feedback', () => ({ useFeedback: () => ({}) }));
vi.mock('../documents/DocumentsPanel', () => ({ DocumentsPanel: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const civilDate = '2026-11-21';
const civilDisplay = '21/11/2026';
const capturedAt = '2026-11-21T12:00:00.000Z';
const realTime = '2026-11-21T16:45:00.000Z';
const realTimeDisplay = new Date(realTime).toLocaleString('pt-BR');

it('shows only the DJEN civil day in the publication list and detail while keeping real publication times', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json([
      {
        id: 'djen',
        actType: 'Aviso do DJEN',
        title: 'Edital',
        publishedAt: capturedAt,
        publishedOn: civilDate,
      },
      { id: 'manual', actType: 'Importação manual', publishedAt: realTime, publishedOn: null },
    ]),
  );
  render(
    <MemoryRouter>
      <PublicationsPage />
    </MemoryRouter>,
  );

  const djen = (await screen.findByText('Aviso do DJEN')).closest('tr')!;
  const manual = screen.getByText('Importação manual').closest('tr')!;
  expect(within(djen).getByText(civilDisplay)).toBeTruthy();
  expect(within(manual).getByText(realTimeDisplay)).toBeTruthy();

  await userEvent.click(within(djen).getByRole('button', { name: 'Detalhes' }));
  const detail = screen.getByRole('heading', { name: 'Edital' }).closest('section')!;
  expect(within(detail).getByText(civilDisplay)).toBeTruthy();
});

it('shows only the DJEN civil day in the timeline while keeping the movement time', async () => {
  vi.stubGlobal('fetch', async (url: string) =>
    url.endsWith('/timeline')
      ? Response.json({
          items: [
            {
              id: 'djen',
              type: 'PUBLICATION',
              label: 'Edital do DJEN',
              date: capturedAt,
              civilDate,
            },
            { id: 'movement', type: 'MOVEMENT', label: 'Andamento processual', date: realTime },
          ],
        })
      : Response.json({ id: 'process', npu: '1051528-57.2024.8.26.0053' }),
  );
  render(
    <MemoryRouter initialEntries={['/processes/process']}>
      <Routes>
        <Route path="/processes/:id" element={<ProcessDetailsPage />} />
      </Routes>
    </MemoryRouter>,
  );

  const djen = (await screen.findByText('Edital do DJEN')).closest('article')!;
  const movement = screen.getByText('Andamento processual').closest('article')!;
  expect(within(djen).getByText(civilDisplay)).toBeTruthy();
  expect(within(movement).getByText(realTimeDisplay)).toBeTruthy();
});
