import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const template = readFileSync(new URL('../../apps/web/nginx.conf', import.meta.url), 'utf8');
const entrypoint = readFileSync(new URL('../../apps/web/15-runtime-dns.sh', import.meta.url), 'utf8');

function render(overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'sysadv-proxy-'));
  try {
    mkdirSync(join(dir, 'bin'));
    writeFileSync(join(dir, 'default.conf.template'), template);
    // A copia executa o entrypoint real; somente os caminhos absolutos sao isolados.
    writeFileSync(join(dir, 'render.sh'), entrypoint.replaceAll('/etc/nginx/conf.d', dir));
    writeFileSync(join(dir, 'bin/nginx'), '#!/bin/sh\nexit 0\n', { mode: 0o700 });
    const result = spawnSync('sh', [join(dir, 'render.sh')], {
      encoding: 'utf8', env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, ...overrides },
    });
    return { ...result, configuration: result.status === 0 ? readFileSync(join(dir, 'default.conf'), 'utf8') : '' };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('Compose local encaminha /api ao servico API local', () => {
  const result = render({ SYSADV_API_HOST: 'sysadv-api', SYSADV_API_PORT: '3001' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.configuration, /set \$sysadv_api_host sysadv-api;/);
  assert.match(result.configuration, /proxy_pass http:\/\/\$sysadv_api_host:3001;/);
  const compose = readFileSync(new URL('../../docker-compose.yml', import.meta.url), 'utf8');
  assert.match(compose, /SYSADV_API_HOST: sysadv-api/);
  assert.match(compose, /SYSADV_API_PORT: ['"]?3001/);
});

test('imagem conserva o destino Railway quando nao recebe override local', () => {
  const result = render({ SYSADV_API_HOST: '', SYSADV_API_PORT: '' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.configuration, /set \$sysadv_api_host sysadvapi\.railway\.internal;/);
  assert.match(result.configuration, /proxy_pass http:\/\/\$sysadv_api_host:8080;/);
});

test('configuracao invalida nao pode injetar diretivas nginx', () => {
  for (const overrides of [
    { SYSADV_API_HOST: 'host; include /tmp/injected;' },
    { SYSADV_API_PORT: '3001;invalid' },
    { SYSADV_API_PORT: '70000' },
    { SYSADV_API_PORT: '0' },
  ]) assert.notEqual(render(overrides).status, 0);
});
