import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';

/**
 * Storage de documentos (I2).
 * - driver `db` (padrão): bytes na tabela DocumentBlob do Neon — persiste
 *   entre deploys/restarts sem custo de serviço novo. Adequado ao volume
 *   de homologação; para volume grande, migrar para object storage S3.
 * - driver `fs`: disco local em DOCUMENT_STORAGE_PATH (dev ou disco
 *   persistente pago). No Render free o disco é efêmero: não usar lá.
 */
const root = path.resolve(env.DOCUMENT_STORAGE_PATH);

export function safeStoragePath(key: string) {
  const result = path.resolve(root, key);
  if (!result.startsWith(root + path.sep)) throw new Error('INVALID_STORAGE_PATH');
  return result;
}

export async function storeBytes(bytes: Buffer) {
  const key = randomUUID();
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (env.STORAGE_DRIVER === 'db') {
    await prisma.$executeRaw`INSERT INTO "DocumentBlob" ("storageKey", "bytes", "sha256", "sizeBytes") VALUES (${key}, ${bytes}, ${sha256}, ${bytes.length})`;
  } else {
    await mkdir(root, { recursive: true });
    await writeFile(safeStoragePath(key), bytes, { flag: 'wx' });
  }
  return { storageKey: key, sha256, sizeBytes: bytes.length };
}

export async function readStoredBytes(key: string): Promise<Buffer> {
  if (env.STORAGE_DRIVER === 'db') {
    const rows = await prisma.$queryRaw<
      Array<{ bytes: Buffer }>
    >`SELECT "bytes" FROM "DocumentBlob" WHERE "storageKey" = ${key}`;
    if (!rows[0]) throw new Error('STORED_BYTES_NOT_FOUND');
    return Buffer.from(rows[0].bytes);
  }
  return readFile(safeStoragePath(key));
}

export async function deleteStoredBytes(key: string): Promise<void> {
  if (env.STORAGE_DRIVER === 'db') {
    await prisma.$executeRaw`DELETE FROM "DocumentBlob" WHERE "storageKey" = ${key}`;
    return;
  }
  await unlink(safeStoragePath(key));
}
