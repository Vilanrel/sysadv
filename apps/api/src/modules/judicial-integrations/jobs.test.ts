import { describe, expect, it, vi } from 'vitest';
import { normalizeDjenItem } from './adapters.js';
import { commitDjenPage } from './jobs.js';

const database = vi.hoisted(() => ({
  judicialJob: {
    findUniqueOrThrow: vi.fn(async () => ({
      id: 'job',
      status: 'running',
      nextPage: 1,
      organizationId: 'org',
      connectionId: 'connection',
    })),
    update: vi.fn(async () => ({ id: 'job' })),
  },
  dataSource: { findFirst: vi.fn(async () => ({ id: 'source' })) },
  judicialRecordVersion: {
    findUnique: vi.fn(async () => null),
    findFirst: vi.fn(async () => null),
    create: vi.fn(async () => ({ id: 'version' })),
  },
  legalProcess: { findFirst: vi.fn(async () => ({ id: 'process' })) },
  officialPublication: {
    upsert: vi.fn(
      async (_args: {
        create: { availableAt: Date | null; publishedAt: Date | null };
        update: { availableAt: Date | null; publishedAt: Date | null };
      }) => ({ id: 'publication' }),
    ),
  },
  judicialOutbox: { upsert: vi.fn(async () => ({ id: 'event' })) },
}));

vi.mock('../../db/prisma.js', () => ({
  prisma: { $transaction: (run: (tx: typeof database) => unknown) => run(database) },
}));

describe('DJEN publication persistence', () => {
  const saoPauloDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });
  const item = {
    hash: 'publication',
    numeroProcesso: '1051528-57.2024.8.26.0053',
    texto: 'Publicação',
    dataDisponibilizacao: '2028-02-29',
    dataPublicacao: '2028-03-01T00:05:00Z',
  };

  it('writes both civil dates at noon UTC in the create and revision branches', async () => {
    await commitDjenPage('job', [normalizeDjenItem(item)], 1, 1);

    const write = database.officialPublication.upsert.mock.calls[0]?.[0];
    for (const data of [write?.create, write?.update]) {
      expect(data?.availableAt?.toISOString()).toBe('2028-02-29T12:00:00.000Z');
      expect(data?.publishedAt?.toISOString()).toBe('2028-03-01T12:00:00.000Z');
      expect(saoPauloDay.format(data?.availableAt ?? undefined)).toBe('2028-02-29');
      expect(saoPauloDay.format(data?.publishedAt ?? undefined)).toBe('2028-03-01');
    }
  });

  it('writes null for absent or impossible dates', async () => {
    await commitDjenPage(
      'job',
      [
        normalizeDjenItem({
          ...item,
          dataDisponibilizacao: '2026-02-29',
          dataPublicacao: undefined,
        }),
      ],
      1,
      1,
    );

    expect(database.officialPublication.upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ availableAt: null, publishedAt: null }),
        update: expect.objectContaining({ availableAt: null, publishedAt: null }),
      }),
    );
  });
});
