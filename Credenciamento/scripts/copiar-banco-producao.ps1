# Copia o banco da PRODUCAO para o banco da HOMOLOGACAO, para testar com dados reais.
# So roda numa pasta com AMBIENTE=homologacao (ou outro diferente de producao) no backend\.env.
# A producao nao e alterada: o script so LE um backup dela (.dump) e restaura no banco de testes.
#
# Uso (PowerShell como Administrador, na pasta Credenciamento da HOMOLOGACAO):
#   powershell -ExecutionPolicy Bypass -File .\scripts\copiar-banco-producao.ps1
#   powershell -ExecutionPolicy Bypass -File .\scripts\copiar-banco-producao.ps1 -Arquivo C:\Projetos\backups\credenciamento-20261203-120000.dump
#
# Sem -Arquivo, usa o backup mais recente da producao em C:\Projetos\backups. Para copiar os
# dados de agora, clique antes em "Fazer backup do banco" no Painel do Servidor da producao.

param(
  [string]$Arquivo
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot 'comum.ps1')

$backendParado = $false
try {
  if ($EhProducao) {
    throw 'Esta pasta e a PRODUCAO (AMBIENTE vazio ou producao no backend\.env). Rode este script na pasta da homologacao.'
  }

  $url = (Get-EnvValor -Nome 'DATABASE_URL') -replace '\?.*$', ''
  if (-not $url) {
    throw 'DATABASE_URL nao encontrado no backend\.env.'
  }
  $nomeBanco = ($url -split '/')[-1]
  # Trava de seguranca: o banco de destino precisa ter "homolog" ou "teste" no nome,
  # para nunca apagar o banco da producao por um .env copiado sem ajustar
  if ($nomeBanco -notmatch 'homolog|teste') {
    throw "O banco '$nomeBanco' do backend\.env nao parece ser de testes. Use um nome com 'homolog' (ex.: credenciamento_homolog)."
  }

  if (-not $Arquivo) {
    $ultimo = Get-ChildItem $BackupDir -Filter 'credenciamento-????????-??????.dump' -ErrorAction SilentlyContinue |
      Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $ultimo) {
      throw "Nenhum backup da producao em $BackupDir. Clique em 'Fazer backup do banco' no painel da producao."
    }
    $Arquivo = $ultimo.FullName
  }
  if (-not (Test-Path $Arquivo)) {
    throw "Arquivo nao encontrado: $Arquivo"
  }

  $pgRestore = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\pg_restore.exe' -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1
  if (-not $pgRestore) {
    throw 'pg_restore.exe nao encontrado em C:\Program Files\PostgreSQL.'
  }

  Write-Host "Copiando $Arquivo"
  Write-Host "  para o banco '$nomeBanco' ($Ambiente). O conteudo atual desse banco sera substituido."

  Stop-Backend
  $backendParado = $true

  & $pgRestore.FullName "--dbname=$url" --clean --if-exists --no-owner --no-privileges $Arquivo
  if ($LASTEXITCODE -ne 0) {
    throw "pg_restore terminou com codigo $LASTEXITCODE. Veja as mensagens acima."
  }

  # Aplica as migrations que existem so na versao em teste
  Push-Location $BackendRoot
  try {
    npx prisma migrate deploy
    if ($LASTEXITCODE -ne 0) {
      throw "prisma migrate deploy falhou (codigo $LASTEXITCODE)."
    }
  } finally {
    Pop-Location
  }

  Write-Host 'Banco copiado.' -ForegroundColor Green
} catch {
  Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
  $falhou = $true
} finally {
  if ($backendParado) {
    try {
      Start-Backend
    } catch {
      Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
      $falhou = $true
    }
  }
}

if (Get-Variable -Name falhou -ValueOnly -ErrorAction SilentlyContinue) {
  exit 1
}
