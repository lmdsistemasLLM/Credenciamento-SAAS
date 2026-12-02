$ErrorActionPreference = 'Stop'

$helperRoot = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node.exe -ErrorAction Stop).Source
$server = Join-Path $helperRoot 'server.js'

Start-Process `
  -FilePath $node `
  -ArgumentList @($server) `
  -WorkingDirectory $helperRoot `
  -WindowStyle Hidden

