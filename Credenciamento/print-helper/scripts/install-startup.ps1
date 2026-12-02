$ErrorActionPreference = 'Stop'

$helperRoot = Split-Path -Parent $PSScriptRoot
$startScript = Join-Path $PSScriptRoot 'start-hidden.ps1'
$startupFolder = [Environment]::GetFolderPath('Startup')
$shortcutPath = Join-Path $startupFolder 'LMD Totem Helper.lnk'
$powershell = (Get-Command powershell.exe -ErrorAction Stop).Source

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $powershell
$shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$startScript`""
$shortcut.WorkingDirectory = $helperRoot
$shortcut.Description = 'Servico local de impressao do Credenciamento SaaS'
$shortcut.WindowStyle = 7
$shortcut.Save()

Write-Host "Inicializacao automatica instalada em: $shortcutPath"
Write-Host 'Execute npm start agora ou entre novamente no Windows para iniciar o Helper.'

