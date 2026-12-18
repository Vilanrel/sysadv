# Deploy SysADV — Render + Neon

Runbook da publicação criada em 2026-12-18. Nenhum segredo neste documento:
valores vivem só nas variáveis de ambiente do Render.

## Topologia

| Peça | Serviço | Plano/região | URL |
| --- | --- | --- | --- |
| Web (static site) | `sysadv` | free | https://sysadv.onrender.com |
| API (web service Node) | `sysadv-api` | free, Ohio | https://sysadv-api.onrender.com |
| Banco | Neon projeto `sysadv` | PostgreSQL 17, `aws-us-east-2` | — |

- O static site faz rewrite de `/api/*` para a API (mesmo domínio, cookie de
  sessão `SameSite=Strict` funciona) e fallback SPA `/* -> /index.html`.
- Auto-deploy **desligado** nos dois serviços: deploy é manual e autorizado.
- Worker judicial **não** está publicado (background worker é pago no
  Render); jobs judiciais ficam `queued`. Integrações judiciais, IA jurídica
  e e-mail de notificação ficam desligados por flag até decisão contrária.
- Documentos, templates, cache e PJe-Calc usam disco efêmero (`/tmp`) no
  plano free: somem a cada deploy/restart. Não usar com dados reais até
  migrar para object storage.

## Comandos

API (build):

```text
npm install --include=dev --no-audit --no-fund && npx prisma generate && npm run build -w @sysadv/contracts && npm run build -w @sysadv/api
```

API (start):

```text
npx prisma migrate deploy && if [ -n "$SEED_ADMIN_PASSWORD" ]; then npx tsx prisma/seed.ts; fi && node apps/api/dist/server.js
```

Web (build), publish path `apps/web/dist`:

```text
npm install --include=dev --no-audit --no-fund && npm run build -w @sysadv/contracts && npm run build -w @sysadv/web
```

Health check: `/api/health` (liveness). Readiness com banco:
`/api/health/ready` (503 se o Neon não responder em 2 s).

## Variáveis da API (nomes, sem valores)

`NODE_ENV=production`, `NODE_VERSION=22`, `DATABASE_URL` (endpoint direto do
Neon, necessário para `migrate deploy`), `ACCESS_TOKEN_SECRET`,
`REFRESH_TOKEN_SECRET`, `SOURCE_ENCRYPTION_KEY` (dedicada; trocar quebra
MFA/segredos de fonte cifrados), `WEB_ORIGIN=https://sysadv.onrender.com`,
`DOCUMENT_STORAGE_PATH`, `DASHBOARD_CACHE_DIR`, `PJECALC_STORAGE_DIR`
(efêmeros), `SEED_ADMIN_PASSWORD`, flags
`JUDICIAL_DATAJUD_NONCOMMERCIAL_ENABLED=false`,
`JUDICIAL_DJEN_CONTRACT_VALIDATED=false`, `LEGAL_AI_ENABLED=false`,
`NOTIFICATION_EMAIL_ENABLED=false`,
`DEADLINE_ALERT_AUTOMATION_ENABLED` (alertas de prazo in-process; no free só
roda com a instância acordada, ciclo de 5 min + na subida).

> `SEED_ADMIN_PASSWORD`: o seed roda a cada subida (idempotente, não reseta
> a senha do admin). Não remover a variável sem ajustar o start command
> antes, senão a API não sobe.

## Banco novo (bootstrap)

A migração baseline `202611180000_baseline_v0101` é só um marcador: banco
vazio **não** sobe com `prisma migrate deploy` direto. Procedimento provado
em 2026-12-18 (detalhe em `docs/db/BASELINE_E_MIGRACOES_FENALAW_20261119.md`):

1. Gerar o DDL da baseline:
   `prisma migrate diff --from-empty --to-schema-datamodel prisma/baseline/schema.prisma --script`
2. Aplicar o DDL no banco novo (`psql` ou `prisma db execute --file`).
3. Se alguma migração incremental já falhou nesse banco:
   `prisma migrate resolve --rolled-back <migração>`.
4. `prisma migrate deploy` e seed com `SEED_ADMIN_PASSWORD` forte.

## Operação

- Deploy: merge autorizado na `main` → disparar deploy manual dos serviços
  afetados no Render → conferir `/api/health/ready`, `/api/system/version`
  e login.
- Free dorme após 15 min sem acesso; primeira requisição leva ~1 min
  (instância + Neon acordando + migrate/seed da subida).
- Backup/restauração do Neon: **pendente definir** (rotina, retenção e
  restore testado) antes de dados reais.
- Segredos nunca no repositório: `.gitignore` bloqueia `.env.*`, `backups/`
  e `*.dump`; gitleaks roda no CI.
