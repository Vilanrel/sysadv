#!/usr/bin/env node
/** Atualização local: reconhece somente schemas conhecidos e migrações aditivas. */
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {PrismaClient} from '@prisma/client';

const release='2026112101';
const previous=[
  '202611180000_baseline_v0101',
  '202611190001_fenalaw_crm_diligences','202611190002_workflow_rules',
  '202611190003_notification_inbox','202611190004_asset_research',
  '202611190005_office_subscription','202611190006_notification_emails',
  '202611190007_crm_interactions','202611190008_onboarding_progress',
  '202611190009_diligence_evidence','202611190010_citation_human_review',
  '202611190011_legal_ai_settings',
];
const approved=[...previous,'20261121140000_mfa','202612180001_crm_temperature_origin_process_tags','202612180002_document_blob_storage','202612180003_rls_org_isolation','202612180004_fk_indexes'];
const fail=code=>{throw new Error(code);};
let db;

function cli(args,{comparison=false}={}){
  const result=spawnSync(process.execPath,[resolve('node_modules/prisma/build/index.js'),...args],{
    encoding:'utf8',env:process.env,maxBuffer:8*1024*1024,
  });
  if(comparison){
    if(result.status===0)return true;
    if(result.status===2)return false;
    fail('SCHEMA_COMPARISON_FAILED');
  }
  if(result.error||result.status!==0)fail('PRISMA_OPERATION_FAILED');
}
const equalsSchema=target=>cli(['migrate','diff',
  '--from-schema-datasource','prisma/schema.prisma',
  '--to-schema-datamodel',target,'--exit-code'],{comparison:true});
const digest=s=>createHash('sha256').update(s).digest('hex');

try{
  const mode=process.argv[2];
  if(!['--check','--apply'].includes(mode))fail('INVALID_MODE');
  if(process.env.SYSADV_LOCAL_MIGRATION_RELEASE!==release)fail('LOCAL_RELEASE_NOT_SELECTED');
  let url, database;
  try {
    url = new URL(process.env.DATABASE_URL);
    database = decodeURIComponent(url.pathname.slice(1));
  } catch { fail('DATABASE_NOT_LOCAL'); }

  const expected = process.env.SYSADV_LOCAL_BACKUP_DB;
  const dockerHost = ['sysadv-postgres', 'sysadv-db'].includes(url.hostname);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || (!dockerHost && !loopback)) fail('DATABASE_NOT_LOCAL');
  // Allow connection tuning without permitting a second host, database or search path.
  const permittedOptions = ['schema', 'connect_timeout', 'pool_timeout', 'connection_limit', 'socket_timeout', 'sslmode', 'statement_cache_size'];
  const options = [...url.searchParams.keys()];
  if (!database || url.hash || options.some(key => !permittedOptions.includes(key)) ||
      new Set(options).size !== options.length || (url.searchParams.get('schema') ?? 'public') !== 'public') {
    fail('DATABASE_BACKUP_MISMATCH');
  }
  if (expected !== undefined || dockerHost) {
    if (!dockerHost || !expected || database !== expected || (url.port || '5432') !== '5432') fail('DATABASE_BACKUP_MISMATCH');
  } else {
    const isolatedQa = process.env.NODE_ENV === 'test' && process.env.SYSADV_ALLOW_QA_DATA_WRITES === 'true' &&
      /^(?:sysadv_qa|sysadv_migration_qa_(?:main|legacy)_[0-9a-f]{12})$/.test(database);
    if (!loopback || !isolatedQa) fail('DATABASE_NOT_LOCAL');
  }

  const dirs=readdirSync('prisma/migrations',{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>x.name).sort();
  if(JSON.stringify(dirs)!==JSON.stringify(approved))fail('UNREVIEWED_MIGRATIONS');
  const checksums=new Map();
  for(const name of approved){
    const sql=readFileSync(`prisma/migrations/${name}/migration.sql`,'utf8');
    const normalized=sql.replace(/\r\n/g,'\n');
    checksums.set(name,new Set([digest(sql),digest(normalized),digest(normalized.replace(/\n/g,'\r\n'))]));
    const statements=sql.replace(/^\s*--.*$/gm,'');
    if(/\b(?:DROP\s+(?:TABLE|COLUMN|TYPE|INDEX|SCHEMA)|TRUNCATE\s+|DELETE\s+FROM\s+|UPDATE\s+\S+\s+SET\s+)/i.test(statements))fail('NON_ADDITIVE_MIGRATION');
  }

  db=new PrismaClient();
  const [identity] = await db.$queryRaw`SELECT current_database() AS database, current_schema()::text AS schema, inet_server_port() AS port`;
  if (identity.database !== database || identity.schema !== 'public' || (dockerHost && identity.port !== 5432)) {
    fail('DATABASE_BACKUP_MISMATCH');
  }
  const found=await db.$queryRaw`SELECT to_regclass('public._prisma_migrations')::text AS relation`;
  const history=found[0]?.relation?await db.$queryRaw`
    SELECT migration_name AS name, checksum, finished_at AS finished, rolled_back_at AS rollback
    FROM "_prisma_migrations" ORDER BY started_at, id
  `:[];
  if(history.some(x=>!approved.includes(x.name)||(!x.finished&&!x.rollback)))fail('UNKNOWN_OR_FAILED_MIGRATION');
  if(history.some(x=>x.finished&&!x.rollback&&!checksums.get(x.name).has(x.checksum)))fail('MIGRATION_CHECKSUM_MISMATCH');
  const applied=history.filter(x=>x.finished&&!x.rollback).map(x=>x.name);

  let recognized;
  if(equalsSchema('prisma/schema.prisma'))recognized=approved;
  else if(equalsSchema('prisma/local-baselines/schema-d2238e6.prisma'))recognized=previous;
  else if(equalsSchema('prisma/baseline/schema.prisma'))recognized=previous.slice(0,1);
  else fail('SCHEMA_NOT_RECOGNIZED');
  if(applied.some((name, index)=>recognized[index]!==name))fail('SCHEMA_HISTORY_CONFLICT');
  const pending=approved.filter(name=>!recognized.includes(name));
  console.log(JSON.stringify({release,mode,recognizedSchema:recognized.at(-1),pending,credentialsPreserved:true}));
  if(mode==='--apply'){
    // A marker is added only after a read-only comparison proves the actual schema.
    for(const name of recognized.slice(applied.length))cli(['migrate','resolve','--applied',name]);
    cli(['migrate','deploy']);
    if(!equalsSchema('prisma/schema.prisma'))fail('SCHEMA_DRIFT_AFTER_MIGRATION');
    cli(['migrate','status']);
    console.log('SYSADV_LOCAL_MIGRATION_OK');
  }else console.log('SYSADV_LOCAL_MIGRATION_CHECK_OK');
}catch(error){
  // Do not echo database connection strings, engine errors or credentials.
  const code=error instanceof Error&&/^[A-Z_]+$/.test(error.message)?error.message:'DATABASE_INSPECTION_FAILED';
  console.error('SYSADV_LOCAL_MIGRATION_BLOCKED',code);
  process.exitCode=2;
}finally{
  if(db)await db.$disconnect();
}
