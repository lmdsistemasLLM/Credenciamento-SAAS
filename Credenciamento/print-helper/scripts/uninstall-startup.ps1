$ErrorActionPreference = 'Stop'

$startupFolder = [Environment]::GetFolderPath('Startup')
$shortcutPath = Join-Path $startupFolder 'LMD Totem Helper.lnk'

if (Test-Path -LiteralPath $shortcutPath) {
  Remove-Item -LiteralPath $shortcutPath -Force
  Write-Host 'Inicializacao automatica do LMD Totem Helper removida.'
} else {
  Write-Host 'A inicializacao automatica nao estava instalada.'
}

