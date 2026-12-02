$ErrorActionPreference = 'Stop'

$helperRoot = Split-Path -Parent $PSScriptRoot
$distDir = Join-Path $helperRoot 'dist'
$blobFile = Join-Path $distDir 'sea-prep.blob'
$exeFile = Join-Path $distDir 'LMDPrinterHelper.exe'
$nodeExe = (Get-Command node.exe -ErrorAction Stop).Source

New-Item -ItemType Directory -Path $distDir -Force | Out-Null
Push-Location $helperRoot
try {
  $ErrorActionPreference = 'Continue'
  & $nodeExe --experimental-sea-config sea-config.json
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o blob SEA.' }
  Copy-Item -LiteralPath $nodeExe -Destination $exeFile -Force
  & (Join-Path $helperRoot 'node_modules\.bin\postject.cmd') $exeFile NODE_SEA_BLOB $blobFile --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2 --overwrite
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao injetar o Helper no executavel.' }
  $bytes = [System.IO.File]::ReadAllBytes($exeFile)
  $peOffset = [BitConverter]::ToInt32($bytes, 0x3c)
  $subsystemOffset = $peOffset + 24 + 68
  $subsystem = [BitConverter]::GetBytes([UInt16]2)
  $bytes[$subsystemOffset] = $subsystem[0]
  $bytes[$subsystemOffset + 1] = $subsystem[1]
  [System.IO.File]::WriteAllBytes($exeFile, $bytes)
  $ErrorActionPreference = 'Stop'
} finally {
  Pop-Location
}

Write-Host "Executavel criado em: $exeFile"
