# MFA e sessões do SysADV

A senha de uma conta sujeita a duas etapas inicia um desafio de cinco minutos. Quando a conta ainda precisa cadastrar o autenticador, o sistema exibe a chave manual e exige um código do aparelho. A sessão só nasce após a confirmação. O login por senha continua disponível para contas com MFA opcional e desativado.

Em **Configurações → Segurança da minha conta**, cada usuário pode ativar ou trocar o autenticador. A troca exige a senha e uma prova MFA. A prova pode ser um TOTP, um código de recuperação ou uma confirmação do segundo fator na mesma sessão nos cinco minutos anteriores. Depois de entrar por recuperação, o usuário encontra um link direto para essa tela. Isso também permite trocar o aparelho após usar o último código de reserva.

A configuração anterior continua válida até o usuário provar o novo código. Ao concluir, o sistema cria oito códigos de recuperação, apresenta a lista uma única vez, substitui os hashes anteriores, revoga as sessões antigas e abre uma sessão com a nova confirmação. Um início de configuração voluntário depende da sessão que o autorizou até a confirmação.

## Persistência e controle de acesso

- A migração aditiva `20261121140000_mfa` acrescenta o passo temporal aceito, o hash e a validade do desafio, as tentativas, a chave de cadastro pendente, os hashes de recuperação e a comprovação MFA da sessão.
- Segredos TOTP pendentes e ativos usam a criptografia AES-256-GCM existente. A instalação precisa conservar a chave de criptografia já configurada e, quando usada como sua origem, a chave de refresh. Cada código de recuperação contém 80 bits aleatórios. Somente o SHA-256 é armazenado.
- O TOTP usa HMAC-SHA-1, seis dígitos, passos de 30 segundos e tolerância de um passo em cada direção. O banco serializa o consumo por usuário. Após o aceite, o mesmo passo ou qualquer anterior é recusado. A implementação foi conferida contra os seis vetores SHA-1 publicados no [apêndice B da RFC 6238](https://www.rfc-editor.org/rfc/rfc6238#appendix-B).
- O desafio JWT possui finalidade própria, identificador aleatório e expiração. O banco contém apenas o hash do identificador e a validade. Novo desafio substitui o anterior. Tentativas erradas acumulam por conta, inclusive entre desafios, até o limite de bloqueio configurado. Os endpoints também têm limite por IP.
- Cada acesso verifica finalidade, usuário, organização, sessão, geração da credencial, estado da conta e comprovação do segundo fator. O refresh gira o cookie na mesma sessão e invalida o acesso anterior. Duas renovações com o mesmo cookie produzem um único sucesso.
- Bloqueio e desativação administrativos limpam desafios. O desbloqueio explícito zera tentativas. Reset administrativo e confirmação de nova senha invalidam desafios e revogam sessões. Exigir MFA revoga sessões sem comprovação, inclusive se o administrador retirar a exigência depois.

A auditoria registra `MFA_ENABLED`, `MFA_AUTHENTICATOR_REPLACED` e `MFA_RECOVERY_CODE_USED` na mesma transação da operação. Os registros identificam a conta e a organização. Os campos de dados anteriores e novos ficam vazios. A política administrativa de obrigatoriedade segue registrada pelo evento de atualização do usuário.

## Verificação

- O teste React reproduziu o defeito inicial em jsdom. A interface original recebia o desafio, não exibia a chave de cadastro e tentava prosseguir como se o login estivesse completo. Após a mudança passaram os cinco testes direcionados da interface, incluindo código recusado e exibição dos códigos de recuperação.
- Passaram os sete testes unitários de TOTP e autorização de sessão. Compilaram os contratos compartilhados, a API e os tipos da interface.
- As duas integrações passaram no PostgreSQL 18.7 após a inclusão da auditoria. O cenário HTTP levou 1733 ms e o administrativo, 866 ms. O cenário HTTP cobriu cadastro obrigatório, desafio sem cookie, exclusão mútua entre duas confirmações do mesmo código, segredo criptografado, recuperação de uso único, expiração, renovação concorrente, revogação e conta inativa. Na substituição, confirmou que o segredo anterior sobrevive à falha de prova, que as sessões e reservas anteriores perdem a validade após a confirmação e que o acesso por recuperação permite cadastrar outro aparelho. As asserções de auditoria verificaram uma habilitação, uma troca e quatro usos efetivos de código reserva, sem conteúdo sensível.

- O cenário administrativo comprovou a invalidação por reset, bloqueio e desbloqueio, a preservação do bloqueio após tentativa de login e a revogação permanente de sessões sem MFA quando a política muda.
- Os testes de banco criam uma organização própria e removem seus dados ao terminar. Para executar ambos no ambiente descartável já migrado, definir `SYSADV_TEST_MFA_DB=1` e executar `npm test -w @sysadv/api -- src/modules/auth/mfa.integration.test.ts src/modules/auth/mfa-admin.integration.test.ts` com as variáveis de banco, origem e chaves do ambiente de testes.

O cadastro do aparelho é manual. A conferência com um aplicativo autenticador físico e a execução no Windows de destino ficam para a homologação local. Uma conta sem acesso ao aparelho e sem qualquer código de recuperação precisa de atendimento administrativo. A interface não permite desativar o segundo fator por simples redefinição de senha.

## Revisão independente e correções

A primeira revisão independente identificou quatro casos na edição administrativa, na concorrência e na compatibilidade com a versão anterior.

- A edição de perfil, atributos, obrigatoriedade, revogação e evento administrativo usa uma única transação. Um conflito de e-mail desfaz também a alteração de perfil.
- Revogação administrativa, logout, confirmação e renovação adquirem o bloqueio da conta antes de modificar a sessão. A revogação geral invalida também o desafio pendente. O teste concorrente coloca as operações em ambas as ordens e observa a fila real de bloqueios PostgreSQL.
- A migração executa os dois `ALTER TABLE` em uma única transação. Sessões existentes recebem a versão zero. O login cria sessões de versão um, exigida pelo acesso, renovação e cadastro voluntário. Todos os usuários precisam entrar novamente após atualizar. Retirar a obrigatoriedade de MFA posteriormente não recupera um cookie antigo.
- A busca inicial por e-mail volta a excluir contas inativas e repete a verificação sob bloqueio. Um cadastro inativo em outro escritório deixa de ocultar a conta ativa de mesmo e-mail.

O novo teste unitário de sessão legada reproduziu o erro na versão revisada, que retornava verdadeiro para versão zero. Após a correção, `npm test -w @sysadv/api -- src/modules/auth/mfa.test.ts` passou com 8/8 e `npm run build -w @sysadv/api` compilou.

No PostgreSQL 18.7 final, os mesmos arquivos de teste foram executados primeiro contra uma cópia isolada do código anterior à correção. Dois dos três cenários falharam. O erro de e-mail deixou um vínculo de promoção persistido e o logout não entrou na fila de bloqueio da conta. A versão corrigida passou nos três cenários em 2,38 s. O administrativo também conferiu que o homônimo inativo é ignorado e que o cookie legado permanece inválido ao remover a exigência. O caso concorrente levou 469 ms e confirmou as duas ordens de execução. A contagem de sessões ativas do administrador exclui a versão legada e o histórico a identifica como anterior à atualização.

Comando utilizado no banco dedicado, com as variáveis do ambiente de QA carregadas:

```sh
SYSADV_TEST_MFA_DB=1 npm test -w @sysadv/api -- src/modules/auth/mfa-admin.integration.test.ts src/modules/auth/mfa.integration.test.ts
```
