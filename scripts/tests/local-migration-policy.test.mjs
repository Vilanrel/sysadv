import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {test} from 'node:test';

const run=(extra={})=>spawnSync(process.execPath,['scripts/qa/local-migrate.mjs','--check'],{
  encoding:'utf8',env:{...process.env,DATABASE_URL:'postgresql://qa:qa@localhost:55432/sysadv_qa',...extra},
});
test('migração local exige seleção explícita da release antes de acessar banco',()=>{
  const result=run({SYSADV_LOCAL_MIGRATION_RELEASE:''});
  assert.equal(result.status,2);
  assert.match(result.stderr,/LOCAL_RELEASE_NOT_SELECTED/);
});
test('migração local recusa servidor remoto mesmo com release selecionada',()=>{
  const result=run({SYSADV_LOCAL_MIGRATION_RELEASE:'2026112101',DATABASE_URL:'postgresql://qa:qa@example.com/sysadv'});
  assert.equal(result.status,2);
  assert.match(result.stderr,/DATABASE_NOT_LOCAL/);
  assert.doesNotMatch(result.stderr,/postgresql:\/\//);
});
test('migração local rejeita URL inválida sem expor seu conteúdo',()=>{
  const result=run({SYSADV_LOCAL_MIGRATION_RELEASE:'2026112101',DATABASE_URL:'secret-invalid-url'});
  assert.equal(result.status,2);
  assert.match(result.stderr,/DATABASE_NOT_LOCAL/);
  assert.doesNotMatch(result.stderr,/secret-invalid-url/);
});
