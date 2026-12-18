#!/usr/bin/env node
// Backup cifrado do banco (I2).
// Uso: DATABASE_URL=... BACKUP_PASSPHRASE=... node scripts/backup/backup.mjs [saida.sysadv-backup]
// Requer pg_dump (PostgreSQL client) no PATH, mesma major do servidor (17).
// O arquivo gerado só pode ser aberto com a BACKUP_PASSPHRASE — guarde-a
// no cofre, separada do arquivo.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { encryptBackup } from './envelope.mjs';

const databaseUrl = process.env.DATABASE_URL;
const passphrase = process.env.BACKUP_PASSPHRASE;
if (!databaseUrl) throw new Error('DATABASE_URL_REQUIRED');
if (!passphrase) throw new Error('BACKUP_PASSPHRASE_REQUIRED');

const output = process.argv[2] ?? `sysadv-backup-${new Date().toISOString().slice(0, 10)}.sysadv-backup`;

const dump = spawnSync(
  'pg_dump',
  ['--format=custom', '--no-owner', '--no-privileges', databaseUrl],
  { maxBuffer: 512 * 1024 * 1024 },
);
if (dump.error) throw new Error(`PG_DUMP_NOT_FOUND: instale o cliente PostgreSQL 17 (${dump.error.message})`);
if (dump.status !== 0) throw new Error(`PG_DUMP_FAILED: ${dump.stderr.toString().slice(0, 300)}`);

const envelope = encryptBackup(dump.stdout, passphrase, {
  format: 'pg_dump-custom',
  source: 'sysadv',
});
writeFileSync(output, envelope, { mode: 0o600 });
console.log(`BACKUP_OK: ${output} (${dump.stdout.length} bytes originais, cifrado AES-256-GCM)`);
