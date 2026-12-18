import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicationsService } from './publications.service.js';

const database = vi.hoisted(() => {
  const createdAt = new Date('2026-11-21T14:51:00Z');
  const source = { code: 'DJEN', name: 'DJEN' };
  const defaults = {
    organizationId: 'office',
    processId: 'process',
    actType: 'Aviso',
    createdAt,
    source,
    movementLinks: [],
    availableAt: null,
  };
  const rows = [
    {
      ...defaults,
      id: 'civil',
      source: null,
      publishedAt: new Date('2026-11-21T12:00:00Z'),
      rawMetadata: { providerSecret: 'omitted from timeline' },
    },
    { ...defaults, id: 'manual', publishedAt: new Date('2026-11-21T16:45:00Z') },
    { ...defaults, id: 'next-day', publishedAt: new Date('2026-11-22T00:00:00Z') },
    {
      ...defaults,
      id: 'available-only',
      availableAt: new Date('2026-11-20T12:00:00Z'),
      publishedAt: null,
    },
    { ...defaults, id: 'captured-without-date', publishedAt: null },
  ];

  return {
    findPublications: vi.fn(
      async ({
        where,
      }: {
        where: {
          organizationId: string;
          publishedAt?: { gte?: Date; lt?: Date; lte?: Date };
        };
      }) =>
        rows.filter((row) => {
          if (row.organizationId !== where.organizationId) return false;
          const range = where.publishedAt;
          if (!range) return true;
          if (!row.publishedAt) return false;
          return (
            (!range.gte || row.publishedAt >= range.gte) &&
            (!range.lt || row.publishedAt < range.lt) &&
            (!range.lte || row.publishedAt <= range.lte)
          );
        }),
    ),
    findPublication: vi.fn(async ({ where }: { where: { id: string; organizationId: string } }) =>
      rows.find((row) => row.id === where.id && row.organizationId === where.organizationId),
    ),
    findDjenRecords: vi.fn(
      async ({
        where,
      }: {
        where: {
          organizationId: string;
          namespace: string;
          publicationId: { in: string[] };
        };
      }) =>
        where.organizationId === 'office' && where.namespace === 'DJEN'
          ? where.publicationId.in
              .filter((id) => ['civil', 'available-only', 'captured-without-date'].includes(id))
              .map((id) => ({ publicationId: id }))
          : [],
    ),
  };
});

vi.mock('../../db/prisma.js', () => ({
  prisma: {
    officialPublication: {
      findMany: database.findPublications,
      findFirst: database.findPublication,
    },
    judicialRecordVersion: { findMany: database.findDjenRecords },
    legalProcess: { findFirst: async () => ({ id: 'process', npu: '1051528-57.2024.8.26.0053' }) },
    processMovement: {
      findMany: async () => [
        { id: 'movement', name: 'Andamento', occurredAt: new Date('2026-11-21T19:15:00Z') },
      ],
    },
  },
}));

beforeEach(() => vi.clearAllMocks());
const service = new PublicationsService();

describe('Publication date filtering', () => {
  it('includes the entire selected day and excludes midnight on the next day', async () => {
    const items = await service.list('office', { from: '2026-11-21', to: '2026-11-21' });
    expect(items.map((item) => item.id)).toEqual(['civil', 'manual']);
    expect(database.findPublications).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          publishedAt: {
            gte: new Date('2026-11-21T00:00:00Z'),
            lt: new Date('2026-11-22T00:00:00Z'),
          },
        }),
      }),
    );
  });

  it.each([
    {
      filters: { to: '2026-11-21T10:00:00Z' },
      ids: [],
      range: { lte: new Date('2026-11-21T10:00:00Z') },
    },
    {
      filters: { from: '2026-11-21T13:45:00-0300' },
      ids: ['manual', 'next-day'],
      range: { gte: new Date('2026-11-21T16:45:00Z') },
    },
    {
      filters: { from: '2026-11-21T09:00:00-03:00', to: '2026-11-21T12:00:00.000Z' },
      ids: ['civil'],
      range: { gte: new Date('2026-11-21T12:00:00Z'), lte: new Date('2026-11-21T12:00:00Z') },
    },
    {
      filters: { from: '2026-11-21', to: '2026-11-20T23:00:00-13:00' },
      ids: ['civil'],
      range: { gte: new Date('2026-11-21T00:00:00Z'), lte: new Date('2026-11-21T12:00:00Z') },
    },
    {
      filters: { from: '2026-11-22T01:45:00+09:00', to: '2026-11-21' },
      ids: ['manual'],
      range: { gte: new Date('2026-11-21T16:45:00Z'), lt: new Date('2026-11-22T00:00:00Z') },
    },
  ])('applies date and instant bounds $filters', async ({ filters, ids, range }) => {
    const items = await service.list('office', filters);
    expect(items.map((item) => item.id)).toEqual(ids);
    expect(database.findPublications).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ publishedAt: range }),
      }),
    );
  });

  it.each([
    { from: '2026-02-29' },
    { from: '2026-02-29T00:00:00Z' },
    { to: '2026-11-21T12:00:00' },
    { to: '2026-11-21T12:00:00+99:99' },
    { to: '2026-11-21T12:00:00+24:00' },
    { to: '2026-11-21T12:00:00-03:60' },
    { from: '2026-11-21T10:00:00-03:00', to: '2026-11-21T12:00:00Z' },
    { from: '2026-11-22T01:00:00+01:00', to: '2026-11-21' },
    { from: '2026-11-22', to: '2026-11-21' },
    { to: '' },
  ])('rejects invalid date bounds %j before querying publications', async (filters) => {
    await expect(service.list('office', filters)).rejects.toThrow();
    expect(database.findPublications).not.toHaveBeenCalled();
  });
});

describe('DJEN date precision on API reads', () => {
  it('reports civil dates only for captured rows, including when the source relation is absent', async () => {
    const items = await service.list('office');
    expect(items.find((item) => item.id === 'civil')).toMatchObject({
      publishedOn: '2026-11-21',
      availableOn: null,
    });
    expect(items.find((item) => item.id === 'manual')).toMatchObject({
      publishedOn: null,
      publishedAt: new Date('2026-11-21T16:45:00Z'),
    });
    await expect(service.get('office', 'civil')).resolves.toMatchObject({
      publishedOn: '2026-11-21',
    });
  });

  it('returns civil precision for the selected DJEN date and omits raw metadata from the timeline', async () => {
    const { items } = await service.timeline('office', 'process');
    const civil = items.find((item) => item.id === 'civil');
    expect(civil).toMatchObject({ civilDate: '2026-11-21' });
    expect(civil).not.toHaveProperty('rawMetadata');
    expect(items.find((item) => item.id === 'available-only')).toMatchObject({
      civilDate: '2026-11-20',
    });
    expect(items.find((item) => item.id === 'captured-without-date')).toMatchObject({
      civilDate: null,
      date: '2026-11-21T14:51:00.000Z',
    });
    expect(items.find((item) => item.id === 'manual')).toMatchObject({
      civilDate: null,
      date: '2026-11-21T16:45:00.000Z',
    });
    expect(items.find((item) => item.id === 'movement')).toMatchObject({
      date: '2026-11-21T19:15:00.000Z',
    });
  });
});
