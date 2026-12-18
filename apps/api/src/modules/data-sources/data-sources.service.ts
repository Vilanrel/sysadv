import { prisma } from '../../db/prisma.js';
import type { DataSourceInput } from '@sysadv/contracts';
import { buildAuthHeaders, sanitizeSourceForResponse } from './source-config.js';
import { decryptSecret, encryptSecret } from './secret-crypto.js';
import { assertPublicHttpsUrl } from '../../security/ssrf-guard.js';

function cleanUrl(base: string, path?: string) {
  if (!path) return base;
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}
function sanitizedError(error: unknown) {
  return error instanceof Error
    ? error.message
        .slice(0, 500)
        .replace(/(apikey|bearer|authorization)\s+[^\s]+/gi, '$1 [REDACTED]')
    : 'UNKNOWN_ERROR';
}
export class DataSourcesService {
  async list(organizationId: string) {
    const items = await prisma.dataSource.findMany({
      where: { organizationId },
      include: {
        secrets: { select: { secretType: true } },
        healthChecks: { orderBy: { checkedAt: 'desc' }, take: 1 },
      },
      orderBy: [{ priority: 'asc' }, { name: 'asc' }],
    });
    return items.map(sanitizeSourceForResponse);
  }
  async get(organizationId: string, id: string) {
    const source = await prisma.dataSource.findFirst({
      where: { id, organizationId },
      include: {
        secrets: { select: { secretType: true } },
        healthChecks: { orderBy: { checkedAt: 'desc' }, take: 10 },
      },
    });
    if (!source) throw new Error('NOT_FOUND');
    return sanitizeSourceForResponse(source);
  }
  create(organizationId: string, input: DataSourceInput) {
    return prisma.dataSource.create({
      data: {
        organizationId,
        ...input,
        baseUrl: input.baseUrl || null,
        headers: input.headers as any,
        settings: input.settings as any,
      },
    });
  }
  async update(organizationId: string, id: string, input: Partial<DataSourceInput>) {
    const existing = await prisma.dataSource.findFirst({ where: { id, organizationId } });
    if (!existing) throw new Error('NOT_FOUND');
    return prisma.dataSource.update({
      where: { id },
      data: {
        ...input,
        baseUrl: input.baseUrl === undefined ? undefined : input.baseUrl || null,
        headers: input.headers as any,
        settings: input.settings as any,
      },
    });
  }
  async saveSecret(organizationId: string, id: string, secretType: string, value: string) {
    const source = await prisma.dataSource.findFirst({ where: { id, organizationId } });
    if (!source) throw new Error('NOT_FOUND');
    return prisma.dataSourceSecret.upsert({
      where: { sourceId_secretType: { sourceId: id, secretType } },
      update: { encryptedValue: encryptSecret(value), rotatedAt: new Date() },
      create: { sourceId: id, secretType, encryptedValue: encryptSecret(value) },
    });
  }
  async getSecretValueByCode(organizationId: string, code: string, secretType: string) {
    const source = await prisma.dataSource.findFirst({
      where: { organizationId, code },
      include: { secrets: true },
    });
    const row = source?.secrets.find((s) => s.secretType === secretType);
    return row ? decryptSecret(row.encryptedValue) : undefined;
  }
  async runtimeByCode(organizationId: string, code: string) {
    const source = await prisma.dataSource.findFirst({ where: { organizationId, code } });
    if (!source) throw new Error('NOT_FOUND');
    const secrets = await this.secretMap(source.id);
    const settings = (
      source.settings && typeof source.settings === 'object' ? source.settings : {}
    ) as Record<string, unknown>;
    const headers = (
      source.headers && typeof source.headers === 'object' ? source.headers : {}
    ) as Record<string, string>;
    return {
      source,
      secrets,
      settings,
      headers: { ...headers, ...buildAuthHeaders(source.authType, secrets, settings) },
    };
  }
  private async secretMap(sourceId: string) {
    const rows = await prisma.dataSourceSecret.findMany({ where: { sourceId } });
    return Object.fromEntries(rows.map((r) => [r.secretType, decryptSecret(r.encryptedValue)]));
  }
  async testConnection(organizationId: string, id: string) {
    const source = await prisma.dataSource.findFirst({ where: { id, organizationId } });
    if (!source) throw new Error('NOT_FOUND');
    if (['DATAJUD', 'DJEN', 'DOMICILIO', 'MNI', 'OAB_CNA'].includes(source.code))
      throw new Error('JUDICIAL_CONNECTOR_USE_AUTHORIZED_MODULE');
    if (!source.baseUrl) throw new Error('SOURCE_URL_NOT_CONFIGURED');
    const settings = (
      source.settings && typeof source.settings === 'object' ? source.settings : {}
    ) as Record<string, unknown>;
    const secrets = await this.secretMap(source.id);
    const auth = buildAuthHeaders(source.authType, secrets, settings);
    const customHeaders = (
      source.headers && typeof source.headers === 'object' ? source.headers : {}
    ) as Record<string, string>;
    const method =
      typeof settings.testMethod === 'string' ? settings.testMethod.toUpperCase() : 'GET';
    const url = (
      await assertPublicHttpsUrl(
        cleanUrl(
          source.baseUrl,
          typeof settings.testPath === 'string' ? settings.testPath : undefined,
        ),
      )
    ).toString();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), source.timeoutMs);
    const started = Date.now();
    let success = false,
      httpStatus: number | undefined,
      errorMessage: string | undefined;
    try {
      const response = await fetch(url, {
        method,
        headers: {
          ...customHeaders,
          ...auth,
          accept: 'application/json',
          ...(method === 'POST' ? { 'content-type': 'application/json' } : {}),
        },
        body: method === 'POST' ? JSON.stringify(settings.testBody ?? {}) : undefined,
        signal: controller.signal,
        redirect: 'error',
      });
      httpStatus = response.status;
      success = response.ok;
      if (!response.ok) errorMessage = `HTTP_${response.status}`;
    } catch (error) {
      errorMessage = sanitizedError(error);
    } finally {
      clearTimeout(timer);
    }
    const latencyMs = Date.now() - started;
    await prisma.dataSourceHealth.create({
      data: { sourceId: source.id, success, httpStatus, latencyMs, sanitizedError: errorMessage },
    });
    await prisma.dataSource.update({
      where: { id: source.id },
      data: { status: success ? 'ACTIVE' : source.status === 'INACTIVE' ? 'INACTIVE' : 'ERROR' },
    });
    return { success, httpStatus, latencyMs, error: errorMessage, url: new URL(url).origin };
  }
  async sync(organizationId: string, id: string) {
    const source = await prisma.dataSource.findFirst({ where: { id, organizationId } });
    if (!source) throw new Error('NOT_FOUND');
    if (source.status !== 'ACTIVE') throw new Error('SOURCE_INACTIVE');
    if (['DATAJUD', 'DJEN', 'DOMICILIO', 'MNI', 'OAB_CNA'].includes(source.code))
      throw new Error('JUDICIAL_CONNECTOR_USE_AUTHORIZED_MODULE');
    if (!['DATAJUD'].includes(source.code)) throw new Error('CONNECTOR_NOT_IMPLEMENTED');
    await prisma.dataSource.update({ where: { id }, data: { lastSyncAt: new Date() } });
    return { accepted: true, source: source.code, mode: 'ON_DEMAND_PER_PROCESS' };
  }
}
