# Aderência crítica local — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** entregar correções de NPU/DJEN, MFA funcional e reavaliação de prazos em pacote local.

**Architecture:** manter o monorepo e aplicar controles nos contratos, serviços, autenticação e rotas atuais. Separar as áreas editadas para implementação paralela e consolidar schema, testes e pacote sob coordenação única.

**Tech Stack:** TypeScript, Fastify 5, React 19, Prisma 6, PostgreSQL, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-21-aderencia-local-design.md`.

## Global Constraints

- Base exata `d2238e696f42a72f87547061afee76dcd0148f3a`.
- Trabalho na cópia local; sem push, merge ou implantação remota.
- Preservar dados/configuração; não executar seed ou reset implicitamente.
- Release pública `2026112101`; não confundir versão de release com SemVer npm.
- Não afirmar que todos os requisitos do documento estão concluídos.

## Review Focus

- Código CNJ inválido chegando diretamente ao adaptador externo deve ser rejeitado antes da rede.
- Date-only e ISO do DJEN devem manter o mesmo dia em `America/Sao_Paulo`.
- Tokens de desafio MFA nunca autorizam rotas comuns; repetição/concorrência não cria duas sessões.
- Mudança de calendário só afeta o território e o período pertinentes, inclusive a data interna de preparo.
- Uma instalação antiga precisa aplicar migrações aditivas sem perder credenciais nem dados.

### Task 1: NPU e datas DJEN

**Files:** `packages/contracts/src/process.ts`, `apps/api/src/modules/processes/*`, `apps/api/src/modules/judicial-integrations/*`, cliente DataJud e testes relacionados.

**Interfaces:** produzir `isValidCnjNpu(string): boolean` nos contratos e conversão de data civil explícita no adaptador; manter schemas Zod compatíveis com `.partial()`.

- [x] Reproduzir checksum incorreto e persistência nula de data civil com testes comportamentais.
- [x] Implementar validação central e aplicá-la antes dos efeitos externos e gravações.
- [x] Cobrir retorno DJEN, datas inválidas/bissextas, fuso e ingressos diretos dos adaptadores.
- [x] Validar testes direcionados e revisar fixtures antigas sem relaxar a regra.

### Task 2: MFA efetivo

**Files:** `apps/api/src/modules/auth/*`, `apps/api/src/security/authenticate.ts`, `packages/contracts/src/auth.ts`, `apps/web/src/features/auth/*`, componente de segurança integrado a `apps/web/src/features/office/SettingsPage.tsx`, `prisma/schema.prisma`, migração própria.

**Interfaces:** manter login sem MFA compatível; acrescentar resposta de desafio sem tokens de acesso. A API autentica somente tokens de acesso, vinculados a sessão válida. Endpoints de configuração usam reautenticação por senha e verificação do código.

- [x] Definir e testar estados de cadastro, desafio, recuperação e revogação com resultados observáveis.
- [x] Implementar TOTP, criptografia existente, desafios persistidos e antirreplay atômico.
- [x] Implementar política obrigatória, recuperação de uso único e revogação das sessões antigas.
- [x] Integrar telas de login e configuração e testes de UI.
- [x] Aplicar migração aditiva ao schema; gerar cliente e validar autenticação real em banco descartável quando disponível.

### Task 3: Impacto de calendários em prazos aprovados

**Files:** `apps/api/src/modules/deadlines/*`, notificações de prazos se necessário, `apps/web/src/features/deadlines/DeadlinesPage.tsx`, teste de integração isolado.

**Interfaces:** usar estado persistido `NEEDS_REVIEW` e auditoria com snapshot anterior; reaproveitar estados existentes para nova aprovação. Sem alteração do schema nesta tarefa.

- [x] Testar alteração posterior à aprovação, fronteiras temporais e escopos de território.
- [x] Marcar impacto dentro da mesma transação da alteração e manter a história anterior.
- [x] Implementar recálculo explícito e nova revisão independente, sem envio dos alertas antigos.
- [x] Integrar fila e ações na interface e verificar isolamento por organização.

### Task 4: Integração e entrega local

**Files:** versão, documentação de implantação, instalador incremental e script de verificação local.

- [x] Instalar dependências existentes e executar builds/testes do conjunto.
- [x] Revisar os três conjuntos de mudanças e corrigir problemas encontrados.
- [x] Validar schema/migrações em banco descartável, se disponível.
- [x] Preparar pacote de atualização com conferência da base, cópia de segurança dos arquivos alterados e preservação do `.env`.
- [x] Registrar evidências e limitações, empacotar a release e disponibilizar os arquivos.
