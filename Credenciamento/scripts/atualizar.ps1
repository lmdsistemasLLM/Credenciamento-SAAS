# Atualiza o Credenciamento na VPS:
#   1. git pull
#   2. dependencias do backend
#   3. build dos 3 fronts (saas-admin, saas-public, totem-public -> dist, servidos pelo Caddy)
#   4. backup do banco
#   5. para o backend (porta do SERVER_PORT, 3002 na producao) -> prisma migrate deploy + generate
#   6. sobe o backend de novo em segundo plano
#
# Os fronts sao gerados antes de parar o backend, para o sistema ficar menos tempo fora do ar.
#
# Atualiza somente o ambiente desta pasta (AMBIENTE no backend\.env): rodar na pasta de
# homologacao nao mexe na producao, e vice-versa. Na producao, so aceita o ramo main.
#
# Uso (PowerShell como Administrador, na pasta Credenciamento):
#   powershell -ExecutionPolicy Bypass -File .\scripts\atualizar.ps1
# Ou pelo Painel do Servidor (botao "Atualizar sistema").
#
# Opcoes:
#   -SemPull      nao executa git pull (usa o codigo que ja esta na pasta)
#   -SemFrontend  nao gera o build dos fronts
#   -SemBackup    nao faz o backup do banco antes de atualizar

param(
  [switch]$SemPull,
  [switch]$SemFrontend,
  [switch]$SemBackup
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot 'comum.ps1')

function Write-Etapa {
  param([string]$Texto)
  Write-Host ''
  Write-Host "==> $Texto" -ForegroundColor Cyan
}

# Executa um comando externo e para o script se ele falhar
function Invoke-Comando {
  param(
    [Parameter(Mandatory = $true)][string]$Descricao,
    [Parameter(Mandatory = $true)][scriptblock]$Comando
  )

  & $Comando
  if ($LASTEXITCODE -ne 0) {
    throw "Falha em: $Descricao (codigo $LASTEXITCODE)"
  }
}

if (-not (Test-Administrador)) {
  Write-Host 'Aviso: este PowerShell nao esta como Administrador. Se o backend foi iniciado como Administrador, ele nao podera ser parado.' -ForegroundColor Yellow
}

Write-Host "Ambiente: $Ambiente  |  pasta: $RepoRoot  |  porta: $PortaBackend" -ForegroundColor Cyan

$backendParado = $false
try {
  if (-not $SemPull) {
    Write-Etapa 'Baixando atualizacoes (git pull)'
    Push-Location $GitRoot
    try {
      $ramoAtual = (git rev-parse --abbrev-ref HEAD).Trim()
      if ($EhProducao -and $ramoAtual -ne $RamoProducao) {
        throw "A pasta de producao esta no ramo '$ramoAtual', mas so pode ser atualizada pelo ramo '$RamoProducao'. Rode 'git checkout $RamoProducao' nesta pasta antes de atualizar."
      }
      $alteracoes = git status --porcelain --untracked-files=no
      if ($alteracoes) {
        Write-Host $alteracoes
        throw 'Existem arquivos alterados na pasta. Salve-os (git stash ou commit) antes de atualizar.'
      }
      Invoke-Comando 'git pull' { git pull --ff-only }
    } finally {
      Pop-Location
    }
  }

  Write-Etapa 'Instalando dependencias do backend'
  Push-Location $BackendRoot
  try {
    Invoke-Comando 'npm install (backend)' { npm install }
  } finally {
    Pop-Location
  }

  if (-not $SemFrontend) {
    # Fora da producao, os links que o painel gera (pagina do evento e totem) precisam apontar
    # para os sites de teste. O arquivo .local sobrepoe o .env.production e nao vai para o git.
    if (-not $EhProducao -and -not $EhLocal) {
      $envAdminLocal = Join-Path $RepoRoot 'saas-admin\.env.production.local'
      if (-not (Test-Path $envAdminLocal)) {
        Write-Etapa 'Criando saas-admin\.env.production.local com os enderecos de homologacao'
        @(
          'VITE_ADMIN_PUBLIC_URL=https://admincredenciamento-homolog.lmdsistemasdev.qzz.io'
          'VITE_EVENT_PUBLIC_URL=https://credenciamento-homolog.lmdsistemasdev.qzz.io'
          'VITE_TOTEM_PUBLIC_URL=https://totemcredenciamento-homolog.lmdsistemasdev.qzz.io'
        ) | Set-Content -Path $envAdminLocal -Encoding ASCII
      }
    }

    foreach ($front in $Frontends) {
      Write-Etapa "Preparando o front $front"
      Push-Location (Join-Path $RepoRoot $front)
      try {
        Invoke-Comando "npm install ($front)" { npm install }
        # No modo local as telas rodam no Vite (npm run dev) e nao precisam de build
        if (-not $EhLocal) {
          Invoke-Comando "build ($front)" { npm run build }
        }
      } finally {
        Pop-Location
      }
    }
  }

  if (-not $SemBackup -and -not $EhLocal) {
    Write-Etapa 'Backup do banco'
    try {
      Invoke-BackupBanco | Out-Null
    } catch {
      Write-Host "Aviso: backup nao realizado ($($_.Exception.Message)). Continuando a atualizacao." -ForegroundColor Yellow
    }
  }

  Write-Etapa 'Parando backend'
  Stop-Backend
  $backendParado = $true

  Push-Location $BackendRoot
  try {
    Write-Etapa 'Atualizando banco (prisma migrate deploy)'
    Invoke-Comando 'prisma migrate deploy' { npx prisma migrate deploy }

    Write-Etapa 'Gerando cliente do Prisma'
    Invoke-Comando 'prisma generate' { npx prisma generate }
  } finally {
    Pop-Location
  }
} catch {
  Write-Host ''
  Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
  $falhou = $true
} finally {
  # Mesmo com erro, o backend volta a subir (com o codigo que estiver na pasta)
  if ($backendParado) {
    Write-Etapa 'Subindo backend'
    try {
      Start-Backend
    } catch {
      Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
      $falhou = $true
    }
  }
}

Write-Host ''
if (Get-Variable -Name falhou -ValueOnly -ErrorAction SilentlyContinue) {
  Write-Host 'Atualizacao terminou com erro. Veja as mensagens acima.' -ForegroundColor Red
  exit 1
}

Write-Host 'Atualizacao concluida. Abra o painel e aperte Ctrl+F5.' -ForegroundColor Green
