$ErrorActionPreference = 'Stop'

$helperRoot = Split-Path -Parent $PSScriptRoot
$distDir = Join-Path $helperRoot 'dist'
$installerDir = Join-Path $helperRoot 'installer'
$adminDownloads = Join-Path (Split-Path -Parent $helperRoot) 'saas-admin\public\downloads'
$setupExe = Join-Path $distDir 'LMD-Printer-Helper-Setup.exe'

New-Item -ItemType Directory -Path $distDir -Force | Out-Null
New-Item -ItemType Directory -Path $adminDownloads -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $distDir 'LMDPrinterHelper.exe') -Destination $setupExe -Force
Copy-Item -LiteralPath $setupExe -Destination (Join-Path $adminDownloads 'LMD-Printer-Helper-Setup.exe') -Force
Write-Host "Instalador criado em: $setupExe"
