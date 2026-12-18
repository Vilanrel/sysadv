# RLS — isolamento entre organizações (I2)

## Estado atual (fundação)

- Migração `202612180003_rls_org_isolation`: RLS habilitado nas 50
  tabelas com `organizationId`, política `org_isolation` guiada por
  `current_setting('app.organization_id', true)`.
- Sem `FORCE` e com fallback permissivo quando o contexto não está
  definido: a role atual (owner no Neon) e os caminhos sem contexto
  continuam funcionando; caminhos que usam
  `withOrganizationContext(orgId, fn)` já têm isolamento no banco.
- A primeira camada continua sendo o filtro por `organizationId` na
  aplicação (auditado nos serviços).

## Endurecimento completo (quando houver segunda organização real)

1. Criar role própria da aplicação no Neon (`sysadv_app`, sem
   BYPASSRLS, com grants apenas de DML) e apontar o `DATABASE_URL`
   da API para ela. Migrações seguem com a role owner.
2. Definir o contexto em todos os caminhos autenticados (extensão do
   Prisma ou transação por requisição) e nos jobs por organização.
3. Migração de endurecimento: `FORCE ROW LEVEL SECURITY` nas 50
   tabelas e remoção do fallback permissivo das políticas.
4. Testes de integração com duas organizações provando que leitura e
   escrita cruzadas retornam vazio/erro mesmo sem filtro na aplicação.

Enquanto só existe a organização do escritório em homologação, a
fundação acima já deixa o banco pronto sem risco operacional.
