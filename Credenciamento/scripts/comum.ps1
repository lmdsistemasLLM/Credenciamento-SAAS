# Funcoes compartilhadas pelos scripts do servidor do Credenciamento (atualizar.ps1,
# backend.ps1, backup.ps1 e painel-servidor.ps1). Carregar com:
#   . (Join-Path $PSScriptRoot 'comum.ps1')
#
# Mesmo padrao do License Control: backend Node em segundo plano, fronts estaticos
# (dist) servidos pelo Caddy compartilhado e inicio automatico por tarefa agendada.

# Pasta "Credenciamento" (onde ficam backend, saas-admin, saas-public, totem-public...)
$script:RepoRoot = Split-Path -Parent $PSScriptRoot
# Raiz do repositorio git (uma pasta acima de "Credenciamento")
$script:GitRoot = Split-Path -Parent $script:RepoRoot
$script:BackendRoot = Join-Path $script:RepoRoot 'backend'
$script:EnvBackend = Join-Path $script:BackendRoot '.env'
$script:Frontends = @('saas-admin', 'saas-public', 'totem-public')
$script:LogsDir = Join-Path $script:RepoRoot 'logs'
$script:BackupDir = Join-Path (Split-Path -Parent $script:GitRoot) 'backups'
$script:CaddyDir = 'C:\Projetos\caddy'
$script:CaddyConfig = 'Caddyfile.production'

function Get-EnvValor {
  param([string]$Nome)
  if (-not (Test-Path $script:EnvBackend)) {
    return ''
  }
  $linha = Select-String -Path $script:EnvBackend -Pattern "^\s*$Nome\s*=" | Select-Object -Last 1
  if (-not $linha) {
    return ''
  }
  return ($linha.Line -replace "^\s*$Nome\s*=\s*", '').Trim().Trim('"').Trim("'")
}

# Ambiente desta pasta, lido do backend\.env:
#   AMBIENTE=producao     (padrao, quando a linha nao existe) -> versao que os clientes usam
#   AMBIENTE=homologacao  -> copia separada na VPS para testar mudancas antes de lancar
#   AMBIENTE=local        -> computador de desenvolvimento: o painel sobe o backend e as
#                            3 telas no Vite (5173/5174/5175), sem Caddy e sem build
# Cada ambiente tem sua pasta, seu banco, sua porta (SERVER_PORT), sua tarefa de inicio
# automatico e seus backups, entao um nunca para ou atualiza o outro.
$script:Ambiente = (Get-EnvValor -Nome 'AMBIENTE').ToLower()
if (-not $script:Ambiente) {
  $script:Ambiente = 'producao'
}
$script:EhProducao = ($script:Ambiente -eq 'producao')
$script:EhLocal = ($script:Ambiente -eq 'local')
$script:PortasFront = [ordered]@{ 'saas-admin' = 5173; 'saas-public' = 5174; 'totem-public' = 5175 }

$portaEnv = Get-EnvValor -Nome 'SERVER_PORT'
$script:PortaBackend = if ($portaEnv -match '^\d+$') { [int]$portaEnv } else { 3002 }

if ($script:EhProducao) {
  $script:NomeTarefaInicio = 'Credenciamento-Backend'
  $script:PrefixoBackup = 'credenciamento'
  $urlPadrao = 'https://admincredenciamento.lmdsistemasdev.qzz.io'
} elseif ($script:EhLocal) {
  $script:NomeTarefaInicio = 'Credenciamento-Backend-local'
  $script:PrefixoBackup = 'credenciamento-local'
  $urlPadrao = 'http://localhost:5173'
} else {
  $script:NomeTarefaInicio = "Credenciamento-Backend-$($script:Ambiente)"
  $script:PrefixoBackup = "credenciamento-$($script:Ambiente)"
  $urlPadrao = 'https://admincredenciamento-homolog.lmdsistemasdev.qzz.io'
}
$urlEnv = Get-EnvValor -Nome 'PAINEL_URL'
$script:UrlPainel = if ($urlEnv) { $urlEnv } else { $urlPadrao }

# Na producao o "Atualizar sistema" so aceita este ramo do git, para nunca lancar
# por engano uma versao que ainda esta em teste
$script:RamoProducao = 'main'

New-Item -ItemType Directory -Force -Path $script:LogsDir | Out-Null

function Test-Administrador {
  $identidade = [Security.Principal.WindowsIdentity]::GetCurrent()
  return ([Security.Principal.WindowsPrincipal]$identidade).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
  )
}

function Get-ProcessoPorta {
  param([int]$Porta)
  $conexao = Get-NetTCPConnection -LocalPort $Porta -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1
  if (-not $conexao) {
    return $null
  }
  return Get-CimInstance Win32_Process -Filter "ProcessId = $($conexao.OwningProcess)" -ErrorAction SilentlyContinue
}

function Get-ProcessoBackend {
  return Get-ProcessoPorta -Porta $script:PortaBackend
}

function Stop-Backend {
  if ($script:EhLocal) {
    Stop-FrontsDev
  }

  $processo = Get-ProcessoBackend
  if (-not $processo) {
    Write-Host "Backend nao esta rodando na porta $($script:PortaBackend)."
    return
  }

  if ($processo.Name -ne 'node.exe') {
    throw "A porta $($script:PortaBackend) esta em uso por '$($processo.Name)' (PID $($processo.ProcessId)), nao pelo backend."
  }

  # Modo desenvolvimento (npm run dev / nodemon): encerra tambem o processo pai,
  # senao ele sobe o backend de novo
  $pai = Get-CimInstance Win32_Process -Filter "ProcessId = $($processo.ParentProcessId)" -ErrorAction SilentlyContinue
  $ids = @($processo.ProcessId)
  if ($pai -and $pai.CommandLine -match 'nodemon|npm') {
    $ids += $pai.ProcessId
  }

  Write-Host "Parando backend (PID $($ids -join ', '))..."
  try {
    Stop-Process -Id $ids -Force -ErrorAction Stop
  } catch {
    if (-not (Test-Administrador)) {
      throw 'Acesso negado ao parar o backend. Abra o PowerShell (ou o Painel do Servidor) como Administrador.'
    }
    throw
  }

  $limite = (Get-Date).AddSeconds(15)
  while ((Get-ProcessoBackend) -and (Get-Date) -lt $limite) {
    Start-Sleep -Milliseconds 500
  }
  if (Get-ProcessoBackend) {
    throw 'O backend nao parou em 15 segundos.'
  }
  # Da tempo ao Windows de liberar a DLL do Prisma
  Start-Sleep -Seconds 1
  Write-Host 'Backend parado.'
}

function Start-Backend {
  if (Get-ProcessoBackend) {
    Write-Host "Backend ja esta rodando na porta $($script:PortaBackend)."
    return
  }

  if (-not (Test-Path $script:EnvBackend)) {
    throw "Arquivo de configuracao nao encontrado ($($script:EnvBackend)). Copie backend\.env.example para backend\.env e preencha."
  }

  $clientePrisma = Join-Path $script:BackendRoot 'generated\prisma-client\index.js'
  if (-not (Test-Path (Join-Path $script:BackendRoot 'node_modules')) -or -not (Test-Path $clientePrisma)) {
    throw "Dependencias ou cliente do Prisma nao encontrados em $($script:BackendRoot). Use 'Atualizar sistema' para gerar."
  }

  $nodeExe = (Get-Command node.exe -ErrorAction Stop).Source
  $saida = Join-Path $script:LogsDir 'backend.out.log'
  $erro = Join-Path $script:LogsDir 'backend.err.log'

  Write-Host 'Subindo backend em segundo plano...'
  Start-Process -FilePath $nodeExe `
    -ArgumentList 'server.js' `
    -WorkingDirectory $script:BackendRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $saida `
    -RedirectStandardError $erro | Out-Null

  $limite = (Get-Date).AddSeconds(60)
  while (-not (Get-ProcessoBackend)) {
    if ((Get-Date) -gt $limite) {
      Write-Host "Ultimas linhas de ${erro}:"
      if (Test-Path $erro) { Get-Content $erro -Tail 20 }
      throw "Backend nao subiu na porta $($script:PortaBackend) em 60 segundos."
    }
    Start-Sleep -Seconds 1
  }

  Write-Host "Backend no ar na porta $($script:PortaBackend)."

  if ($script:EhLocal) {
    Start-FrontsDev
  }
}

# ---------- Modo local: as 3 telas rodam no Vite (npm run dev) ----------

function Get-FrontendsParados {
  return @($script:PortasFront.Keys | Where-Object {
    -not (Get-ProcessoPorta -Porta $script:PortasFront[$_])
  })
}

function Start-FrontsDev {
  foreach ($front in $script:PortasFront.Keys) {
    $porta = $script:PortasFront[$front]
    if (Get-ProcessoPorta -Porta $porta) {
      Write-Host "Tela $front ja esta rodando (http://localhost:$porta)."
      continue
    }

    $pasta = Join-Path $script:RepoRoot $front
    if (-not (Test-Path (Join-Path $pasta 'node_modules'))) {
      throw "Dependencias de $front nao instaladas. Use 'Atualizar sistema' para instalar."
    }

    $log = Join-Path $script:LogsDir "$front.log"
    Write-Host "Subindo tela $front na porta $porta..."
    Start-Process -FilePath 'cmd.exe' `
      -ArgumentList "/c npm run dev > `"$log`" 2>&1" `
      -WorkingDirectory $pasta `
      -WindowStyle Hidden | Out-Null
  }

  $limite = (Get-Date).AddSeconds(60)
  while (@(Get-FrontendsParados).Count -gt 0) {
    if ((Get-Date) -gt $limite) {
      throw "As telas nao subiram em 60 segundos: $((Get-FrontendsParados) -join ', '). Veja os logs em $($script:LogsDir)."
    }
    Start-Sleep -Seconds 1
  }
  Write-Host "Telas no ar: painel http://localhost:5173 | publico http://localhost:5174 | totem http://localhost:5175"
}

function Stop-FrontsDev {
  foreach ($front in $script:PortasFront.Keys) {
    $processo = Get-ProcessoPorta -Porta $script:PortasFront[$front]
    if (-not $processo) {
      continue
    }
    if ($processo.Name -ne 'node.exe') {
      Write-Host "Porta $($script:PortasFront[$front]) em uso por '$($processo.Name)', nao pelo Vite. Ignorando."
      continue
    }
    Write-Host "Parando tela $front..."
    # Encerra tambem o cmd/npm que abriu o Vite. O processo pai pode ja ter fechado
    # (ex.: janela fechada a mao); nesse caso o taskkill reclama e nao pode parar a atualizacao.
    $pai = Get-Process -Id $processo.ParentProcessId -ErrorAction SilentlyContinue
    $alvo = if ($pai) { $processo.ParentProcessId } else { $processo.ProcessId }
    $preferencia = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
      & taskkill.exe /PID $alvo /T /F 2>&1 | Out-Null
    } catch {
      # Ignora: o Stop-Process abaixo garante que o Vite parou.
    } finally {
      $ErrorActionPreference = $preferencia
    }
    Stop-Process -Id $processo.ProcessId -Force -ErrorAction SilentlyContinue
  }
}

# Backup do banco com pg_dump, usando o DATABASE_URL do backend\.env. Mantem os 15 mais recentes.
function Invoke-BackupBanco {
  $pgDump = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\pg_dump.exe' -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1
  if (-not $pgDump) {
    throw 'pg_dump.exe nao encontrado em C:\Program Files\PostgreSQL.'
  }

  # O Prisma usa ?schema=public, que o pg_dump nao aceita
  $url = (Get-EnvValor -Nome 'DATABASE_URL') -replace '\?.*$', ''
  if (-not $url) {
    throw 'DATABASE_URL nao encontrado no backend\.env.'
  }

  New-Item -ItemType Directory -Force -Path $script:BackupDir | Out-Null
  $destino = Join-Path $script:BackupDir ("{0}-{1}.dump" -f $script:PrefixoBackup, (Get-Date -Format 'yyyyMMdd-HHmmss'))

  Write-Host "Gerando backup em $destino ..."
  & $pgDump.FullName "--dbname=$url" -F c -f $destino
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $destino)) {
    throw "pg_dump falhou (codigo $LASTEXITCODE)."
  }

  $tamanho = [math]::Round((Get-Item $destino).Length / 1KB, 1)
  Write-Host "Backup concluido: $destino ($tamanho KB)"

  # Cache criptografado da licenca: sem ele o sistema depende de validar online ao subir
  $cacheLicenca = Join-Path $script:BackendRoot '.license-cache'
  if (Test-Path $cacheLicenca) {
    $destinoCache = Join-Path $script:BackupDir "$($script:PrefixoBackup)-license-cache"
    New-Item -ItemType Directory -Force -Path $destinoCache | Out-Null
    Copy-Item -Path (Join-Path $cacheLicenca '*') -Destination $destinoCache -Recurse -Force
    Write-Host "Cache da licenca copiado para $destinoCache"
  }

  # O filtro com a data evita que os backups de um ambiente apaguem os do outro
  Get-ChildItem $script:BackupDir -Filter "$($script:PrefixoBackup)-????????-??????.dump" |
    Sort-Object LastWriteTime -Descending |
    Select-Object -Skip 15 |
    Remove-Item -Force -ErrorAction SilentlyContinue

  return $destino
}

function Test-InicioAutomatico {
  return [bool](Get-ScheduledTask -TaskName $script:NomeTarefaInicio -ErrorAction SilentlyContinue)
}

# Tarefa agendada que sobe o backend quando o Windows liga (mesmo sem ninguem logado)
function Enable-InicioAutomatico {
  $nodeExe = (Get-Command node.exe -ErrorAction Stop).Source
  $saida = Join-Path $script:LogsDir 'backend.out.log'
  $erro = Join-Path $script:LogsDir 'backend.err.log'
  $comando = "/c `"`"$nodeExe`" server.js >> `"$saida`" 2>> `"$erro`"`""

  $acao = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument $comando -WorkingDirectory $script:BackendRoot
  $gatilho = New-ScheduledTaskTrigger -AtStartup
  $usuario = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
  $config = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable

  Register-ScheduledTask -TaskName $script:NomeTarefaInicio -Action $acao -Trigger $gatilho `
    -Principal $usuario -Settings $config -Force | Out-Null
  Write-Host 'Inicio automatico ativado: o backend sobe sozinho quando o Windows ligar.'
}

function Disable-InicioAutomatico {
  Unregister-ScheduledTask -TaskName $script:NomeTarefaInicio -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host 'Inicio automatico desativado.'
}

# Mesmo Caddy compartilhado do License Control e do P.I.G.O
function Start-Caddy {
  if ($script:EhLocal) {
    Start-FrontsDev
    return
  }
  if (Get-ProcessoPorta -Porta 443) {
    Write-Host 'O site (Caddy) ja esta rodando.'
    return
  }
  $caddyExe = Join-Path $script:CaddyDir 'caddy.exe'
  if (-not (Test-Path $caddyExe)) {
    throw "caddy.exe nao encontrado em $($script:CaddyDir)."
  }
  Write-Host 'Subindo o site (Caddy)...'
  Start-Process -FilePath $caddyExe `
    -ArgumentList "run --config $($script:CaddyConfig) --adapter caddyfile" `
    -WorkingDirectory $script:CaddyDir -WindowStyle Hidden | Out-Null
  Start-Sleep -Seconds 3
  if (Get-ProcessoPorta -Porta 443) {
    Write-Host 'Site (Caddy) no ar.'
  } else {
    throw 'O Caddy nao subiu. Verifique o arquivo de configuracao.'
  }
}

function Get-FrontendsSemBuild {
  return @($script:Frontends | Where-Object {
    -not (Test-Path (Join-Path $script:RepoRoot "$_\dist\index.html"))
  })
}
