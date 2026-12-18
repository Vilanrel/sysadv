import { publicationSchema } from '@sysadv/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicationsService } from './publications.service.js';

const database = vi.hoisted(() => {
  type Row = { id: string; fingerprint: string; npu: string; processId: string | undefined };
  const publications = new Map<string, Row>();
  return {
    publications,
    findProcess: vi.fn(
      async ({ where }: { where: { organizationId: string; npu: string; deletedAt: null } }) =>
        where.organizationId === 'office' && where.npu === '1051528-57.2024.8.26.0053'
          ? { id: 'process' }
          : null,
    ),
    upsert: vi.fn(
      async ({
        where,
        update,
        create,
      }: {
        where: { organizationId_fingerprint: { organizationId: string; fingerprint: string } };
        update: Partial<Row>;
        create: Omit<Row, 'id'>;
      }) => {
        const key = where.organizationId_fingerprint.fingerprint;
        const previous = publications.get(key);
        const row = previous
          ? { ...previous, ...update }
          : { ...create, id: 'publication-' + (publications.size + 1) };
        publications.set(key, row);
        return row;
      },
    ),
  };
});

vi.mock('../../db/prisma.js', () => ({
  prisma: {
    legalProcess: { findFirst: database.findProcess },
    judicialRecordVersion: { findMany: async () => [] },
    dataSource: { findFirst: async () => null },
    officialPublication: {
      findFirst: async ({ where }: { where: { id: string } }) =>
        [...database.publications.values()].find((row) => row.id === where.id),
      findMany: async ({ where }: { where: { fingerprint: { in: string[] } } }) =>
        where.fingerprint.in.flatMap((key) => database.publications.get(key) ?? []),
      upsert: database.upsert,
    },
    publicationParty: { deleteMany: async () => ({ count: 0 }) },
    publicationLawyer: { deleteMany: async () => ({ count: 0 }) },
    $transaction: async (writes: Promise<unknown>[]) => Promise.all(writes),
  },
}));

const service = new PublicationsService();
const content = {
  actType: 'Aviso',
  content: 'Publicação de teste',
  externalId: 'notice-1',
  parties: [],
  lawyers: [],
};
const masked = '1051528-57.2024.8.26.0053';
const digits = '10515285720248260053';

beforeEach(() => {
  database.publications.clear();
  vi.clearAllMocks();
});

describe('Official publication import', () => {
  it.each(['abcdefghij', '1051528-56.2024.8.26.0053', 'X10515285720248260053'])(
    'rejects invalid NPU %s at the HTTP contract',
    (npu) => {
      expect(publicationSchema.safeParse({ ...content, npu }).success).toBe(false);
    },
  );

  it('rejects invalid NPU before reading or writing publication data on a direct call', async () => {
    await expect(
      service.importOne('office', undefined, { ...content, npu: '10515285620248260053' }),
    ).rejects.toThrow('INVALID_NPU');
    expect(database.findProcess).not.toHaveBeenCalled();
    expect(database.upsert).not.toHaveBeenCalled();
  });

  it('links either format to the same process and upserts the same publication', async () => {
    const compact = await service.importOne(
      'office',
      undefined,
      publicationSchema.parse({ ...content, npu: digits }),
    );
    const canonical = await service.importOne(
      'office',
      undefined,
      publicationSchema.parse({ ...content, npu: masked }),
    );
    expect(compact).toMatchObject({ npu: masked, processId: 'process' });
    expect(canonical.id).toBe(compact.id);
    expect(database.publications.size).toBe(1);
  });

  it('reuses a publication imported under its compact fingerprint before canonicalization', async () => {
    const legacyFingerprint = 'MANUAL_PUBLICATION:fba64cdfcd2b6ad6';
    database.publications.set(legacyFingerprint, {
      id: 'existing',
      fingerprint: legacyFingerprint,
      npu: digits,
      processId: undefined,
    });

    const result = await service.importOne(
      'office',
      undefined,
      publicationSchema.parse({ ...content, npu: masked }),
    );
    expect(result).toMatchObject({ id: 'existing', npu: masked, processId: 'process' });
    expect(database.publications.size).toBe(1);
  });
});
