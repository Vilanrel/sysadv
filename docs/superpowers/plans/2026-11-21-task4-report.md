# Entrega e atualização local da release 2026112101

O instalador incremental verifica os hashes da base `d2238e696f42a72f87547061afee76dcd0148f3a` e do pacote, guarda os originais e aplica cada arquivo por substituição atômica no diretório de destino. O publicador vincula o backup ao banco selecionado pela API e exige que Web, API e worker estejam em execução antes de anunciar sucesso.

## Correções verificadas

| Caminho | Defeito observado | Verificação após a correção |
| --- | --- | --- |
| Atalhos públicos | Com o PS1 ausente, a leitura dos dois BAT mostrou rotinas alternativas de publicação. Uma delas executava sincronização do schema e seed. | Os dois arquivos encerram com código 1 se faltar o PS1. O teste confere a cláusula de saída e a ausência de comandos Docker nos atalhos. |
| Destino da migração | O teste de publicação anterior terminou com sucesso diante da divergência entre o nome do banco selecionado e o nome do banco do dump. | Os modos de conferência e aplicação recebem o nome de banco lido dentro do contêiner PostgreSQL em execução. A guarda compara host do Compose, porta 5432, nome e schema público, e confirma banco, schema e porta da conexão SQL aberta. Nome, porta, schema, host e substituição do host por parâmetro divergentes falharam antes de produzir um dump. |
| Dump | A publicação anterior confirmava apenas um arquivo local não vazio e deixava uma cópia no contêiner. | O publicador verifica o catálogo do arquivo com `pg_restore -l`, compara o SHA-256 do dump com a cópia local e só então publica o arquivo `.dump`. A limpeza remove o temporário do contêiner e eventuais transferências locais incompletas. Os testes simulam falha no dump, falha no transporte e alteração dos bytes. |
| Atualização dos arquivos | Durante uma cópia interrompida, a fixture leu conteúdo truncado no próprio destino. | Cada arquivo temporário fica ao lado do destino e passa por SHA-256 antes de `File.Replace` ou `File.Move`. Uma falha restaura os arquivos já aplicados em ordem inversa. Em diretórios reais, o teste interrompeu uma escrita e simulou outra que retornou sucesso com bytes incorretos. Os dois casos preservaram o arquivo em edição, restauraram um arquivo anterior e removeram um arquivo novo. |
| Histórico das migrações | Um histórico com lacuna chegou à operação do Prisma e falhou durante a tentativa de registrar a migração. | O PostgreSQL descartável confirmou a rejeição antecipada de lacuna, inversão e duplicata de sucesso. Um prefixo ordenado incompleto pôde ser retomado após comprovar a estrutura do banco. |
| Saúde da publicação | O aceite anterior verificava apenas a API. O modelo Nginx usava o endereço de produção inclusive na instalação local. | O publicador exige os três serviços em execução, a versão da API e sua saúde. Obtém a porta HTTP da Web pelo Compose, confere a marca de versão no HTML e consulta a versão da API através do proxy Web. A renderização do Nginx usou `sysadv-api:3001` no Compose e conservou o padrão da imagem no cenário Railway. |

## Execuções

Os comandos abaixo partiram da raiz da cópia de trabalho. Os testes em PowerShell usaram a versão 7.6.6 em Linux.

```sh
pwsh -NoProfile -File scripts/tests/local-package.test.ps1
pwsh -NoProfile -File scripts/tests/local-deploy.test.ps1
node --test scripts/tests/local-migration-policy.test.mjs
node --test scripts/tests/local-web-proxy.test.mjs
```

O teste do pacote passou com diretórios e arquivos reais, incluindo terminação CRLF da base e reaplicação idempotente. A simulação do publicador passou nos 15 cenários e nas duas verificações de atalhos. Os testes Node de política da migração e de configuração do proxy passaram em 3 de 3 casos cada. A simulação usa Docker e endpoints HTTP substitutos. Nos casos de destino divergente, ela invoca a implementação Node real da guarda. O teste do proxy executa o script gerador de Nginx e substitui a chamada ao binário `nginx`.

Para a integração SQL, o executor iniciou PostgreSQL 18.7 em um cluster de QA separado. O comando abaixo é relativo à pasta de trabalho do executor, que contém os dois auxiliares de QA.

```sh
SYSADV_TEST_LOCAL_MIGRATION_DB=1 python3 tmp/with-postgres.py python3 tmp/qa-command.py node scripts/tests/local-migration.integration.mjs
```

Saída da execução com a migração MFA definitiva:

```text
PASS histórico: lacuna, inversão e duplicata rejeitadas; prefixo comprovado retomado.
PASS main: preflight somente leitura, credenciais preservadas, 13 migracoes, sessoes legadas bloqueadas, idempotencia e rejeicao de divergencia
PASS legacy: preflight somente leitura, credenciais preservadas, 13 migracoes, sessoes legadas bloqueadas, idempotencia e rejeicao de divergencia
```

Cada cenário SQL criou seu próprio banco temporário, partiu do schema anterior, gravou uma organização, um usuário e uma sessão e conferiu os dados depois das migrações e da reaplicação. O cenário da base confirmada também rejeitou checksum divergente. O cenário anterior à Fenalaw rejeitou uma coluna desconhecida. Os bancos temporários foram removidos ao fim de cada execução de teste.

## Recuperação e limites de validação

A retomada automática depende de um schema reconhecido pela guarda. A base confirmada `d2238e6` tem apenas a migração MFA pendente. Para instalações anteriores à Fenalaw, uma interrupção entre migrações históricas pode deixar o banco entre os snapshots conhecidos. Nesse caso, a guarda interrompe a retomada. Preserve o dump anterior e os arquivos originais, mantenha o banco fora de uso durante a recuperação assistida e valide a restauração do dump em um banco separado antes de substituir quaisquer dados.

Em caso de encerramento abrupto do processo de cópia de arquivos, os destinos já renomeados podem conter a release nova e os demais, a base. A reaplicação reconhece ambos pelos hashes. Os backups de arquivos ficam em `backups/arquivos_2026112101_*`; a cópia PostgreSQL validada fica em `backups/SysADV_pre_2026112101_*.dump`. A interrupção de uma cópia foi injetada como exceção. Os testes não simularam queda de energia ou encerramento abrupto do sistema operacional.

Na execução integrada final da coordenação, passaram 159 testes da API, 11 da Web, 22 do motor e 4 verificações HTTP. O aceite funcional adicional via HTTP e PostgreSQL passou nos 20 cenários. As revisões finais também verificaram as correções dos ingressos de feriados pela Agenda e dos consumidores de datas civis DJEN.

A execução não incluiu Windows PowerShell 5.1, cmd.exe, Docker Desktop, restauração de um dump real pelo publicador ou acesso à instalação do usuário. Essas condições dependem de validação no ambiente Windows. Os resultados da verificação integrada e os hashes dos pacotes finais são registrados pela coordenação da entrega.
