# SysADV - Gestao de escritorio de advocacia

**Release vigente: 2026112101** (mascara `AAAAMMDDNN`, `NN` comeca em `01` em cada dia).

Base consolidada: SysADV v0.10.1-qa6, reportada como operacional no Windows do usuario.
Esta entrega parte do commit `d2238e696f42a72f87547061afee76dcd0148f3a` e acrescenta validacao CNJ, preservacao das datas civis do DJEN, MFA e reavaliacao de prazos afetados por mudancas no calendario judicial. As demais implementacoes da base sao preservadas. O escopo e os limites estao em `docs/releases/2026112101.md`.

## Ambientes Docker

- Projeto **principal**: `sysadv`, declaracao explicita em `docker-compose.yml`. Inclui PostgreSQL, API, worker judicial e Web. Sao quatro servicos de um mesmo sistema, nao um unico container.
- Projeto **QA descartavel** a remover: `sysadvqa1107135812`.
- Nunca use `docker system prune --volumes` ou `docker compose down -v` no projeto principal.

## Remocao segura do QA legado

Abra PowerShell em `D:\Sistemas\SysADV` e execute:

```powershell
.\REMOVER_AMBIENTE_QA.ps1          # pre-visualizacao sem alteracoes
.\REMOVER_AMBIENTE_QA.bat          # remove so containers e redes de sysadvqa1107135812
.\VERIFICAR_VERSAO.bat
```

A limpeza usa **labels exatas** de projeto Docker Compose, nao altera `sysadv`, `.env`, PostgreSQL ou volumes. Os volumes QA tambem sao preservados por padrao; a exclusao desses dados de teste requer a opcao explicita `-ExcluirVolumesQA`.

## Higienizar arquivos antigos da pasta atual

Use `.\HIGIENIZAR_ARQUIVOS_LOCAIS.ps1` para listar, e `.\HIGIENIZAR_ARQUIVOS_LOCAIS.bat` para **mover** arquivos de instalacao legados para `docs/historico/instalacao-...`, sem exclusao e sem mexer no codigo ativo, no .env ou nos volumes.

## Atualizar o localhost existente

Para a instalacao confirmada em `D:\Sistemas\SysADV`, extraia o ZIP incremental em uma pasta separada. No PowerShell, entre nessa pasta e execute:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\APLICAR_ATUALIZACAO.ps1 -Destino "D:\Sistemas\SysADV" -Publicar
```

O instalador confere todos os arquivos antes de copiar, aceita as quebras de linha CRLF do Windows, bloqueia alteracoes locais divergentes e salva os originais em `backups/arquivos_2026112101_*`. O pacote nao altera `.env`, historico local de releases ou dados do usuario. Se o codigo ja estiver atualizado, a copia e ignorada e a publicacao pode ser repetida.

Na pasta do projeto, `ATUALIZAR_LOCAL.ps1` (tambem chamado por `PUBLICAR_VERSAO.bat` e `ATUALIZAR_SISTEMA.bat`) compila API, worker e Web, verifica o schema existente, faz `pg_dump`, aplica as migracoes aditivas reconhecidas e recria esses tres servicos. O PostgreSQL, os volumes e as credenciais existentes sao reutilizados. Docker precisa estar em execucao com o banco do projeto `sysadv`.

```powershell
cd D:\Sistemas\SysADV
powershell -NoProfile -ExecutionPolicy Bypass -File .\ATUALIZAR_LOCAL.ps1
Invoke-RestMethod http://localhost:3001/api/system/version
```

A versao esperada e `2026112101`. O atualizador interrompe o processo antes da migracao se o schema, o historico ou o backup nao forem reconhecidos; ele nao usa seed nem `prisma db push`. A migracao desta release adiciona os campos de MFA. Sessoes anteriores precisam de novo login. Para ativar o segundo fator, abra **Configuracoes > Seguranca da minha conta**, confirme a senha e o codigo do autenticador e guarde os codigos de recuperacao exibidos uma unica vez.

O ZIP completo serve como copia do codigo desta release. Para atualizar a instalacao existente, prefira o incremental com conferencia da base.

## Geracao de novas versoes

```powershell
.\GERAR_NOVA_VERSAO.ps1 -Simular  # consultar proximo numero
.\GERAR_NOVA_VERSAO.bat          # grava proxima versao
```

O gerador sincroniza frontend, API, indice HTML, testes e `config/release.json`/`config/release-history.json`. O arquivo local `config/release-history.local.json` registra sequencias geradas e deve ser preservado quando voce extrair um ZIP novo. O atualizador local e o manifesto desta entrega foram revisados para `2026112101`; uma futura release com novas migracoes exige atualizar e revisar esses controles.

A propriedade `version` interna do `package.json` permanece no padrao SemVer do npm; `sysadvRelease` e a identificacao publica e oficial do produto.

## Homologacao e cuidados

- Testes de prazo e checagens estruturais podem ser executados com Node.js 22 e sem PostgreSQL.
- `HOMOLOGAR_COMPLETO.bat` pode iniciar **novo** projeto QA temporario e o remove automaticamente no final, exceto se configurado para preservar. Use somente quando se deseja executar a homologacao isolada.
- Integracoes judiciais dependem de contratos, autorizacoes e testes com as fontes oficiais. O calculo de prazos requer aprovacao juridica, evidencias de publicacao e calendario local validado.
- Esta release nao promove automaticamente homologacao de producao.

Consulte `docs/prazos/REGRAS_E_LIMITES.md`, `docs/funcional/` e `docs/historico/` para limites e rastreabilidade.
