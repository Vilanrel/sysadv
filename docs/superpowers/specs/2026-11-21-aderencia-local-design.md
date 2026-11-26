# SysADV — aderência crítica na instalação local

## Base e autorização

O usuário solicitou implementar os itens do cruzamento com a apresentação Plataforma-Adv v1.0, determinou execução local e confirmou `D:\Sistemas\SysADV` na revisão `d2238e6`, sem alterações pendentes. O pacote dessa revisão está extraído em uma pasta independente. Não há autorização nova para publicar estas alterações no GitHub ou Railway; a entrega desta frente é um pacote de atualização local.

## Decisões de implementação

Manter TypeScript, Fastify, React e Prisma/PostgreSQL existentes. Corrigir os fluxos atuais e adicionar controles completos, incluindo interface e persistência quando necessárias. Não reescrever o aplicativo. Os requisitos amplos da auditoria continuam no backlog; estes quatro controles formam uma entrega verificável e não representam a conclusão de toda a aderência.

1. **NPU e DJEN:** um validador CNJ compartilhado, estrito, com dígito módulo 97; aplicá-lo em cadastros, edições, filtros e clientes externos. Datas civis normalizadas devem persistir sem perda do dia, com política de meio-dia UTC explícita na conversão existente. Não inventar horário oficial de publicação nem realizar correção em massa de dados históricos.
2. **MFA:** autenticação TOTP com segredo criptografado, ativação comprovada por código, desafio de login restrito e temporário, prevenção de reutilização, recuperação por códigos de uso único, e respeito a `mfaRequired`. Login por senha não pode conceder acesso de usuário que exige segundo fator. Renovação e autenticação revalidam usuário e sessão. Interface de login e configuração acompanha os estados reais do servidor.
3. **Prazos:** registrar o impacto de feriados e suspensões alterados sobre prazos aprovados do mesmo escopo. Preservar cálculo/revisão anteriores na auditoria, marcar para reavaliação, suspender alertas da aprovação antiga e exigir recálculo e revisão independente. Revalidar calendário sozinho não remove a pendência.
4. **Entrega local:** migrações aditivas e versão pública `2026112101`; pacote completo e atualização incremental com identificação da base. Preservar configuração, dados e volumes existentes; não resetar banco, não gerar nova senha e não executar seed implicitamente.

## Aceite

Testes negativos reproduzem os defeitos antes da mudança. Validar datas em São Paulo, número inválido sem chamada externa, MFA incompleto/reutilizado e sessão revogada, escopo territorial/temporal de calendário e revisão independente. Executar builds e testes integrados disponíveis. Informar exatamente o que foi executado e quais validações exigem o Windows/Docker do usuário.

## Alternativas consideradas

Reescrever módulos introduziria uma migração extensa sem necessidade; manter a estrutura existente permite incorporar as regras aos caminhos já utilizados. Criar apenas novos campos/telas deixaria os controles sem efeito; por isso a autorização e as transições de estado serão aplicadas no servidor. São decisões de implementação sob a autorização para avançar autonomamente.
