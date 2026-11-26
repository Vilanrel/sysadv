# Prazos aprovados após mudanças de calendário

Feriados cadastrados ou desativados e suspensões cadastradas ou revogadas agora exigem novo cálculo dos prazos aprovados atingidos. A transação cruza organização, UF, tribunal e cidade conforme o alcance da mudança. O período considera o menor dia entre o marco inicial e o prazo interno, até o vencimento fatal inclusive. Esse critério conservador solicita conferência mesmo quando o novo cálculo chega às mesmas datas.

O evento de auditoria guarda o registro completo anterior, inclusive parâmetros, regra, datas, hash, revisor, notas e alertas. Registra também o tipo, identificador, motivo e alcance da alteração de calendário. A revalidação da cobertura anual mantém a pendência. A fila **Prazos do escritório → Impactados pelo calendário** permite recalcular. O recálculo usa a regra arquivada, registra seu autor e retorna à fila de revisão. A aprovação exige pessoa diferente do autor original e do último recálculo.

Os alertas antigos saem da agenda ativa. As notificações já emitidas recebem a indicação de suspensão, os e-mails pendentes são cancelados e a nova aprovação cria alertas com identificadores próprios. Um e-mail já aceito pelo provedor permanece no histórico. A serialização no PostgreSQL usa uma trava transacional por organização, inclusive na verificação que precede o envio de e-mail de prazo. O envio possui tempo limite de 15 segundos. Uma alteração concorrente que vencer a disputa invalida a revisão ou bloqueia o recálculo por cobertura vencida. Se a revisão ou o recálculo terminar primeiro, a alteração posterior marca o caso para reavaliação.

## Evidência local

- Antes da mudança, o teste de invalidação falhou porque o registro do calendário efetuava zero consultas aos prazos. Após a mudança, os quatro testes unitários de impacto e cobertura passaram.
- O teste React com jsdom selecionou a fila, executou o recálculo e verificou a ausência de aprovação automática.
- Os builds TypeScript da API e TypeScript/Vite da interface passaram.
- Os 27 testes existentes do motor, contratos de prazos e rótulos de agenda passaram.
- O teste de integração Fastify/Prisma passou no PostgreSQL 18.7 descartável (1/1, 279 ms). Ele cobre municípios e organizações distintos, a data de preparo anterior ao marco, datas fora do intervalo, auditoria, cancelamento de e-mail, revisão independente, novos alertas e alterações concorrentes. Ele exige NODE_ENV=test, SYSADV_ALLOW_QA_DATA_WRITES=true e o banco sysadv_qa. O teste fornece a identidade ao middleware de autorização e dispensa o envio de e-mail a um provedor real.

Não houve correção retroativa dos calendários anteriores, migração de schema, medição de carga com carteiras grandes ou validação no ambiente Windows nesta tarefa.

## Correções da revisão independente, rodada 1

O cadastro de feriado agora consulta a identidade ativa após adquirir a mesma trava que protege a inserção. Duas requisições simultâneas com o mesmo nome, dia e território retornaram 201 e 409 e deixaram um único registro ativo. Antes da correção, ambas retornaram 201 e duas linhas ficaram ativas.

Todos os caminhos que disputam a trava do calendário agora usam o mesmo orçamento. A espera por conexão admite 30 segundos, a trava SQL admite 25 segundos e a transação admite 60 segundos. Assim, a transação que recebe a trava dispõe de tempo para a sua própria operação após um envio em curso de até 15 segundos. Em caso de saturação, a API informa indisponibilidade temporária (503); o worker de e-mail aplica a política de nova tentativa. Uma alteração que confirma a invalidação cancela os e-mails ainda pendentes.

Comando no ambiente local descartável:

```sh
python3 tmp/with-postgres.py python3 tmp/qa-command.py npm run test -w @sysadv/api -- src/modules/deadlines/calendar-impact.integration.test.ts
```

Na execução isolada, o PostgreSQL 18.7 retornou `1 passed` em 6.590 ms. O teste iniciou uma entrega simulada de 6.200 ms, requisitou a revogação da suspensão durante a chamada e confirmou o retorno 200, o prazo em reavaliação e uma única chamada ao provedor. O teste também verificou o cadastro concorrente do feriado. A primeira execução de diagnóstico confirmou as duas inserções, mas o teste de provedor daquela execução expirou e não foi usado como evidência de sucesso.

## Correções da revisão independente, rodada 2

A Agenda também altera o calendário consumido pelos prazos. A inclusão por POST em /agenda/holidays e a desativação por DELETE em /agenda/holidays/:id agora usam a trava da organização e registram o impacto antes do commit, junto com a alteração e a auditoria própria da Agenda. As duas telas compartilham a consulta de duplicata. A consulta e o registro do impacto normalizam os municípios históricos com a mesma regra de maiúsculas usada pelo motor. O cadastro permanece restrito a calendar.manage e aceita os mesmos campos. A mensagem de sucesso da Agenda identifica a fila em que o gestor encontra os prazos afetados.

A extensão do teste integrado falhou antes da correção: o cadastro na Agenda manteve o prazo aprovado e os quatro alertas ativos. Na execução corrigida, o cadastro e a desativação invalidaram a cobertura anual e o prazo, retiraram os alertas e produziram dois eventos de mudança para o feriado. O teste também confirmou o isolamento da organização nas duas rotas, a rejeição de duplicata entre as APIs e a desativação de registro legado cuja cidade estava em caixa mista.

Comandos e resultados:

```sh
python3 tmp/with-postgres.py python3 tmp/qa-command.py npm run test -w @sysadv/api -- src/modules/deadlines/calendar-impact.integration.test.ts
# PostgreSQL 18.7: 1 passed, 6814 ms
npm run build -w @sysadv/api
# TypeScript: saída 0
npm run test -w @sysadv/api -- src/modules/deadlines
# 4 passaram; a integração exige o ambiente descartável do primeiro comando.
node --test scripts/tests/deadlines-schema-contract-qa6.test.mjs scripts/tests/agenda-deadline-labels.test.mjs
# 5 passaram
```
