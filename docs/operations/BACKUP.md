# Backup cifrado e restore — SysADV

Backup do PostgreSQL com `pg_dump` (formato custom) cifrado em
AES-256-GCM, chave derivada por scrypt da `BACKUP_PASSPHRASE`.
Sem a senha o arquivo é irrecuperável — guarde a senha no cofre,
separada do arquivo de backup.

## Pré-requisito

Cliente PostgreSQL 17 no PATH (`pg_dump`/`pg_restore`), mesma major do
servidor Neon. No macOS: `brew install postgresql@17`.

## Gerar backup

```bash
DATABASE_URL='postgresql://...' \
BACKUP_PASSPHRASE='senha-longa-do-cofre' \
npm run backup -- ~/Backups/sysadv-$(date +%F).sysadv-backup
```

## Restaurar (destrutivo no destino)

Teste **sempre** primeiro num banco descartável (ex.: branch nova no
Neon). Restore provado vale mais que backup presumido.

```bash
DATABASE_URL='postgresql://...banco-descartavel...' \
BACKUP_PASSPHRASE='senha-longa-do-cofre' \
SYSADV_RESTORE_CONFIRM=RESTAURAR \
npm run backup:restore -- arquivo.sysadv-backup
```

Depois do restore de teste, confira: login do admin, contagem de
processos/pessoas e `GET /api/health/ready`.

## Rotina sugerida

- Backup semanal enquanto for homologação; diário quando houver dados
  reais do escritório.
- Guardar cópia fora da máquina (cofre de arquivos/nuvem pessoal),
  nunca no repositório Git.
- Restore de teste mensal em banco descartável, registrando a data.

## Nota operacional (2026-12-18)

O seed saiu do comando de subida do Render (travava a instância no
plano free). Start atual: `npx prisma migrate deploy && node
apps/api/dist/server.js`. A variável `SEED_ADMIN_PASSWORD` não é mais
necessária para subir; o seed continua disponível manualmente para
bootstrap de ambiente novo.
