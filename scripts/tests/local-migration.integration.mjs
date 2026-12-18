import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

// Cria e remove somente bancos com nome aleatorio proprio, em um servidor QA local.
const configured = new URL(process.env.DATABASE_URL ?? 'http://invalid');
assert.equal(process.env.SYSADV_TEST_LOCAL_MIGRATION_DB, '1', 'Teste de migracao exige opt-in');
assert.equal(process.env.NODE_ENV, 'test');
assert.equal(process.env.SYSADV_ALLOW_QA_DATA_WRITES, 'true');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(configured.hostname));
assert.equal(configured.pathname, '/sysadv_qa');
assert.equal(configured.searchParams.get('schema') ?? 'public', 'public');

const adminUrl = new URL(configured);
adminUrl.pathname = '/postgres';
const admin = new PrismaClient({ datasources: { db: { url: adminUrl.toString() } } });
const created = [];
const cliPath = resolve('node_modules/prisma/build/index.js');
const guardPath = resolve('scripts/qa/local-migrate.mjs');

function invoke(file, args, url, input) {
  const result = spawnSync(process.execPath, [file, ...args], {
    encoding: 'utf8', input, maxBuffer: 12 * 1024 * 1024,
    env: { ...process.env, DATABASE_URL: url.toString(), SYSADV_LOCAL_MIGRATION_RELEASE: '2026112101' },
  });
  if (result.error) throw result.error;
  return result;
}
function success(result, label) {
  assert.equal(result.status, 0, `${label}: ${result.stdout}\n${result.stderr}`);
  return result.stdout;
}
async function scenario(label, schema) {
  const name = `sysadv_migration_qa_${label}_${randomBytes(6).toString('hex')}`;
  const url = new URL(configured);
  url.pathname = `/${name}`;
  await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  created.push(name);
  const db = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  try {
    const empty = invoke(guardPath, ['--check'], url);
    assert.equal(empty.status, 2);
    assert.match(empty.stderr, /SCHEMA_NOT_RECOGNIZED/);

    const sql = success(invoke(cliPath, ['migrate', 'diff', '--from-empty', '--to-schema-datamodel', schema, '--script'], url), 'Gerar schema anterior');
    success(invoke(cliPath, ['db', 'execute', '--stdin', '--schema', 'prisma/schema.prisma'], url, sql), 'Criar schema anterior');
    await db.$executeRaw`INSERT INTO "Organization" (id, name, "updatedAt") VALUES ('migration-org', 'Preservar escritorio', CURRENT_TIMESTAMP)`;
    await db.$executeRaw`INSERT INTO "User" (id, "organizationId", email, name, "passwordHash", "mfaRequired", "updatedAt")
      VALUES ('migration-user', 'migration-org', 'migration@example.test', 'Preservar usuario', 'pre-existing-password-hash', true, CURRENT_TIMESTAMP)`;
    await db.$executeRaw`INSERT INTO "Session" (id, "userId", "refreshTokenHash", "expiresAt")
      VALUES ('migration-session', 'migration-user', 'pre-existing-refresh-hash', CURRENT_TIMESTAMP + INTERVAL '1 day')`;

    const check = success(invoke(guardPath, ['--check'], url), 'Preflight');
    assert.match(check, /SYSADV_LOCAL_MIGRATION_CHECK_OK/);
    const beforeHistory = await db.$queryRaw`SELECT to_regclass('public._prisma_migrations')::text AS relation`;
    assert.equal(beforeHistory[0].relation, null, 'Preflight modificou o historico');

    assert.match(success(invoke(guardPath, ['--apply'], url), 'Migrar'), /SYSADV_LOCAL_MIGRATION_OK/);
    const user = await db.user.findUniqueOrThrow({ where: { id: 'migration-user' } });
    assert.equal(user.passwordHash, 'pre-existing-password-hash');
    assert.equal(user.name, 'Preservar usuario');
    assert.equal(user.mfaRequired, true);
    const session = await db.session.findUniqueOrThrow({ where: { id: 'migration-session' } });
    assert.equal(session.refreshTokenHash, 'pre-existing-refresh-hash');
    assert.equal(session.authVersion, 0, 'Sessao anterior deve exigir novo login');
    const count = await db.$queryRaw`SELECT count(*)::int AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
    assert.equal(count[0].count, 14);
    assert.match(success(invoke(guardPath, ['--apply'], url), 'Reaplicar'), /SYSADV_LOCAL_MIGRATION_OK/);
    const repeated = await db.$queryRaw`SELECT count(*)::int AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
    assert.equal(repeated[0].count, count[0].count);

    if (label === 'main') {
      const first = '202611180000_baseline_v0101';
      const second = '202611190001_fenalaw_crm_diligences';
      const last = '202612180001_crm_temperature_origin_process_tags';
      function expectHistoryBlock(label) {
        const result = invoke(guardPath, ['--apply'], url);
        assert.equal(result.status, 2, label);
        assert.match(result.stderr, /SCHEMA_HISTORY_CONFLICT/, label);
      }
      await db.$executeRaw`UPDATE "_prisma_migrations" SET rolled_back_at = CURRENT_TIMESTAMP WHERE migration_name = ${second}`;
      expectHistoryBlock('Lacuna entre migrações concluídas');
      await db.$executeRaw`UPDATE "_prisma_migrations" SET rolled_back_at = NULL WHERE migration_name = ${second}`;

      const [original] = await db.$queryRaw`SELECT started_at::text AS stamp FROM "_prisma_migrations" WHERE migration_name = ${first}`;
      await db.$executeRaw`UPDATE "_prisma_migrations" SET started_at = CURRENT_TIMESTAMP + INTERVAL '1 day' WHERE migration_name = ${first}`;
      expectHistoryBlock('Ordem invertida');
      await db.$executeRaw`UPDATE "_prisma_migrations" SET started_at = CAST(${original.stamp} AS timestamptz) WHERE migration_name = ${first}`;

      await db.$executeRaw`INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at, finished_at, applied_steps_count)
        SELECT '00000000-0000-0000-0000-000000000001', checksum, migration_name, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, applied_steps_count
        FROM "_prisma_migrations" WHERE migration_name = ${last}`;
      expectHistoryBlock('Sucesso duplicado');
      await db.$executeRaw`DELETE FROM "_prisma_migrations" WHERE id = '00000000-0000-0000-0000-000000000001'`;

      await db.$executeRaw`DELETE FROM "_prisma_migrations" WHERE migration_name = ${last}`;
      assert.match(success(invoke(guardPath, ['--apply'], url), 'Retomar prefixo incompleto comprovado'), /SYSADV_LOCAL_MIGRATION_OK/);
      console.log('PASS histórico: lacuna, inversão e duplicata rejeitadas; prefixo comprovado retomado.');
      await db.$executeRaw`UPDATE "_prisma_migrations" SET checksum = 'invalid-test-checksum' WHERE migration_name = '20261121140000_mfa'`;
      const rejected = invoke(guardPath, ['--check'], url);
      assert.equal(rejected.status, 2);
      assert.match(rejected.stderr, /MIGRATION_CHECKSUM_MISMATCH/);
    } else {
      await db.$executeRaw`ALTER TABLE "Organization" ADD COLUMN "unexpectedMigrationFixture" TEXT`;
      const rejected = invoke(guardPath, ['--apply'], url);
      assert.equal(rejected.status, 2);
      assert.match(rejected.stderr, /SCHEMA_NOT_RECOGNIZED/);
    }
    console.log(`PASS ${label}: preflight somente leitura, credenciais preservadas, 14 migracoes, sessoes legadas bloqueadas, idempotencia e rejeicao de divergencia`);
  } finally { await db.$disconnect(); }
}
try {
  await scenario('main', 'prisma/local-baselines/schema-d2238e6.prisma');
  await scenario('legacy', 'prisma/baseline/schema.prisma');
} finally {
  for (const name of created) await admin.$executeRawUnsafe(`DROP DATABASE "${name}" WITH (FORCE)`);
  await admin.$disconnect();
}
