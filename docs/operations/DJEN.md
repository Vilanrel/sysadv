# DJEN — contrato validado e limites operacionais

Validado em 2026-12-18 contra a API pública real
(`https://comunicaapi.pje.jus.br/api/v1/comunicacao`), a partir de IP
brasileiro.

## Contrato confirmado

- Resposta: `{ status, message, count, items }` — sem total de páginas;
  `count` é o total de itens (observado teto de 10000 em consulta ampla:
  filtre por OAB/processo e janelas curtas).
- Mapeamento: `itemsPath: "items"`, `totalPath: "count"`.
- Item: `hash` (id externo), `numero_processo` (dígitos do NPU),
  `texto` (HTML), `siglaTribunal`, `tipoComunicacao`, `nomeOrgao`,
  `data_disponibilizacao` (`YYYY-MM-DD`), `link`, `destinatarios`,
  `destinatarioadvogados` (com `advogado.numero_oab`/`uf_oab`).
- `itensPorPagina` abaixo de 5 é ignorado pela API (mínimo efetivo 5).

## Bloqueio geográfico (decisivo)

O CloudFront do DJEN bloqueia IPs fora do Brasil (403 "configured to
block access from your country", confirmado em 2026-12-18). A API no
Render (Ohio) **não consegue coletar DJEN diretamente**. A coleta precisa
rodar de IP brasileiro: agente local no escritório (mesmo padrão do
agente PJe-Calc planejado) ou worker hospedado no Brasil, enviando as
publicações já coletadas para a API.

## Ativação

1. Coletor em IP brasileiro operacional.
2. Conexão DJEN homologada na organização com
   `config: { itemsPath: "items", totalPath: "count" }`.
3. `JUDICIAL_DJEN_CONTRACT_VALIDATED=true` no ambiente do coletor/API.
4. Nunca ciência automática: publicação coletada entra para triagem
   humana; prazo só nasce de decisão do profissional.
