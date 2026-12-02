param(
    [string]$ProjectRoot = "C:\Projetos\Credenciamento SAS\Credenciamento",
    [string]$ConfirmDeploy = ""
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$ExpectedConfirmation = "PUBLICAR_12C2_1"
$BaselineLabelBuilder = "2DA004B380042C84E1A39B3947B11A1BB0F0A6ED596972B883B64181B596AD46"
$BaselineTotemService = "9ADF834059F2003E6A50CD527EA285253792D02AFD43EA1DFA9A213E366D30A1"
$PatchAssetHash = "1B97D64BB1044B07A4872AF995DE842C0D48281F80D7EFF66D4FF9BB0E249BE8"
$SelfTestAssetHash = "7360CFF596A47AC43C4F50F66669B5A1CE77D88876DC2794DC7AFB032E3281B9"
$RealTestAssetHash = "1087EB3AC91B65FC67762481AE26CD0DE7E2A6750B64F376A41AB3674037D9D0"

$PatchRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendRoot = Join-Path $ProjectRoot "backend"
$LabelBuilder = Join-Path $BackendRoot "src\saas\totem\labelBuilder.js"
$TotemService = Join-Path $BackendRoot "src\saas\services\totemService.js"
$PatchJs = Join-Path $PatchRoot "patch-label-builder.js"
$SelfTestJs = Join-Path $PatchRoot "selftest-label-fields.js"
$RealTestJs = Join-Path $PatchRoot "validar-real.js"
$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$DeployRoot = Join-Path $ProjectRoot ("Auxilio\_PRODUCTION_DEPLOY\12C2_1_" + $Stamp)
$BackupRoot = Join-Path $DeployRoot "backup"
$LogFile = Join-Path $DeployRoot "resultado-12C2_1.txt"
$BackendWasRestarted = $false
$RollbackRunning = $false

function Write-Step {
    param([string]$Title)
    $line = "=" * 72
    Write-Host ""
    Write-Host $line -ForegroundColor Cyan
    Write-Host $Title -ForegroundColor Cyan
    Write-Host $line -ForegroundColor Cyan
    Add-Content -LiteralPath $LogFile -Value ""
    Add-Content -LiteralPath $LogFile -Value $line
    Add-Content -LiteralPath $LogFile -Value $Title
    Add-Content -LiteralPath $LogFile -Value $line
}

function Log {
    param([string]$Message)
    Write-Host $Message
    Add-Content -LiteralPath $LogFile -Value $Message
}

function Get-Sha256 {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) { return "" }
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToUpperInvariant()
}

function Stop-BackendPort {
    $connections = @(Get-NetTCPConnection -LocalPort 3002 -State Listen -ErrorAction SilentlyContinue)
    $pids = @($connections | Select-Object -ExpandProperty OwningProcess -Unique)
    foreach ($pidValue in $pids) {
        if ($pidValue -and $pidValue -ne $PID) {
            Log ("Parando backend PID=" + $pidValue)
            Stop-Process -Id $pidValue -Force -ErrorAction SilentlyContinue
        }
    }
    Start-Sleep -Seconds 2
}

function Start-Backend {
    $stdout = Join-Path $DeployRoot "backend.stdout.log"
    $stderr = Join-Path $DeployRoot "backend.stderr.log"
    $process = Start-Process `
        -FilePath "node.exe" `
        -ArgumentList "server.js" `
        -WorkingDirectory $BackendRoot `
        -WindowStyle Hidden `
        -RedirectStandardOutput $stdout `
        -RedirectStandardError $stderr `
        -PassThru

    Log ("Backend iniciado PID=" + $process.Id)

    $online = $false
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 1
        $listener = Get-NetTCPConnection -LocalPort 3002 -State Listen -ErrorAction SilentlyContinue
        if ($listener) {
            $online = $true
            break
        }
        if ($process.HasExited) { break }
    }

    if (-not $online) {
        $err = ""
        if (Test-Path -LiteralPath $stderr) {
            $err = Get-Content -LiteralPath $stderr -Raw -ErrorAction SilentlyContinue
        }
        throw ("Backend nao abriu a porta 3002. " + $err)
    }
}

function Quote-ProcessArgument {
    param([string]$Value)
    if ($null -eq $Value) { return '""' }
    # Os caminhos deste projeto nao possuem aspas internas. Escapamos qualquer
    # ocorrencia por seguranca e sempre envolvemos o argumento em aspas.
    return '"' + ($Value -replace '"', '\"') + '"'
}

function Invoke-NodeCaptured {
    param(
        [string]$Script,
        [string[]]$Arguments = @(),
        [string]$Name
    )
    $outFile = Join-Path $DeployRoot ($Name + ".stdout.log")
    $errFile = Join-Path $DeployRoot ($Name + ".stderr.log")

    # Windows PowerShell 5.1 + Start-Process pode desmontar argumentos com
    # espacos quando recebe um array. Montamos UMA unica string ja quoted.
    $quoted = @((Quote-ProcessArgument $Script))
    foreach ($arg in $Arguments) {
        $quoted += (Quote-ProcessArgument ([string]$arg))
    }
    $argumentLine = $quoted -join ' '

    Log ("NODE_SCRIPT=" + $Script)
    $proc = Start-Process `
        -FilePath "node.exe" `
        -ArgumentList $argumentLine `
        -WorkingDirectory $BackendRoot `
        -NoNewWindow `
        -Wait `
        -PassThru `
        -RedirectStandardOutput $outFile `
        -RedirectStandardError $errFile

    if (Test-Path -LiteralPath $outFile) {
        Get-Content -LiteralPath $outFile | ForEach-Object { Log $_ }
    }
    if (Test-Path -LiteralPath $errFile) {
        Get-Content -LiteralPath $errFile | ForEach-Object { if ($_ -ne '') { Log ("STDERR: " + $_) } }
    }
    if ($proc.ExitCode -ne 0) {
        throw ("$Name falhou com exit code " + $proc.ExitCode)
    }
}

function Invoke-Rollback {
    param([string]$Reason)
    if ($RollbackRunning) { return }
    $script:RollbackRunning = $true
    Write-Step "ROLLBACK AUTOMATICO"
    Log ("MOTIVO=" + $Reason)
    try {
        $backup = Join-Path $BackupRoot "backend\src\saas\totem\labelBuilder.js"
        if (Test-Path -LiteralPath $backup) {
            Copy-Item -LiteralPath $backup -Destination $LabelBuilder -Force
            Log "LABEL_BUILDER_RESTAURADO=SIM"
        }
        if ($BackendWasRestarted) {
            Stop-BackendPort
            Start-Backend
        }
        Log "ROLLBACK=OK"
    } catch {
        Log ("ROLLBACK=FALHOU: " + $_.Exception.Message)
    }
}

New-Item -ItemType Directory -Path $DeployRoot -Force | Out-Null
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
"12C2.1 - RESULTADO DE DEPLOY" | Set-Content -LiteralPath $LogFile -Encoding UTF8

try {
    Write-Step "12C2.1 - CORRIGIR CAMPOS IMPORTADOS NA ETIQUETA"
    Log ("PROJECT_ROOT=" + $ProjectRoot)
    Log "CAUSA_CONFIRMADA=FIELDID_DO_FORMULARIO_DIFERE_DO_CAMPO_IMPORTADO"
    Log "MIGRATION=NAO"
    Log "ADMIN=SEM_ALTERACAO"
    Log "HELPER=SEM_ALTERACAO"
    Log "QR_BITMAP=SEM_ALTERACAO"

    if ($ConfirmDeploy -ne $ExpectedConfirmation) {
        throw "Confirmacao obrigatoria ausente. Execute com -ConfirmDeploy $ExpectedConfirmation"
    }

    Write-Step "1. VALIDAR BASELINE REAL"
    $labelHash = Get-Sha256 $LabelBuilder
    $serviceHash = Get-Sha256 $TotemService
    Log ("BASELINE labelBuilder.js=" + $labelHash)
    Log ("BASELINE totemService.js=" + $serviceHash)
    if ($labelHash -ne $BaselineLabelBuilder) {
        throw "BASELINE_DIVERGIU labelBuilder.js. Esperado=$BaselineLabelBuilder Atual=$labelHash"
    }
    if ($serviceHash -ne $BaselineTotemService) {
        throw "BASELINE_DIVERGIU totemService.js. Esperado=$BaselineTotemService Atual=$serviceHash"
    }
    Log "BASELINE_12C2_1=OK"

    Write-Step "2. VALIDAR INTEGRIDADE DOS ARQUIVOS DO PATCH"
    if ((Get-Sha256 $PatchJs) -ne $PatchAssetHash) { throw "HASH_INVALIDO patch-label-builder.js" }
    if ((Get-Sha256 $SelfTestJs) -ne $SelfTestAssetHash) { throw "HASH_INVALIDO selftest-label-fields.js" }
    if ((Get-Sha256 $RealTestJs) -ne $RealTestAssetHash) { throw "HASH_INVALIDO validar-real.js" }
    Log "HASH_ASSETS=OK"

    Write-Step "3. BACKUP"
    $backupFile = Join-Path $BackupRoot "backend\src\saas\totem\labelBuilder.js"
    New-Item -ItemType Directory -Path (Split-Path -Parent $backupFile) -Force | Out-Null
    Copy-Item -LiteralPath $LabelBuilder -Destination $backupFile -Force
    Log ("BACKUP_ROOT=" + $BackupRoot)
    Log "BACKUP=OK"

    Write-Step "4. APLICAR PONTE DOS CAMPOS IMPORTADOS"
    Invoke-NodeCaptured -Script $PatchJs -Arguments @($LabelBuilder, $BaselineLabelBuilder) -Name "patch"
    $patchedHash = Get-Sha256 $LabelBuilder
    Log ("LABEL_BUILDER_HASH_PATCH=" + $patchedHash)
    if ($patchedHash -eq $BaselineLabelBuilder) { throw "PATCH_NAO_ALTEROU_ARQUIVO" }
    Log "FIELD_BRIDGE_APLICADO=OK"

    Write-Step "5. VALIDAR SINTAXE"
    & node.exe --check $LabelBuilder
    if ($LASTEXITCODE -ne 0) { throw "node --check falhou no labelBuilder.js" }
    Log "NODE_CHECK=OK"

    Write-Step "6. SELF-TEST DO CENARIO EMPRESA SEM FIELDID"
    $env:PROJECT_ROOT = $ProjectRoot
    Invoke-NodeCaptured -Script $SelfTestJs -Name "selftest"
    Log "SELFTEST_EMPRESA_IMPORTADA=OK"

    Write-Step "7. VALIDACAO REAL - REGIONAL NE 2026 / THIAGO LEMOS"
    Invoke-NodeCaptured -Script $RealTestJs -Name "validacao-real-antes-restart"
    Log "VALIDACAO_REAL_ANTES_RESTART=OK"

    Write-Step "8. REINICIAR SOMENTE BACKEND"
    Stop-BackendPort
    $script:BackendWasRestarted = $true
    Start-Backend
    Log "BACKEND_PORT_3002=OK"

    Write-Step "9. VALIDAR NOVAMENTE COM BACKEND PUBLICADO"
    Invoke-NodeCaptured -Script $RealTestJs -Name "validacao-real-depois-restart"
    Log "VALIDACAO_REAL_DEPOIS_RESTART=OK"

    Write-Step "10. VALIDACAO DOS DOMINIOS"
    foreach ($url in @(
        "https://admincredenciamento.lmdsistemasdev.qzz.io",
        "https://credenciamento.lmdsistemasdev.qzz.io",
        "https://totemcredenciamento.lmdsistemasdev.qzz.io"
    )) {
        try {
            $status = (Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 20).StatusCode
            Log ("HTTP " + $url + "=" + $status)
            if ($status -ne 200) { throw "HTTP $status" }
        } catch {
            throw ("Dominio falhou: " + $url + " - " + $_.Exception.Message)
        }
    }

    Log ""
    Log "VALIDACAO_FINAL=OK"
    Log "DEPLOY_12C2_1_PRODUCAO=OK"
    Log "EMPRESA_UNIFARMA_VISIBLEFIELDS=OK"
    Log "MATCH_POR_FIELDID_FIELDKEY_LABEL=ATIVO"
    Log "CAMPOS_IMPORTADOS_SEM_FIELDID=SUPORTADOS"
    Log "BANCO=SEM_ALTERACAO"
    Log "HELPER=SEM_ALTERACAO"
    Log "QR_BITMAP=SEM_ALTERACAO"
    Log "12C2_1_FINALIZADO=SIM"
    Log ("RESULTADO=" + $LogFile)

    Write-Host ""
    Write-Host "12C2.1 PUBLICADO COM SUCESSO." -ForegroundColor Green
    Write-Host ("Resultado: " + $LogFile) -ForegroundColor Green
}
catch {
    $message = $_.Exception.Message
    Write-Host ""
    Write-Host ("ERRO: " + $message) -ForegroundColor Red
    Add-Content -LiteralPath $LogFile -Value ("ERRO=" + $message)
    Invoke-Rollback -Reason $message
    throw
}
