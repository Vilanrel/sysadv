#!/usr/bin/env node
// Restore de backup cifrado (I2). DESTRUTIVO no banco de destino:
// exige confirmação explícita SYSADV_RESTORE_CONFIRM=RESTAURAR.
// Uso: DATABASE_URL=... BACKUP_PASSPHRASE=... SYSADV_RESTORE_CONFIRM=RESTAURAR \
//      node scripts/backup/restore.mjs arquivo.sysadv-backup
// Requer pg_restore (PostgreSQL client 17) no PATH. Teste sempre primeiro
// num banco descartável — restore provado vale mais que backup presumido.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decryptBackup } from './envelope.mjs';

const databaseUrl = process.env.DATABASE_URL;
const passphrase = process.env.BACKUP_PASSPHRASE;
const input = process.argv[2];
if (!databaseUrl) throw new Error('DATABASE_URL_REQUIRED');
if (!passphrase) throw new Error('BACKUP_PASSPHRASE_REQUIRED');
if (!input) throw new Error('BACKUP_FILE_REQUIRED');
if (process.env.SYSADV_RESTORE_CONFIRM !== 'RESTAURAR') {
  throw new Error('RESTORE_BLOCKED: defina SYSADV_RESTORE_CONFIRM=RESTAURAR para confirmar a sobrescrita do banco de destino');
}

const { plaintext, createdAt } = decryptBackup(readFileSync(input, 'utf8'), passphrase);
console.log(`Backup de ${createdAt} decifrado e checksum conferido (${plaintext.length} bytes). Restaurando…`);

const dir = mkdtempSync(join(tmpdir(), 'sysadv-restore-'));
try {
  const dumpPath = join(dir, 'backup.dump');
  writeFileSync(dumpPath, plaintext, { mode: 0o600 });
  const restore = spawnSync(
    'pg_restore',
    ['--clean', '--if-exists', '--no-owner', '--no-privileges', `--dbname=${databaseUrl}`, dumpPath],
    { stdio: 'inherit' },
  );
  if (restore.error) throw new Error(`PG_RESTORE_NOT_FOUND: instale o cliente PostgreSQL 17 (${restore.error.message})`);
  if (restore.status !== 0) throw new Error(`PG_RESTORE_FAILED: status ${restore.status}`);
  console.log('RESTORE_OK');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
