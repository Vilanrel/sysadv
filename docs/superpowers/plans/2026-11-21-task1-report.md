# Task 1 — NPU e datas civis do DJEN

Base local `d2238e696f42a72f87547061afee76dcd0148f3a`.

## Alterações

| Arquivos | Efeito |
| --- | --- |
| `packages/contracts/src/process.ts` | Exporta `isValidCnjNpu` e aplica o mesmo schema ao NPU do processo. Aceita a máscara canônica ou exatamente 20 dígitos, com checksum módulo 97. Um PATCH pode omitir o campo. |
| `apps/api/src/modules/processes/{npu,processes.service,processes.routes,judicial-segment,datajud,process-integration.service}.ts` | Cadastro e edição direta validam antes da consulta ou gravação. A persistência usa a máscara canônica para manter a unicidade e o vínculo. O fluxo do DataJud valida antes de resolver a fonte ou enviar a consulta. |
| `apps/api/src/modules/judicial-integrations/{adapters,jobs,judicial.routes}.ts` | Filtros DJEN aceitam os dois formatos válidos e enviam 20 dígitos ao provedor. Os adaptadores rejeitam ingressos inválidos antes de `fetch`. O retorno DJEN com NPU inválido segue para o histórico de captura sem vínculo, e o DataJud autorizado só considera respostas que confirmam o identificador solicitado. |
| `apps/api/src/modules/judicial-integrations/{adapters,jobs}.ts` | A normalização confere o dia civil, incluindo anos bissextos. Tanto a criação quanto a revisão gravam datas válidas a meio-dia UTC para preservar o dia em São Paulo. O valor representa a data civil fornecida pelo DJEN. |
| `apps/web/src/features/processes/ProcessForm.tsx` e `apps/web/src/features/integrations/JudicialIntegrationsPage.tsx` | O formulário de processo valida o checksum antes da consulta ao perder o foco. A tela de integrações preserva o NPU digitado até a validação do servidor. |
| `apps/api/src/modules/processes/{processes.service,datajud}.test.ts`, `apps/api/src/modules/judicial-integrations/{judicial,jobs}.test.ts`, `apps/web/src/features/processes/ProcessForm.test.tsx` e `scripts/test-judicial-segment.mjs` | Cobertura de validação, datas, persistência e ausência de chamadas indevidas. Os cenários positivos do TRT2 e TRF3 usam DVs conferidos, respectivamente 71 e 21. |

## Regressões verificadas

- **RED API**. Antes da correção, 20 casos falharam. O cliente DataJud legado e o acesso direto ao DJEN enviaram requisições com NPUs inválidos. A normalização descartava letras antes da validação e aceitava dias impossíveis. A transação DJEN encaminhava `null` para a data civil válida.
- **RED web**. O checksum incorreto disparava um `fetch` ao sair do campo de NPU.
- **GREEN API**. `npm run test -w @sysadv/api -- src/modules/processes src/modules/judicial-integrations` passou nos 58 casos com `TZ=America/Sao_Paulo` e também com `TZ=UTC`. O teste verifica os valores exatos enviados às duas ramificações do `upsert` Prisma, incluindo a representação no fuso de São Paulo.
- **GREEN web**. `npm run test -w @sysadv/web -- src/features/processes/ProcessForm.test.tsx` passou nos três casos. A suíte web completa passou nos oito casos na janela da execução.
- `npm run build`, `npm run test:esm` e `node --experimental-strip-types scripts/test-judicial-segment.mjs` concluídos com sucesso.
- A execução global com variáveis sintéticas, durante a integração paralela, registrou 116 testes API aprovados, um teste de sistema com a versão esperada antiga (`2026110701`) e dois testes de integração ignorados pelo ambiente. A versão da release tem verificação na etapa de integração global.

O teste de persistência usa a implementação real de `commitDjenPage` com um substituto local na fronteira do Prisma. Consultas externas foram simuladas. A mudança se aplica a novas capturas ou revisões recebidas e dispensa migração ou backfill de registros históricos.

## Revisão independente — rodada 1

- `packages/contracts/src/integration.ts` aplica o contrato CNJ ao POST de importação de publicações. `apps/api/src/modules/publications/publications.service.ts` confirma o NPU em chamadas diretas e usa a máscara canônica no vínculo e na gravação. Importações com e sem máscara convergem no mesmo fingerprint para registros novos. Ao reencontrar um fingerprint compacto de uma importação anterior, a revisão preserva o ID da publicação. A consulta interna continua aceitando trechos.
- `apps/api/src/modules/processes/datajud.ts` confirma o NPU de cada hit do cliente legado antes de associar o resultado ao processo consultado. Resposta sem identidade comprovada produz `found: false`.
- `apps/api/src/modules/judicial-integrations/adapters.ts` rejeita offsets de timestamp com hora superior a 23 ou minuto superior a 59, preservando o dia civil de timestamps aceitos.

**RED**. Em `TZ=America/Sao_Paulo npm run test -w @sysadv/api -- src/modules/publications/publications.service.test.ts src/modules/processes/datajud.test.ts src/modules/judicial-integrations/judicial.test.ts`, falharam 13 casos antes das correções. Os testes detectaram importação inválida, desvinculação e duplicação entre formatos, atribuição indevida de hits e aceitação de offsets impossíveis.

**GREEN**. `npm run build -w @sysadv/contracts` e `npm run build -w @sysadv/api` passaram. O comando abaixo passou com `TZ=America/Sao_Paulo` e com `TZ=UTC`, 55 casos por execução.

```sh
npm run test -w @sysadv/api -- src/modules/publications/publications.service.test.ts src/modules/processes/datajud.test.ts src/modules/judicial-integrations/judicial.test.ts src/modules/judicial-integrations/jobs.test.ts
```

Os testes de importação usam a fronteira local simulada do Prisma. O DataJud e o DJEN usam respostas locais.

## Revisão de integração — rodada 2

- `apps/api/src/modules/publications/publications.service.ts` identifica a origem da captura por `JudicialRecordVersion` da organização. Listagem e detalhe incluem `publishedOn` e `availableOn` como datas civis apenas para capturas DJEN. A listagem valida `from` e `to` como datas civis e usa o começo do dia seguinte a `to` como limite exclusivo em UTC.
- `apps/api/src/modules/publications/publications.routes.ts` devolve HTTP 400 com `INVALID_PUBLICATION_DATE_FILTER` para datas inexistentes, formatos inválidos ou intervalos invertidos. A timeline devolve somente `civilDate` como dado adicional de precisão, com o tipo declarado em `publication-utils.ts`.
- `apps/web/src/features/publications/{PublicationsPage.tsx,publication-date.ts}` e `apps/web/src/features/processes/ProcessDetailsPage.tsx` exibem o dia civil do DJEN em `DD/MM/AAAA`. Movimentações e importações com horário real exibem a data e a hora.
- `apps/api/src/modules/publications/publications.read.test.ts` e `apps/web/src/features/publications/PublicationDates.test.tsx` cobrem os consumidores. O substituto Prisma de `publications.service.test.ts` agora responde à consulta de proveniência.

**RED**. Antes das correções, os sete casos de `publications.read.test.ts` e os dois casos de `PublicationDates.test.tsx` falharam em `America/Sao_Paulo`. A listagem omitia as publicações do próprio dia e as telas exibiam a hora artificial 09:00.

**GREEN**. `npm run test -w @sysadv/api -- src/modules/publications src/modules/judicial-integrations/jobs.test.ts` passou em `America/Sao_Paulo` e `UTC`, 15 testes por execução. `npm run test -w @sysadv/web -- src/features/publications/PublicationDates.test.tsx` passou em `America/Sao_Paulo` e `Pacific/Auckland`, dois testes por execução. Os builds da API e da web passaram. Os testes desta rodada usam dados locais e substitutos das fronteiras Prisma e HTTP.

## Compatibilidade de filtros — rodada 3

`apps/api/src/modules/publications/publications.service.ts` aceita datas civis e timestamps ISO com fuso explícito em ambos os limites. Para uma data civil em `to`, o dia seguinte em UTC é exclusivo. Para um timestamp em `to`, o instante informado é inclusivo. O limite inferior é inclusivo em ambos os formatos. O intervalo é validado após a conversão dos offsets. Datas inexistentes, timestamps sem fuso explícito, offsets impossíveis e intervalos incoerentes retornam o erro de filtro já previsto na API.

**RED**. `TZ=America/Sao_Paulo npm run test -w @sysadv/api -- src/modules/publications/publications.read.test.ts` reproduziu cinco falhas para limites ISO explícitos e combinações de datas civis com timestamps.

**GREEN**. `npm run test -w @sysadv/api -- src/modules/publications` passou nos 24 testes com `TZ=America/Sao_Paulo` e com `TZ=UTC`. Foram verificados igualdade de instantes com offsets diferentes, limite exclusivo do dia seguinte e rejeição de intervalos invertidos ou limites inválidos. `npm run build -w @sysadv/api` passou.
