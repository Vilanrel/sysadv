$ErrorActionPreference = 'Stop'
$runner = Join-Path $PSScriptRoot '../local/apply-package.ps1'
$fixture = Join-Path ([IO.Path]::GetTempPath()) ('sysadv-package-' + [Guid]::NewGuid().ToString('N'))
$target = Join-Path $fixture 'installed'
$package = Join-Path $fixture 'package'
$payload = Join-Path $package 'payload'
New-Item -ItemType Directory -Path $target, $payload -Force | Out-Null
$utf8 = New-Object Text.UTF8Encoding($false)
function Write-Fixture([string]$Path, [string]$Text) { [IO.File]::WriteAllText($Path, $Text, $utf8) }
function Hash([string]$Path) { return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }
function Assert([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
function Expect-Rejection {
    $rejected = $false
    try { & $runner -Destino $target -Pacote $package } catch { $rejected = $true }
    Assert $rejected 'Deveria recusar o pacote.'
}
try {
    Write-Fixture (Join-Path $target 'app.txt') "base`r`n"
    Write-Fixture (Join-Path $target '.env') 'CONFIGURACAO_ORIGINAL'
    Write-Fixture (Join-Path $fixture 'normalized.txt') "base`n"
    Write-Fixture (Join-Path $payload 'app.txt') "atualizado`n"
    Write-Fixture (Join-Path $payload 'new.txt') 'adicionado'
    $manifest = @{release='2026112101';baseCommit='d2238e696f42a72f87547061afee76dcd0148f3a';files=@(
        @{path='app.txt';before=(Hash (Join-Path $fixture 'normalized.txt'));beforeNormalized=(Hash (Join-Path $fixture 'normalized.txt'));after=(Hash (Join-Path $payload 'app.txt'))},
        @{path='new.txt';before=$null;beforeNormalized=$null;after=(Hash (Join-Path $payload 'new.txt'))}
    )}
    Write-Fixture (Join-Path $package 'manifesto.json') ($manifest | ConvertTo-Json -Depth 5)
    # Alteracao local bloqueia todo o lote antes de criar new.txt.
    Write-Fixture (Join-Path $target 'app.txt') 'trabalho local'
    Expect-Rejection
    Assert ((Get-Content (Join-Path $target 'app.txt') -Raw) -eq 'trabalho local') 'Alteracao local foi perdida.'
    Assert (-not (Test-Path (Join-Path $target 'new.txt'))) 'Copia parcial indevida.'
    Write-Fixture (Join-Path $target 'app.txt') "base`r`n"
    # Payload adulterado tambem bloqueia o lote inteiro.
    Write-Fixture (Join-Path $payload 'new.txt') 'adulterado'
    Expect-Rejection
    Assert ((Get-Content (Join-Path $target 'app.txt') -Raw) -eq "base`r`n") 'Copia parcial antes da validacao.'
    Write-Fixture (Join-Path $payload 'new.txt') 'adicionado'
    foreach ($fault in @('interruption','corruption')) {
        $installation = Join-Path $fixture $fault
        New-Item -ItemType Directory -Path $installation | Out-Null
        Write-Fixture (Join-Path $installation 'app.txt') "base`r`n"
        $last = Join-Path $installation 'last.txt'
        Write-Fixture $last 'ultimo original'
        $faultSource = Join-Path $payload 'last.txt'
        Write-Fixture $faultSource 'ultimo atualizado'
        $withFault = @{release=$manifest.release;baseCommit=$manifest.baseCommit;files=@($manifest.files) + @(
            @{path='last.txt';before=(Hash $last);after=(Hash $faultSource)}
        )}
        Write-Fixture (Join-Path $package 'manifesto.json') ($withFault | ConvertTo-Json -Depth 5)
        $observation = @{ File = ''; Prior = $false }
        function Copy-Item {
            param([string]$LiteralPath, [string]$Destination, [switch]$Force)
            if ($LiteralPath -eq $faultSource) {
                [IO.File]::WriteAllText($Destination, 'percentual incompleto')
                $observation.File = [IO.File]::ReadAllText($last)
                $observation.Prior = (Test-Path (Join-Path $installation 'new.txt')) -and
                    ([IO.File]::ReadAllText((Join-Path $installation 'app.txt')) -eq "atualizado`n")
                if ($fault -eq 'interruption') { throw 'Falha da copia injetada.' }
                return
            }
            Microsoft.PowerShell.Management\Copy-Item -LiteralPath $LiteralPath -Destination $Destination -Force:$Force
        }
        $rejected = $false
        try { & $runner -Destino $installation -Pacote $package } catch { $rejected = $true }
        finally { Remove-Item Function:Copy-Item }
        Assert $rejected "Falha de $fault nao detectada."
        Assert $observation.Prior 'A fixture deve falhar depois de substituir e adicionar arquivos.'
        Assert ($observation.File -eq 'ultimo original') 'Uma copia incompleta ficou visivel no destino durante a escrita.'
        Assert (([IO.File]::ReadAllText((Join-Path $installation 'app.txt'))) -eq "base`r`n") 'Rollback perdeu o arquivo substituido.'
        Assert (-not (Test-Path (Join-Path $installation 'new.txt'))) 'Rollback deixou arquivo adicionado.'
        Assert (([IO.File]::ReadAllText($last)) -eq 'ultimo original') 'Rollback alterou o arquivo atingido.'
        Assert (@(Get-ChildItem -LiteralPath $installation -File -Force).Count -eq 2) 'Sobrou arquivo temporario.'
    }
    Write-Fixture (Join-Path $package 'manifesto.json') ($manifest | ConvertTo-Json -Depth 5)
    & $runner -Destino $target -Pacote $package
    Assert ((Get-Content (Join-Path $target 'app.txt') -Raw) -eq "atualizado`n") 'Atualizacao falhou.'
    Assert ((Get-Content (Join-Path $target '.env') -Raw) -eq 'CONFIGURACAO_ORIGINAL') '.env alterado.'
    $copies = @(Get-ChildItem (Join-Path $target 'backups') -Recurse -File)
    Assert ($copies.Count -eq 1) 'Backup dos arquivos incorreto.'
    Assert ((Get-Content $copies[0].FullName -Raw) -eq "base`r`n") 'Backup perdeu o original.'
    & $runner -Destino $target -Pacote $package
    Assert (@(Get-ChildItem (Join-Path $target 'backups') -Recurse -File).Count -eq 1) 'Reaplicacao nao foi idempotente.'
    $manifest.files[1].path = '../escape.txt'
    Write-Fixture (Join-Path $package 'manifesto.json') ($manifest | ConvertTo-Json -Depth 5)
    Expect-Rejection
    Assert (-not (Test-Path (Join-Path $fixture 'escape.txt'))) 'Path traversal nao bloqueado.'
    Write-Host 'PASS: copia interrompida ou corrompida, substituicao atomica, rollback de arquivo existente e novo, integridade, CRLF, backup, .env, idempotencia e caminho protegido.'
} finally { Remove-Item -LiteralPath $fixture -Recurse -Force }
