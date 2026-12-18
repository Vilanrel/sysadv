# Base de dados SysADV — reconciliacao e migracoes Prisma

**Estado:** migracoes versionadas, **NAO executadas**. Nunca aplicar diretamente em PR ou main sem QA.

## Diagnostico
A `main` anterior mantinha `prisma/schema.prisma`, mas nao continha historico `prisma/migrations`.
A release 2026110701 tinha esquema persistido e possivel divergencia de DDL; por isso, iniciar
`prisma migrate deploy` cegamente pode produzir drift ou indisponibilidade.

## Migracoes incrementais preparadas
- `202611190001_fenalaw_crm_diligences`: CrmOpportunity, Diligence e seus enums.
- `202611190002_workflow_rules`: WorkflowRule, WorkflowRun e seus enums.
- `202611190003_notification_inbox`: NotificationInbox.
- `202611190004_asset_research`: AssetResearchRequest e enum de status.

**Essas migracoes pressupõem todas as tabelas do SysADV v0.10.1 preexistentes.** Um banco vazio
nao pode ser criado apenas com essas tres migracoes. Para um banco novo, gerar uma baseline
integral do schema anterior e registrar essa baseline antes de aplicar os incrementos.

## Procedimento de QA e restauracao
1. Criar backup verificavel com `pg_dump --format=custom --no-owner` e registrar checksum SHA-256.
2. Restaurar em PostgreSQL QA isolado. Validar contagem de registros, constraints, enums e FKs.
3. Comparar esquema real com a baseline anterior usando `prisma migrate diff`.
4. Criar baseline a partir do schema antigo. Para base existente, marcar baseline como aplicada
   com `prisma migrate resolve --applied <identificador_da_baseline>`; para base nova, aplicar
   realmente o DDL da baseline. Nao usar `db push` neste fluxo.
5. Executar `prisma migrate deploy` **somente em QA** para os quatro incrementos.
6. Executar `prisma validate`, `prisma generate`, build, testes integrados multi-organizacao,
   concorrencia, rollback de transacoes e verificacao das FKs.
7. Comparar registros e auditar alteracoes. Simular restauracao completa.
8. Somente depois programar janela de manutencao para PRD, com backup e rollback.

## Requisitos adicionais
- Nao executar `prisma db push` na mesma base que recebe migracoes.
- Nao rodar `prisma migrate dev` em producao.
- Nao promover schema novo sem que a API correspondente esteja pronta e vice-versa.
- `WorkflowRule.enabled=false` por padrao e `LEGAL_AI_ENABLED=false` por padrao.
- Novas regras do motor de tarefas nao enviam mensagens nem acionam sistemas judiciais.
- Mesmo com acesso de administracao, validacoes de tenant nunca aceitam organizationId do corpo.

## QA automatizada preparada na branch

O arquivo `.github/workflows/sysadv-manual-validation.yml` inclui PostgreSQL 16 descartavel, compilacao, testes, comparacao de schema e smoke multiescritorio. A baseline da `main` foi congelada em `prisma/baseline/schema.prisma` e o marcador `202611180000_baseline_v0101` foi adicionado ao diretorio de migracoes.

**Atenção**: este fluxo ainda nao foi executado. Como o workflow está apenas na branch do PR e usa `workflow_dispatch`, pode nao aparecer no menu Actions ate estar disponivel na branch padrao. Nao interprete arquivo YAML como evidência de uma execucao bem-sucedida.

O smoke `scripts/qa/fenalaw-db-smoke.ts` recusa gravacoes se o banco nao se chamar `sysadv_qa`, se `NODE_ENV` nao for `test` ou se `SYSADV_ALLOW_QA_DATA_WRITES` nao for `true`. Ele cria dados sintéticos isolados, valida o disparo idempotente de workflows, a geracao de notificacoes, a separacao de organizacoes e apaga os registros de QA ao finalizar.

Ainda falta a comparacao com o DDL do **banco real de producao**, caso ele tenha divergido da versao Prisma versionada em main. A baseline congelada apenas reflete o codigo, nao constitui prova do estado do Railway.

## Bootstrap automatizado de banco vazio (2026-12-18)

Não altere o SQL da migração baseline já aplicada: o Prisma valida o
checksum e o deploy de produção quebraria. Para subir uma instância nova
em banco vazio, use o ritual automatizado:

```bash
SYSADV_BOOTSTRAP_FRESH=1 DATABASE_URL=postgresql://... npm run db:bootstrap
```

Ele gera e aplica o DDL da baseline v0.10.1, marca a baseline como
aplicada e roda as migrações incrementais. Em banco não vazio o DDL falha
em `CREATE TABLE` duplicado antes de marcar qualquer migração. Depois do
bootstrap, rode o seed do admin conforme o runbook de deploy. O caminho
baseline + incrementais é exercitado a cada CI no PostgreSQL descartável.
