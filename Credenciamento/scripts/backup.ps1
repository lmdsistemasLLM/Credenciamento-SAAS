# Backup do banco do Credenciamento (pg_dump), guardado em C:\Projetos\backups.
# Uso: powershell -ExecutionPolicy Bypass -File .\scripts\backup.ps1

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot 'comum.ps1')

try {
  Invoke-BackupBanco | Out-Null
} catch {
  Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
