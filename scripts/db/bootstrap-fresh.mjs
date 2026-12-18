#!/usr/bin/env node
/**
 * Bootstrap de banco VAZIO (I2).
 *
 * A migração baseline `202611180000_baseline_v0101` é apenas um marcador:
 * o DDL completo da v0.10.1 vive em `prisma/baseline/schema.prisma`.
 * Rodar `prisma migrate deploy` direto num banco vazio falha na primeira
 * migração incremental (relation "Organization" does not exist).
 *
 * Este script automatiza o ritual comprovado na publicação de 2026-12-18:
 *   1. gera o DDL da baseline (migrate diff --from-empty);
 *   2. aplica o DDL no banco (prisma db execute);
 *   3. marca a baseline como aplicada (migrate resolve --applied);
 *   4. aplica as migrações incrementais (migrate deploy).
 *
 * Segurança:
 * - exige SYSADV_BOOTSTRAP_FRESH=1 e DATABASE_URL;
 * - o DDL da baseline falha em CREATE TABLE duplicado se o banco não
 *   estiver vazio, antes de qualquer migração ser marcada;
 * - nunca altera a migração baseline já aplicada em produção (checksum).
 *
 * Uso:
 *   SYSADV_BOOTSTRAP_FRESH=1 DATABASE_URL=postgresql://... \
 *     node scripts/db/bootstrap-fresh.mjs
 * Depois: seed do admin (SEED_ADMIN_PASSWORD) conforme runbook.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

if (process.env.SYSADV_BOOTSTRAP_FRESH !== '1') {
	console.error('Recusado: defina SYSADV_BOOTSTRAP_FRESH=1 para confirmar banco vazio.');
	process.exit(2);
}
if (!process.env.DATABASE_URL) {
	console.error('Recusado: DATABASE_URL ausente.');
	process.exit(2);
}

const run = (args, opts = {}) =>
	execFileSync('npx', args, { stdio: 'inherit', env: process.env, ...opts });
const capture = (args) =>
	execFileSync('npx', args, { env: process.env, encoding: 'utf8' });

// Banco precisa estar vazio: o passo 2 falha em CREATE TABLE duplicado
// se as tabelas já existirem, antes de qualquer migração ser marcada.
const workDir = mkdtempSync(path.join(tmpdir(), 'sysadv-bootstrap-'));

// 1. DDL da baseline v0.10.1.
const ddl = capture([
	'prisma',
	'migrate',
	'diff',
	'--from-empty',
	'--to-schema-datamodel',
	'prisma/baseline/schema.prisma',
	'--script',
]);
if (!ddl.includes('CREATE TABLE')) {
	console.error('DDL da baseline vazio ou inesperado. Abortando.');
	process.exit(1);
}
const ddlFile = path.join(workDir, 'baseline.sql');
writeFileSync(ddlFile, ddl);

// 2. Aplica o DDL (falha se o banco não estiver vazio).
run(['prisma', 'db', 'execute', '--file', ddlFile, '--schema', 'prisma/schema.prisma']);

// 3. Marca a baseline como aplicada.
run(['prisma', 'migrate', 'resolve', '--applied', '202611180000_baseline_v0101']);

// 4. Migrações incrementais.
run(['prisma', 'migrate', 'deploy']);

console.log('Bootstrap concluído: baseline + migrações incrementais aplicadas.');
console.log('Próximo passo: seed do admin conforme docs/operations/DEPLOY_RENDER_NEON.md.');
