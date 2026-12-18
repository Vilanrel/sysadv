import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import type { PublicationInput } from '@sysadv/contracts';
import { formatCnjNpu } from '../processes/npu.js';
import { createPublicationFingerprint, mergeTimelineItems } from './publication-utils.js';

const publicationDateBound = z.union([
  z
    .string()
    .date()
    .transform((value) => ({ instant: new Date(value), civil: true })),
  z
    .string()
    .datetime({ offset: true })
    .refine((value) => Number.isFinite(Date.parse(value)), 'INVALID_PUBLICATION_TIMESTAMP')
    .transform((value) => ({ instant: new Date(value), civil: false })),
]);

const publicationDateRange = z
  .object({
    from: publicationDateBound.optional(),
    to: publicationDateBound.optional(),
  })
  .transform(({ from, to }, context) => {
    const start = from?.instant;
    if (!to) return start ? { gte: start } : undefined;

    const end = to.instant;
    if (to.civil) end.setUTCDate(end.getUTCDate() + 1);
    if (start && (start > end || (to.civil && start.getTime() === end.getTime()))) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to'],
        message: 'INVALID_PUBLICATION_DATE_RANGE',
      });
      return z.NEVER;
    }
    return to.civil ? { gte: start, lt: end } : { gte: start, lte: end };
  });

type PublicationFilters = {
  npu?: string;
  tribunal?: string;
  actType?: string;
  sourceId?: string;
  from?: string;
  to?: string;
  q?: string;
};

function publicationCivilDates(
  row: { publishedAt: Date | null; availableAt: Date | null },
  isDjen: boolean,
) {
  return {
    publishedOn: isDjen ? (row.publishedAt?.toISOString().slice(0, 10) ?? null) : null,
    availableOn: isDjen ? (row.availableAt?.toISOString().slice(0, 10) ?? null) : null,
  };
}

export class PublicationsService {
  private async djenPublicationIds(organizationId: string, publications: { id: string }[]) {
    if (!publications.length) return new Set<string | null>();
    const records = await prisma.judicialRecordVersion.findMany({
      where: {
        organizationId,
        namespace: 'DJEN',
        publicationId: { in: publications.map((row) => row.id) },
      },
      distinct: ['publicationId'],
      select: { publicationId: true },
    });
    return new Set(records.map((row) => row.publicationId));
  }

  async list(organizationId: string, filters: PublicationFilters = {}) {
    const publishedAt = publicationDateRange.parse({ from: filters.from, to: filters.to });

    const rows = await prisma.officialPublication.findMany({
      where: {
        organizationId,
        npu: filters.npu ? { contains: filters.npu } : undefined,
        tribunal: filters.tribunal
          ? { contains: filters.tribunal, mode: 'insensitive' }
          : undefined,
        actType: filters.actType ? { contains: filters.actType, mode: 'insensitive' } : undefined,
        sourceId: filters.sourceId,
        publishedAt,
        OR: filters.q
          ? [
              { content: { contains: filters.q, mode: 'insensitive' } },
              { title: { contains: filters.q, mode: 'insensitive' } },
              { parties: { some: { name: { contains: filters.q, mode: 'insensitive' } } } },
              { lawyers: { some: { name: { contains: filters.q, mode: 'insensitive' } } } },
            ]
          : undefined,
      },
      include: {
        source: { select: { id: true, code: true, name: true } },
        process: { select: { id: true, npu: true } },
        parties: true,
        lawyers: true,
        movementLinks: true,
      },
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
      take: 250,
    });
    const djenIds = await this.djenPublicationIds(organizationId, rows);
    return rows.map((row) => ({ ...row, ...publicationCivilDates(row, djenIds.has(row.id)) }));
  }

  async get(organizationId: string, id: string) {
    const row = await prisma.officialPublication.findFirst({
      where: { id, organizationId },
      include: { source: true, process: true, parties: true, lawyers: true, movementLinks: true },
    });
    if (!row) throw new Error('NOT_FOUND');
    const djenIds = await this.djenPublicationIds(organizationId, [row]);
    return { ...row, ...publicationCivilDates(row, djenIds.has(row.id)) };
  }

  private async correlate(
    processId: string | undefined,
    publicationId: string,
    publishedAt?: string,
  ) {
    if (!processId || !publishedAt) return;
    const date = new Date(publishedAt);
    if (Number.isNaN(date.getTime())) return;
    const from = new Date(date);
    from.setUTCHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setUTCDate(to.getUTCDate() + 1);
    const movement = await prisma.processMovement.findFirst({
      where: { processId, occurredAt: { gte: from, lt: to } },
      orderBy: { occurredAt: 'desc' },
    });
    if (!movement) return;
    await prisma.publicationMovementLink.upsert({
      where: { publicationId_movementRef: { publicationId, movementRef: movement.id } },
      update: { method: 'DATE_MATCH', score: 0.75 },
      create: { publicationId, movementRef: movement.id, method: 'DATE_MATCH', score: 0.75 },
    });
  }
  async importOne(organizationId: string, sourceId: string | undefined, input: PublicationInput) {
    const npu = formatCnjNpu(input.npu);
    if (!npu) throw new Error('INVALID_NPU');

    const process = await prisma.legalProcess.findFirst({
      where: { organizationId, npu, deletedAt: null },
    });
    const source = sourceId
      ? await prisma.dataSource.findFirst({ where: { id: sourceId, organizationId } })
      : await prisma.dataSource.findFirst({ where: { organizationId, code: 'DJEN' } });
    const identity = {
      sourceCode: source?.code ?? 'MANUAL_PUBLICATION',
      externalId: input.externalId,
      content: input.content,
      publishedAt: input.publishedAt,
    };
    const canonicalFingerprint = createPublicationFingerprint({ ...identity, npu });
    const compactFingerprint = createPublicationFingerprint({
      ...identity,
      npu: npu.replace(/[.-]/g, ''),
    });
    // Reuse a previously imported compact NPU without changing the publication's ID.
    const existing = await prisma.officialPublication.findMany({
      where: { organizationId, fingerprint: { in: [canonicalFingerprint, compactFingerprint] } },
      select: { fingerprint: true },
    });
    const fingerprint = existing.length === 1 ? existing[0].fingerprint : canonicalFingerprint;
    const publication = {
      npu,
      processId: process?.id,
      sourceId: source?.id,
      tribunal: input.tribunal,
      judgingBody: input.judgingBody,
      actType: input.actType,
      availableAt: input.availableAt ? new Date(input.availableAt) : null,
      publishedAt: input.publishedAt ? new Date(input.publishedAt) : null,
      title: input.title,
      content: input.content,
      sourceUrl: input.sourceUrl,
      rawMetadata: input.rawMetadata as any,
    };
    const row = await prisma.officialPublication.upsert({
      where: { organizationId_fingerprint: { organizationId, fingerprint } },
      update: publication,
      create: { organizationId, externalId: input.externalId, fingerprint, ...publication },
    });
    await prisma.$transaction([
      prisma.publicationParty.deleteMany({ where: { publicationId: row.id } }),
      prisma.publicationLawyer.deleteMany({ where: { publicationId: row.id } }),
      ...(input.parties.length
        ? [
            prisma.publicationParty.createMany({
              data: input.parties.map((party) => ({ ...party, publicationId: row.id })),
            }),
          ]
        : []),
      ...(input.lawyers.length
        ? [
            prisma.publicationLawyer.createMany({
              data: input.lawyers.map((lawyer) => ({ ...lawyer, publicationId: row.id })),
            }),
          ]
        : []),
    ]);
    await this.correlate(process?.id, row.id, input.publishedAt);
    return this.get(organizationId, row.id);
  }
  async timeline(organizationId: string, processId: string) {
    const process = await prisma.legalProcess.findFirst({
      where: { id: processId, organizationId, deletedAt: null },
    });
    if (!process) throw new Error('NOT_FOUND');
    const [movements, publications] = await Promise.all([
      prisma.processMovement.findMany({
        where: { processId },
        orderBy: { occurredAt: 'desc' },
        take: 300,
      }),
      prisma.officialPublication.findMany({
        where: { processId, organizationId },
        include: {
          source: { select: { code: true, name: true } },
          parties: true,
          lawyers: true,
          movementLinks: true,
        },
        orderBy: { publishedAt: 'desc' },
        take: 200,
      }),
    ]);
    const djenIds = await this.djenPublicationIds(organizationId, publications);
    const movementMap = new Map(movements.map((row) => [row.id, row]));
    const movementItems = movements.map((row) => ({
      type: 'MOVEMENT' as const,
      date: (row.occurredAt ?? row.createdAt).toISOString(),
      label: row.name,
      id: row.id,
      provider: row.provider,
      code: row.code,
      judgingBody: row.judgingBody,
    }));
    const publicationItems = publications.map((row) => {
      const { publishedOn, availableOn } = publicationCivilDates(row, djenIds.has(row.id));
      return {
        type: 'PUBLICATION' as const,
        date: (row.publishedAt ?? row.availableAt ?? row.createdAt).toISOString(),
        civilDate: publishedOn ?? availableOn,
        label: row.title ?? row.actType,
        id: row.id,
        actType: row.actType,
        tribunal: row.tribunal,
        judgingBody: row.judgingBody,
        source: row.source,
        content: row.content,
        parties: row.parties,
        lawyers: row.lawyers,
        movementLinks: row.movementLinks,
        correlatedMovements: row.movementLinks
          .map((link) => movementMap.get(link.movementRef))
          .filter(Boolean),
      };
    });
    return {
      process: { id: process.id, npu: process.npu },
      items: mergeTimelineItems(movementItems, publicationItems),
    };
  }
  async refresh(_organizationId: string, _processId: string): Promise<never> {
    throw new Error('DJEN_LEGACY_CONNECTOR_DISABLED');
  }
}
