$ports = @(3002, 5173, 5174, 5175)
$rulePrefix = 'Credenciamento Dev '

foreach ($port in $ports) {
  $displayName = "$rulePrefix$port"
  $existingRule = Get-NetFirewallRule -DisplayName $displayName -ErrorAction SilentlyContinue

  if ($existingRule) {
    Write-Output "Regra ja existe: $displayName"
    continue
  }

  try {
    New-NetFirewallRule `
      -DisplayName $displayName `
      -Direction Inbound `
      -Action Allow `
      -Protocol TCP `
      -LocalPort $port `
      -Profile Private `
      -ErrorAction Stop | Out-Null

    Write-Output "Regra criada: $displayName"
  } catch {
    Write-Output "Falha ao criar regra: $displayName"
    Write-Output "Execute este script em um PowerShell aberto como Administrador."
    Write-Output $_.Exception.Message
  }
}
