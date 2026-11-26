[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$composeArgs = @('compose', '-p', 'sysadv', '-f', 'docker-compose.yml')
$services = @('sysadv-api', 'sysadv-judicial-worker', 'sysadv-web')

function Invoke-SysadvDocker {
    param([string[]]$Arguments)
    & docker @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Docker falhou (codigo $LASTEXITCODE). Atualizacao interrompida." }
}

try {
    if (-not (Test-Path -LiteralPath '.env' -PathType Leaf)) { throw '.env ausente. Utilize a configuracao original da instalacao.' }
    $release = (Get-Content -LiteralPath 'config/release.json' -Raw -Encoding UTF8 | ConvertFrom-Json).release
    if ($release -ne '2026112101') { throw 'Este atualizador pertence a release 2026112101.' }
    Invoke-SysadvDocker -Arguments @('info', '--format', '{{.ServerVersion}}')
    Invoke-SysadvDocker -Arguments ($composeArgs + @('config', '--quiet'))
    $dbIds = @(Invoke-SysadvDocker -Arguments ($composeArgs + @('ps', '-q', 'sysadv-postgres')))
    if ($dbIds.Count -ne 1 -or -not $dbIds[0]) { throw 'PostgreSQL do projeto sysadv precisa estar em execucao.' }
    $dbId = $dbIds[0]
    $dbNames = @(Invoke-SysadvDocker -Arguments @('exec', $dbId, 'printenv', 'POSTGRES_DB'))
    if ($dbNames.Count -ne 1 -or [string]::IsNullOrWhiteSpace($dbNames[0])) { throw 'Nome do banco PostgreSQL indisponivel.' }

    Write-Host '[1/5] Compilando a nova aplicacao...'
    Invoke-SysadvDocker -Arguments ($composeArgs + @('build') + $services)
    $migration = $composeArgs + @('run', '--rm', '--no-deps', '-e', "SYSADV_LOCAL_MIGRATION_RELEASE=$release",
        '-e', "SYSADV_LOCAL_BACKUP_DB=$($dbNames[0])", 'sysadv-api', 'node', 'scripts/qa/local-migrate.mjs')
    Write-Host '[2/5] Conferindo o banco de destino e o schema existente...'
    Invoke-SysadvDocker -Arguments ($migration + @('--check'))

    Write-Host '[3/5] Salvando copia do banco antes da migracao...'
    $backupDir = Join-Path $PSScriptRoot 'backups'
    New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
    $backupName = 'SysADV_pre_' + $release + '_' + (Get-Date -Format 'yyyyMMdd_HHmmss') + '_' + [Guid]::NewGuid().ToString('N') + '.dump'
    $backupPath = Join-Path $backupDir $backupName
    $partialPath = $backupPath + '.partial'
    $containerPath = '/tmp/' + $backupName
    # Os valores permanecem dentro do conteiner. Atribuicoes POSIX preservam espacos.
    $dumpCommand = 'export PGUSER=$POSTGRES_USER PGDATABASE=$POSTGRES_DB; umask 077; exec pg_dump -h /var/run/postgresql -p 5432 -Fc -f ' + $containerPath
    try {
        Invoke-SysadvDocker -Arguments @('exec', $dbId, 'sh', '-c', $dumpCommand)
        Invoke-SysadvDocker -Arguments @('exec', $dbId, 'pg_restore', '-l', '-f', '/dev/null', $containerPath)
        $checksum = @(Invoke-SysadvDocker -Arguments @('exec', $dbId, 'sha256sum', $containerPath))
        if ($checksum.Count -ne 1 -or $checksum[0] -notmatch '^([0-9a-fA-F]{64})\s') { throw 'SHA-256 do dump indisponivel.' }
        $expectedHash = $Matches[1]
        Invoke-SysadvDocker -Arguments @('cp', ($dbId + ':' + $containerPath), $partialPath)
        if ((Get-Item -LiteralPath $partialPath).Length -eq 0 -or (Get-FileHash -LiteralPath $partialPath -Algorithm SHA256).Hash -ne $expectedHash) {
            throw 'O arquivo de backup copiado nao corresponde ao dump do PostgreSQL.'
        }
        [IO.File]::Move($partialPath, $backupPath)
    } finally {
        try { Invoke-SysadvDocker -Arguments @('exec', $dbId, 'rm', '-f', $containerPath) }
        finally { if ([IO.File]::Exists($partialPath)) { [IO.File]::Delete($partialPath) } }
    }

    Write-Host '[4/5] Aplicando migracoes aditivas e atualizando os servicos...'
    Invoke-SysadvDocker -Arguments ($migration + @('--apply'))
    Invoke-SysadvDocker -Arguments ($composeArgs + @('up', '-d', '--no-deps') + $services)

    Write-Host '[5/5] Confirmando servicos, API e interface Web...'
    $healthy = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        try {
            $running = @(Invoke-SysadvDocker -Arguments ($composeArgs + @('ps', '--status', 'running', '--services') + $services))
            foreach ($service in $services) {
                if ($running -notcontains $service) { throw "Servico fora de execucao: $service" }
            }
            $bindings = @(Invoke-SysadvDocker -Arguments ($composeArgs + @('port', 'sysadv-web', '80')))
            $published = @($bindings | Where-Object { $_ -match '^(?:0\.0\.0\.0|127\.0\.0\.1):[0-9]+$' })
            $webHost = '127.0.0.1'
            if ($published.Count -eq 0) {
                $published = @($bindings | Where-Object { $_ -match '^\[(?:::|::1)\]:[0-9]+$' })
                $webHost = '[::1]'
            }
            if ($published.Count -eq 0) { throw 'A porta HTTP da Web nao esta publicada no localhost.' }
            $port = [int]($published[0].Split(':')[-1])
            $web = "http://$($webHost):$port"
            $page = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri "$web/"
            $proxy = Invoke-RestMethod -TimeoutSec 3 -Uri "$web/api/system/version"
            $version = Invoke-RestMethod -TimeoutSec 3 -Uri 'http://127.0.0.1:3001/api/system/version'
            $health = Invoke-RestMethod -TimeoutSec 3 -Uri 'http://127.0.0.1:3001/api/health'
            $marker = 'name="sysadv-ui-release" content="' + $release + '"'
            if ($page.StatusCode -eq 200 -and $page.Content.Contains($marker) -and $proxy.version -eq $release -and
                $version.version -eq $release -and $health.status -eq 'ok') { $healthy = $true; break }
        } catch { }
        Start-Sleep -Seconds 2
    }
    if (-not $healthy) { throw 'Web, API ou worker nao confirmaram a publicacao. Consulte docker compose ps -a e docker compose logs --tail=80.' }
    Write-Host "[OK] SysADV $release atualizado. Backup: $backupPath"
    Write-Host 'Abra o sistema e teste o login. O segundo fator fica em Configuracoes.'
} catch {
    Write-Error $_.Exception.Message
    exit 1
}
