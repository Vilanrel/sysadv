$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot '../../ATUALIZAR_LOCAL.ps1'
$guard = (Resolve-Path (Join-Path $PSScriptRoot '../qa/local-migrate.mjs')).Path
$fixture = Join-Path ([IO.Path]::GetTempPath()) ('sysadv-deploy-' + [Guid]::NewGuid().ToString('N'))
$shellExe = (Get-Process -Id $PID).Path
$utf8 = New-Object Text.UTF8Encoding($false)
function Assert([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
New-Item -ItemType Directory -Path $fixture -Force | Out-Null
$harness = Join-Path $fixture 'harness.ps1'
[IO.File]::WriteAllText($harness, @'
param([string]$Case, [string]$Script, [string]$Trace, [string]$Guard)
$dumpText = 'fixture-dump'
function global:docker {
    $words = @($args | ForEach-Object { [string]$_ })
    $line = $words -join ' '
    Add-Content -LiteralPath $Trace -Value $line
    $global:LASTEXITCODE = 0
    if (($Case -eq 'build' -and $words -contains 'build') -or
        ($Case -eq 'preflight' -and $words -contains '--check') -or
        ($Case -eq 'backup' -and $line.Contains('pg_dump')) -or
        ($Case -eq 'transfer' -and $words[0] -eq 'cp') -or
        ($Case -eq 'migration' -and $words -contains '--apply')) {
        $global:LASTEXITCODE = 7
        return
    }
    if ($words[0] -eq 'info') { 'test-docker'; return }
    if ($words -contains '-q') { 'test-db'; return }
    if ($words -contains 'printenv') { 'sysadv_fixture'; return }
    if ($words -contains '--check' -and $Case.StartsWith('identity-')) {
        $server = 'sysadv-postgres:5432/sysadv_fixture?schema=public'
        switch ($Case) {
            'identity-name' { $server = 'sysadv-postgres:5432/outro?schema=public' }
            'identity-port' { $server = 'sysadv-postgres:55432/sysadv_fixture' }
            'identity-schema' { $server = 'sysadv-postgres:5432/sysadv_fixture?schema=privado' }
            'identity-host' { $server = 'localhost:5432/sysadv_fixture' }
            'identity-override' { $server = 'sysadv-postgres/sysadv_fixture?schema=public&hostaddr=127.0.0.1' }
        }
        $binding = @($words | Where-Object { $_.StartsWith('SYSADV_LOCAL_BACKUP_DB=') })
        if ($binding.Count -eq 0) { return } # No preflight anterior o backup e a URL eram independentes.
        $env:SYSADV_LOCAL_BACKUP_DB = $binding[0].Substring('SYSADV_LOCAL_BACKUP_DB='.Length)
        $env:SYSADV_LOCAL_MIGRATION_RELEASE = '2026112101'
        $env:DATABASE_URL = 'postgresql://fixture:hidden-test-secret@' + $server
        & node $Guard --check
        $global:LASTEXITCODE = $LASTEXITCODE
        return
    }
    if ($line.Contains('sha256sum')) {
        $sha = [Security.Cryptography.SHA256]::Create()
        try { ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($dumpText)))).Replace('-', '') + '  /tmp/test' }
        finally { $sha.Dispose() }
        return
    }
    if ($words[0] -eq 'cp') {
        $contents = if ($Case -eq 'integrity') { 'truncated' } else { $dumpText }
        [IO.File]::WriteAllText($words[2], $contents)
        return
    }
    if ($words -contains '--services') {
        'sysadv-api'
        if ($Case -ne 'worker') { 'sysadv-judicial-worker' }
        'sysadv-web'
        return
    }
    if ($words -contains 'port') { '0.0.0.0:19080'; return }
}
function global:Invoke-RestMethod {
    param([int]$TimeoutSec, [string]$Uri)
    Add-Content -LiteralPath $Trace -Value "HTTP $Uri"
    if ($Case -eq 'proxy' -and $Uri -like '*:19080/*') { throw 'Unavailable' }
    if ($Uri.EndsWith('/version')) { return @{version='2026112101'} }
    return @{status='ok'}
}
function global:Invoke-WebRequest {
    param([int]$TimeoutSec, [string]$Uri, [switch]$UseBasicParsing)
    Add-Content -LiteralPath $Trace -Value "HTTP $Uri"
    if ($Case -eq 'web') { throw 'Unavailable' }
    return @{StatusCode=200;Content='<meta name="sysadv-ui-release" content="2026112101" />'}
}
function global:Start-Sleep { param([int]$Seconds) }
& $Script
'@, $utf8)
try {
    foreach ($case in @('identity-name','identity-port','identity-schema','identity-host','identity-override','success','build','preflight','backup','transfer','integrity','migration','worker','web','proxy')) {
        $target = Join-Path $fixture $case
        New-Item -ItemType Directory -Path (Join-Path $target 'config') -Force | Out-Null
        [IO.File]::WriteAllText((Join-Path $target '.env'), 'ORIGINAL_CONFIGURATION', $utf8)
        [IO.File]::WriteAllText((Join-Path $target 'config/release.json'), '{"release":"2026112101"}', $utf8)
        Copy-Item -LiteralPath $source -Destination (Join-Path $target 'ATUALIZAR_LOCAL.ps1')
        $trace = Join-Path $target 'trace.txt'
        $output = & $shellExe -NoProfile -File $harness -Case $case -Script (Join-Path $target 'ATUALIZAR_LOCAL.ps1') -Trace $trace -Guard $guard 2>&1
        $code = $LASTEXITCODE
        $calls = Get-Content -LiteralPath $trace -Raw
        $messages = $output -join [Environment]::NewLine
        Assert (-not ($calls + $messages).Contains('hidden-test-secret')) 'Credencial exposta no comando ou log.'
        Assert ((Get-Content -LiteralPath (Join-Path $target '.env') -Raw) -eq 'ORIGINAL_CONFIGURATION') 'A configuracao foi alterada.'
        $published = $case -in @('success','worker','web','proxy')
        if ($case -eq 'success') {
            Assert ($code -eq 0) "Publicacao simulada falhou: $messages"
            Assert ($calls.Contains('HTTP http://127.0.0.1:19080/') -and $calls.Contains('HTTP http://127.0.0.1:19080/api/system/version')) 'Web ou seu proxy na porta publicada nao verificado.'
            Assert ($calls.Contains('pg_restore') -and $calls.Contains('sha256sum')) 'Integridade do backup nao verificada.'
            Assert ((Get-ChildItem -LiteralPath (Join-Path $target 'backups') -File).Count -eq 1) 'Backup nao preservado.'
            Assert (($calls -split 'SYSADV_LOCAL_BACKUP_DB=sysadv_fixture').Count -eq 3) 'O alvo nao foi vinculado a check e apply.'
        } else {
            Assert ($code -ne 0) "Falha em $case nao foi propagada."
            Assert (-not $messages.Contains('[OK] SysADV')) 'Sucesso indevido.'
        }
        Assert ($calls.Contains(' up -d ') -eq $published) "Estado de publicacao incorreto em $case."
        if ($case.StartsWith('identity-')) {
            Assert ($messages -match 'DATABASE_(NOT_LOCAL|BACKUP_MISMATCH)') 'A guarda real nao rejeitou o destino declarado.'
            Assert (-not $calls.Contains('pg_dump')) 'Dump iniciado apesar de divergencia.'
        }
        if (-not $published -and $case -ne 'migration') { Assert (-not $calls.Contains('--apply')) 'Migracao sem pre-requisitos.' }
        if ($calls.Contains('pg_dump')) { Assert ($calls -match 'exec test-db rm -f /tmp/') 'Dump temporario ficou no conteiner.' }
        if ($case -in @('backup','transfer','integrity')) { Assert (@(Get-ChildItem -LiteralPath (Join-Path $target 'backups') -File).Count -eq 0) 'Copia incompleta exposta como backup.' }
    }
    foreach ($name in @('ATUALIZAR_SISTEMA.bat','PUBLICAR_VERSAO.bat')) {
        $bat = Get-Content -LiteralPath (Join-Path $PSScriptRoot "../../$name") -Raw
        Assert ($bat -match '(?is)if not exist .*ATUALIZAR_LOCAL\.ps1.*?exit /b 1') "$name exige o atualizador."
        Assert ($bat -notmatch '(?im)^\s*docker\b') "$name possui publicacao alternativa."
    }
    Write-Host 'PASS: 15 cenarios de publicacao, identidade do backup, SHA-256, limpeza, tres servicos, HTTP Web/proxy e dois atalhos.'
} finally {
    Set-Location -LiteralPath $PSScriptRoot
    Remove-Item -LiteralPath $fixture -Recurse -Force
}
