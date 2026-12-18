import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../../db/prisma.js';
import { assertCanGeneratePackage, assertPjcImport } from './pjecalc-policy.js';
import { buildPjeCalcManifest, compareParameters, sha256Bytes } from './pjecalc-package.js';
const root = () => process.env.PJECALC_STORAGE_DIR ?? '/data/pjecalc';
export class PjeCalcService {
  async get(id: string, org: string) {
    return prisma.calculation.findFirst({
      where: { id, organizationId: org },
      include: {
        process: { select: { id: true, npu: true, claimant: true, defendant: true } },
        versions: { orderBy: { version: 'desc' } },
        packages: { orderBy: { createdAt: 'desc' } },
        executions: { orderBy: { createdAt: 'desc' } },
        artifacts: { orderBy: { createdAt: 'desc' } },
      },
    });
  }
  async validate(id: string, org: string, userId: string) {
    const c = await prisma.calculation.findFirst({ where: { id, organizationId: org } });
    if (!c) throw new Error('NOT_FOUND');
    const next = c.currentVersion + 1;
    return prisma.$transaction(async (tx) => {
      const v = await tx.calculationVersion.create({
        data: {
          calculationId: c.id,
          version: next,
          parameters: (c.parameters ?? {}) as any,
          notes: c.notes,
          validatedById: userId,
          validatedAt: new Date(),
        },
      });
      await tx.calculation.update({
        where: { id: c.id },
        data: { currentVersion: next, status: 'VALIDATED', validatedAt: new Date() },
      });
      return v;
    });
  }
  async generatePreparationPackage(id: string, org: string) {
    const c = await prisma.calculation.findFirst({
      where: { id, organizationId: org },
      include: { process: true },
    });
    if (!c) throw new Error('NOT_FOUND');
    assertCanGeneratePackage(c.status);
    const manifest = buildPjeCalcManifest({
      calculationId: c.id,
      version: c.currentVersion,
      npu: c.process.npu,
      parameters: c.parameters ?? {},
    });
    const bytes = Buffer.from(JSON.stringify(manifest, null, 2));
    const dir = path.join(root(), c.id);
    await mkdir(dir, { recursive: true });
    const fileName = `sysadv-${c.process.npu.replace(/\D/g, '')}-v${c.currentVersion}.sysadv-pjecalc.json`;
    const storagePath = path.join(dir, fileName);
    await writeFile(storagePath, bytes);
    const pkg = await prisma.pjeCalcPackage.create({
      data: {
        calculationId: c.id,
        version: c.currentVersion,
        fileName,
        storagePath,
        sha256: sha256Bytes(bytes),
        manifest: manifest as any,
      },
    });
    await prisma.calculation.update({ where: { id: c.id }, data: { status: 'PJC_GENERATED' } });
    return {
      ...pkg,
      compatibility: 'PREPARATION_PACKAGE',
      message:
        'Pacote de preparação SysADV. O arquivo .PJC compatível deve ser produzido/exportado pelo PJe-Calc ou pelo agente local.',
    };
  }
  async importPjc(id: string, org: string, fileName: string, bytes: Buffer) {
    const c = await prisma.calculation.findFirst({ where: { id, organizationId: org } });
    if (!c) throw new Error('NOT_FOUND');
    assertPjcImport(fileName, bytes);
    const dir = path.join(root(), c.id);
    await mkdir(dir, { recursive: true });
    const safe = `${Date.now()}-${path.basename(fileName)}`;
    const storagePath = path.join(dir, safe);
    await writeFile(storagePath, bytes);
    const artifact = await prisma.pjeCalcArtifact.create({
      data: {
        calculationId: c.id,
        kind: 'PJC',
        fileName: path.basename(fileName),
        storagePath,
        mimeType: 'application/octet-stream',
        sha256: sha256Bytes(bytes),
        sizeBytes: bytes.byteLength,
      },
    });
    await prisma.calculation.update({ where: { id: c.id }, data: { status: 'COMPLETED' } });
    return artifact;
  }
  async compare(id: string, org: string, a: number, b: number) {
    const c = await prisma.calculation.findFirst({ where: { id, organizationId: org } });
    if (!c) throw new Error('NOT_FOUND');
    const vs = await prisma.calculationVersion.findMany({
      where: { calculationId: id, version: { in: [a, b] } },
    });
    const va = vs.find((v) => v.version === a),
      vb = vs.find((v) => v.version === b);
    if (!va || !vb) throw new Error('VERSION_NOT_FOUND');
    return {
      from: a,
      to: b,
      changes: compareParameters(va.parameters as any, vb.parameters as any),
    };
  }
  async queue(id: string, org: string) {
    const c = await prisma.calculation.findFirst({ where: { id, organizationId: org } });
    if (!c) throw new Error('NOT_FOUND');
    assertCanGeneratePackage(c.status);
    const agent = await prisma.pjeCalcAgent.findFirst({
      where: { organizationId: org, status: 'ACTIVE' },
      orderBy: { lastHeartbeatAt: 'desc' },
    });
    if (!agent) throw new Error('AGENT_NOT_CONFIGURED');
    const ex = await prisma.pjeCalcExecution.create({
      data: { calculationId: id, agentId: agent.id, status: 'QUEUED' },
    });
    await prisma.calculation.update({ where: { id }, data: { status: 'QUEUED' } });
    return ex;
  }
}
