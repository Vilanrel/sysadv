[CmdletBinding()]
param(
    [string]$Destino = 'D:\Sistemas\SysADV',
    [string]$Pacote = $PSScriptRoot,
    [switch]$Publicar
)
$ErrorActionPreference = 'Stop'

function Get-SafePath {
    param([string]$Root, [string]$Relative)
    if ([string]::IsNullOrWhiteSpace($Relative) -or [IO.Path]::IsPathRooted($Relative) -or
        $Relative.Contains(':') -or ($Relative -split '[\\/]') -contains '..') { throw 'Caminho invalido no manifesto.' }
    $parts = @($Relative -split '[\\/]')
    foreach ($part in $parts) {
        if ([string]::IsNullOrEmpty($part) -or $part -match '[. ]$') { throw 'Componente de caminho invalido no manifesto.' }
    }
    if ($parts[0] -in @('.git', '.env', 'node_modules', 'backups', 'qa_evidencias') -or $parts[0].StartsWith('.env.', [StringComparison]::OrdinalIgnoreCase) -or
        $Relative.Replace('\', '/') -eq 'config/release-history.local.json') { throw 'Caminho protegido no manifesto.' }
    $current = [IO.Path]::GetFullPath($Root)
    foreach ($part in $parts) {
        $current = Join-Path $current $part
        if (Test-Path -LiteralPath $current) {
            $item = Get-Item -LiteralPath $current -Force
            if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Links de filesystem nao sao aceitos na atualizacao.' }
        }
    }
    return $current
}
function Get-NormalizedHash {
    param([string]$Path)
    $text = [IO.File]::ReadAllText($Path, [Text.Encoding]::UTF8).Replace("`r`n", "`n")
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($text)))).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
}

function Install-VerifiedFile {
    param([string]$Source, [string]$Target, [string]$ExpectedHash, [bool]$Replace)
    $temporary = Join-Path (Split-Path -Parent $Target) ('.sysadv-' + [Guid]::NewGuid().ToString('N') + '.tmp')
    try {
        Copy-Item -LiteralPath $Source -Destination $temporary
        if ((Get-FileHash -LiteralPath $temporary -Algorithm SHA256).Hash -ne $ExpectedHash) {
            throw "Integridade da copia invalida: $Target"
        }
        if ($Replace) { [IO.File]::Replace($temporary, $Target, [System.Management.Automation.Language.NullString]::Value) }
        else { [IO.File]::Move($temporary, $Target) }
    } finally {
        if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
    }
}

if (-not (Test-Path -LiteralPath $Destino -PathType Container)) { throw 'A pasta da instalacao nao foi encontrada.' }
if ((Get-Item -LiteralPath $Destino -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'A pasta de destino precisa ser um diretorio real.' }
$Destino = [IO.Path]::GetFullPath($Destino)
$manifest = Get-Content -LiteralPath (Join-Path $Pacote 'manifesto.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($manifest.release -ne '2026112101' -or $manifest.baseCommit -ne 'd2238e696f42a72f87547061afee76dcd0148f3a') { throw 'Release ou base do pacote nao reconhecida.' }
if (-not $manifest.files -or $manifest.files.Count -eq 0) { throw 'Manifesto sem arquivos.' }
$payload = Join-Path $Pacote 'payload'
$operations = @()
$seen = @{}

# Verifica o conjunto inteiro antes de copiar o primeiro arquivo.
foreach ($entry in $manifest.files) {
    $key = $entry.path.Replace('\', '/').ToLowerInvariant()
    if ($seen.ContainsKey($key)) { throw 'Arquivo duplicado no manifesto.' }
    $seen[$key] = $true
    $source = Get-SafePath -Root $payload -Relative $entry.path
    $target = Get-SafePath -Root $Destino -Relative $entry.path
    if (-not (Test-Path -LiteralPath $source -PathType Leaf) -or
        (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -ne $entry.after) { throw "Integridade do pacote invalida: $($entry.path)" }
    $current = $null
    $exists = Test-Path -LiteralPath $target -PathType Leaf
    if ((Test-Path -LiteralPath $target) -and -not $exists) { throw "O destino nao e um arquivo: $($entry.path)" }
    if ($exists) {
        $current = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
        if ($current -eq $entry.after) { continue }
        $matchesBase = $entry.before -and ($current -eq $entry.before)
        if (-not $matchesBase -and $entry.beforeNormalized) { $matchesBase = (Get-NormalizedHash -Path $target) -eq $entry.beforeNormalized }
        if (-not $matchesBase) { throw "Arquivo diferente da base confirmada; nada foi copiado: $($entry.path)" }
    } elseif ($entry.before) { throw "Arquivo da base ausente: $($entry.path)" }
    $operations += [PSCustomObject]@{ Source = $source; Target = $target; Path = $entry.path; Existed = $exists; Before = $current; After = $entry.after }
}

if ($operations.Count -gt 0) {
    $backupRoot = Join-Path $Destino 'backups'
    New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
    if ((Get-Item -LiteralPath $backupRoot -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw 'A pasta de backup precisa ser um diretorio real.'
    }
    $lockPath = Join-Path $backupRoot '.atualizacao.lock'
    $lock = [IO.FileStream]::new($lockPath, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite,
        [IO.FileShare]::None, 4096, [IO.FileOptions]::DeleteOnClose)
    try {
        $backup = Join-Path $backupRoot ('arquivos_2026112101_' + (Get-Date -Format 'yyyyMMdd_HHmmss_fff') + '_' + [Guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $backup | Out-Null
        foreach ($op in $operations) {
            if ($op.Existed) {
                $copy = Join-Path $backup $op.Path
                New-Item -ItemType Directory -Path (Split-Path -Parent $copy) -Force | Out-Null
                Install-VerifiedFile $op.Target $copy $op.Before $false
            }
        }
        $touched = New-Object System.Collections.ArrayList
        try {
            foreach ($op in $operations) {
                New-Item -ItemType Directory -Path (Split-Path -Parent $op.Target) -Force | Out-Null
                Install-VerifiedFile $op.Source $op.Target $op.After $op.Existed
                [void]$touched.Add($op)
            }
        } catch {
            $originalError = $_
            $rollbackFailures = @()
            for ($i = $touched.Count - 1; $i -ge 0; $i--) {
                $op = $touched[$i]
                try {
                    if ($op.Existed) { Install-VerifiedFile (Join-Path $backup $op.Path) $op.Target $op.Before $true }
                    else { [IO.File]::Delete($op.Target) }
                } catch { $rollbackFailures += $op.Path }
            }
            if ($rollbackFailures.Count) {
                throw "Restauracao incompleta para $($rollbackFailures -join ', '). Originais: $backup. Erro inicial: $originalError"
            }
            throw $originalError
        }
        Write-Host "[OK] $($operations.Count) arquivos aplicados. Originais: $backup"
    } finally { $lock.Dispose() }
} else { Write-Host '[OK] Arquivos desta atualizacao ja estao aplicados.' }

if ($Publicar) {
    & (Join-Path $Destino 'ATUALIZAR_LOCAL.ps1')
    if ($LASTEXITCODE -ne 0) { throw 'A publicacao local nao foi concluida. Confira a mensagem anterior.' }
} else {
    Write-Host 'Para compilar, migrar e atualizar o localhost, execute ATUALIZAR_LOCAL.ps1 na pasta do SysADV.'
}
