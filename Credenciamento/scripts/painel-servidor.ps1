# Painel do Servidor do Credenciamento: janela para iniciar, parar, atualizar e fazer
# backup sem digitar comandos. Abra pelo atalho "Painel do Servidor.cmd" na pasta do projeto.

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot 'comum.ps1')

# Precisa de Administrador para parar o backend e configurar o inicio automatico
if (-not (Test-Administrador)) {
  try {
    Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList @(
      '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', "`"$PSCommandPath`""
    )
  } catch {
    # Permissao de Administrador recusada: nada a fazer
  }
  exit
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

# A janela roda sem console: qualquer erro inesperado aparece numa caixa de mensagem
trap {
  [System.Windows.Forms.MessageBox]::Show(
    "Erro no Painel do Servidor:`n`n$($_.Exception.Message)", 'Painel do Servidor', 'OK', 'Error'
  ) | Out-Null
  exit 1
}

$corVerde = [System.Drawing.Color]::FromArgb(4, 120, 87)
$corVermelha = [System.Drawing.Color]::FromArgb(185, 28, 28)
$corAmarela = [System.Drawing.Color]::FromArgb(180, 83, 9)
$corCinza = [System.Drawing.Color]::FromArgb(107, 114, 128)
$corAzul = [System.Drawing.Color]::FromArgb(37, 99, 235)
$fonte = New-Object System.Drawing.Font('Segoe UI', 10)
$fonteNegrito = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Bold)
$fonteTitulo = New-Object System.Drawing.Font('Segoe UI', 16, [System.Drawing.FontStyle]::Bold)

$script:processoAcao = $null
$script:tituloAcao = ''
$script:arquivosLog = @()
$script:posicoesLog = @{}
$script:ticks = 0
$codificacaoConsole = [System.Text.Encoding]::GetEncoding(
  [System.Globalization.CultureInfo]::CurrentCulture.TextInfo.OEMCodePage
)

# ---------- Janela ----------
$form = New-Object System.Windows.Forms.Form
$nomeAmbiente = if ($EhProducao) { 'PRODUÇÃO' } elseif ($EhLocal) { 'LOCAL (TESTES)' } else { $Ambiente.ToUpper() }
$form.Text = "Painel do Servidor - Credenciamento ($nomeAmbiente)"
$form.Size = New-Object System.Drawing.Size(940, 720)
$form.MinimumSize = New-Object System.Drawing.Size(940, 720)
$form.StartPosition = 'CenterScreen'
$form.BackColor = [System.Drawing.Color]::FromArgb(245, 247, 251)
$form.Font = $fonte

$titulo = New-Object System.Windows.Forms.Label
$titulo.Text = 'Painel do Servidor'
$titulo.Font = $fonteTitulo
$titulo.Location = New-Object System.Drawing.Point(20, 15)
$titulo.AutoSize = $true
$form.Controls.Add($titulo)

# Etiqueta grande com o ambiente, para nao confundir a janela da producao com a de testes
$seloAmbiente = New-Object System.Windows.Forms.Label
$seloAmbiente.Text = " $nomeAmbiente "
$seloAmbiente.Font = $fonteNegrito
$seloAmbiente.ForeColor = [System.Drawing.Color]::White
$seloAmbiente.BackColor = if ($EhProducao) { $corVermelha } else { $corAzul }
$seloAmbiente.Location = New-Object System.Drawing.Point(250, 22)
$seloAmbiente.AutoSize = $true
$form.Controls.Add($seloAmbiente)

$subtitulo = New-Object System.Windows.Forms.Label
$subtitulo.Text = "Credenciamento  -  $RepoRoot  -  porta $PortaBackend"
$subtitulo.ForeColor = $corCinza
$subtitulo.Location = New-Object System.Drawing.Point(22, 52)
$subtitulo.AutoSize = $true
$form.Controls.Add($subtitulo)

# ---------- Status ----------
$grupoStatus = New-Object System.Windows.Forms.GroupBox
$grupoStatus.Text = 'Status'
$grupoStatus.Font = $fonteNegrito
$grupoStatus.Location = New-Object System.Drawing.Point(20, 85)
$grupoStatus.Size = New-Object System.Drawing.Size(885, 175)
$form.Controls.Add($grupoStatus)

function New-LinhaStatus {
  param([string]$Rotulo, [int]$Y)
  $rotuloLabel = New-Object System.Windows.Forms.Label
  $rotuloLabel.Text = $Rotulo
  $rotuloLabel.Font = $fonte
  $rotuloLabel.ForeColor = $corCinza
  $rotuloLabel.Location = New-Object System.Drawing.Point(15, $Y)
  $rotuloLabel.Size = New-Object System.Drawing.Size(190, 22)
  $grupoStatus.Controls.Add($rotuloLabel)

  $valor = New-Object System.Windows.Forms.Label
  $valor.Font = $fonteNegrito
  $valor.Location = New-Object System.Drawing.Point(205, $Y)
  $valor.Size = New-Object System.Drawing.Size(665, 22)
  $valor.AutoEllipsis = $true
  $grupoStatus.Controls.Add($valor)
  return $valor
}

$lblBackend = New-LinhaStatus -Rotulo 'Sistema (backend)' -Y 28
$rotuloSite = if ($EhLocal) { 'Telas (Vite)' } else { 'Site (Caddy)' }
$lblSite = New-LinhaStatus -Rotulo $rotuloSite -Y 52
$lblFronts = New-LinhaStatus -Rotulo 'Fronts (admin/público/totem)' -Y 76
$lblInicio = New-LinhaStatus -Rotulo 'Iniciar com o Windows' -Y 100
$lblVersao = New-LinhaStatus -Rotulo 'Versão instalada' -Y 124
$lblAtualizacoes = New-LinhaStatus -Rotulo 'Atualizações' -Y 148
$grupoStatus.Height = 180

# ---------- Botoes ----------
function New-Botao {
  param([string]$Texto, [int]$X, [int]$Y, [int]$Largura = 205, [switch]$Destaque)
  $botao = New-Object System.Windows.Forms.Button
  $botao.Text = $Texto
  $botao.Location = New-Object System.Drawing.Point($X, $Y)
  $botao.Size = New-Object System.Drawing.Size($Largura, 40)
  $botao.FlatStyle = 'Flat'
  $botao.Cursor = [System.Windows.Forms.Cursors]::Hand
  if ($Destaque) {
    $botao.BackColor = $corAzul
    $botao.ForeColor = [System.Drawing.Color]::White
    $botao.FlatAppearance.BorderSize = 0
    $botao.Font = $fonteNegrito
  } else {
    $botao.BackColor = [System.Drawing.Color]::White
    $botao.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(209, 213, 219)
  }
  $form.Controls.Add($botao)
  return $botao
}

$btnIniciar = New-Botao -Texto 'Iniciar sistema' -X 20 -Y 275
$btnParar = New-Botao -Texto 'Parar sistema' -X 245 -Y 275
$btnReiniciar = New-Botao -Texto 'Reiniciar sistema' -X 470 -Y 275
$textoSite = if ($EhLocal) { 'Iniciar telas' } else { 'Iniciar site (Caddy)' }
$btnIniciarSite = New-Botao -Texto $textoSite -X 695 -Y 275 -Largura 210

$btnAtualizar = New-Botao -Texto 'Atualizar sistema' -X 20 -Y 325 -Destaque
$btnVerificar = New-Botao -Texto 'Verificar atualizações' -X 245 -Y 325
$btnBackup = New-Botao -Texto 'Fazer backup do banco' -X 470 -Y 325
$btnInicio = New-Botao -Texto 'Iniciar com o Windows' -X 695 -Y 325 -Largura 210

$btnAbrirPainel = New-Botao -Texto 'Abrir painel no navegador' -X 20 -Y 375
$btnLogs = New-Botao -Texto 'Pasta de logs' -X 245 -Y 375
$btnBackups = New-Botao -Texto 'Pasta de backups' -X 470 -Y 375
$btnEnv = New-Botao -Texto 'Editar configuração (.env)' -X 695 -Y 375 -Largura 210

$botoesAcao = @($btnIniciar, $btnParar, $btnReiniciar, $btnIniciarSite, $btnAtualizar, $btnVerificar, $btnBackup, $btnInicio)

# ---------- Saida ----------
$lblAcao = New-Object System.Windows.Forms.Label
$lblAcao.Text = 'Pronto.'
$lblAcao.Font = $fonteNegrito
$lblAcao.ForeColor = $corCinza
$lblAcao.Location = New-Object System.Drawing.Point(20, 428)
$lblAcao.Size = New-Object System.Drawing.Size(885, 22)
$form.Controls.Add($lblAcao)

$txtSaida = New-Object System.Windows.Forms.TextBox
$txtSaida.Multiline = $true
$txtSaida.ReadOnly = $true
$txtSaida.ScrollBars = 'Vertical'
$txtSaida.WordWrap = $true
$txtSaida.BackColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$txtSaida.ForeColor = [System.Drawing.Color]::FromArgb(226, 232, 240)
$txtSaida.Font = New-Object System.Drawing.Font('Consolas', 9)
$txtSaida.Location = New-Object System.Drawing.Point(20, 455)
$txtSaida.Size = New-Object System.Drawing.Size(885, 205)
$txtSaida.Anchor = 'Top, Bottom, Left, Right'
$form.Controls.Add($txtSaida)

function Add-Saida {
  param([string]$Texto)
  if (-not $Texto) { return }
  $txtSaida.AppendText(($Texto -replace "`r?`n", "`r`n"))
}

# ---------- Status ----------
function Set-Status {
  param($Label, [string]$Texto, $Cor)
  $Label.Text = $Texto
  $Label.ForeColor = $Cor
}

function Update-Status {
  $backend = Get-ProcessoBackend
  if ($backend) {
    $modo = if ("$($backend.CommandLine)" -match 'nodemon') { 'modo desenvolvimento' } else { 'produção' }
    Set-Status $lblBackend "Rodando - PID $($backend.ProcessId) ($modo)" $corVerde
  } else {
    Set-Status $lblBackend 'Parado' $corVermelha
  }

  if ($EhLocal) {
    # @() garante um array: com StrictMode, um resultado vazio vira $null e nao tem .Count
    $parados = @(Get-FrontendsParados)
    $telasNoAr = ($parados.Count -eq 0)
    if ($telasNoAr) {
      Set-Status $lblSite 'Rodando nas portas 5173, 5174 e 5175' $corVerde
    } elseif ($parados.Count -lt 3) {
      Set-Status $lblSite "Paradas: $($parados -join ', ')" $corAmarela
    } else {
      Set-Status $lblSite 'Paradas' $corVermelha
    }
    Set-Status $lblFronts 'Painel :5173  |  Público :5174  |  Totem :5175' $corCinza
  } else {
    $telasNoAr = [bool](Get-ProcessoPorta -Porta 443)
    if ($telasNoAr) {
      Set-Status $lblSite 'Rodando (portas 80/443)' $corVerde
    } else {
      Set-Status $lblSite 'Parado' $corVermelha
    }

    # @() garante um array: com StrictMode, um resultado vazio vira $null e nao tem .Count
    $semBuild = @(Get-FrontendsSemBuild)
    if ($semBuild.Count -eq 0) {
      Set-Status $lblFronts 'Build gerado (dist) nos 3 fronts' $corVerde
    } else {
      Set-Status $lblFronts "Sem build: $($semBuild -join ', ') - clique em 'Atualizar sistema'" $corAmarela
    }
  }

  if ($EhLocal) {
    Set-Status $lblInicio 'Não usado no modo local' $corCinza
  } elseif (Test-InicioAutomatico) {
    Set-Status $lblInicio 'Ativado' $corVerde
    $btnInicio.Text = 'Não iniciar com o Windows'
  } else {
    Set-Status $lblInicio 'Desativado' $corAmarela
    $btnInicio.Text = 'Iniciar com o Windows'
  }

  $ocupado = $script:processoAcao -and -not $script:processoAcao.HasExited
  foreach ($botao in $botoesAcao) { $botao.Enabled = -not $ocupado }
  if (-not $ocupado) {
    $btnIniciar.Enabled = -not $backend
    $btnParar.Enabled = [bool]$backend
    $btnIniciarSite.Enabled = -not $telasNoAr
  }
}

function Update-Versao {
  # git escreve avisos no stderr; nao pode virar erro fatal na janela
  $ErrorActionPreference = 'Continue'
  Push-Location $RepoRoot
  try {
    $ramo = (git rev-parse --abbrev-ref HEAD 2>$null)
    $commit = (git log -1 --format='%h - %s (%cr)' 2>$null)
    $lblVersao.Text = "$ramo  |  $commit"
    $lblVersao.ForeColor = [System.Drawing.Color]::Black

    $pendentes = (git rev-list --count 'HEAD..@{u}' 2>$null)
    if ($LASTEXITCODE -eq 0 -and [int]$pendentes -gt 0) {
      Set-Status $lblAtualizacoes "$pendentes atualização(ões) disponível(is) - clique em 'Atualizar sistema'" $corAzul
    } elseif ($LASTEXITCODE -eq 0) {
      Set-Status $lblAtualizacoes "Em dia (use 'Verificar atualizações' para consultar o GitHub)" $corVerde
    } else {
      Set-Status $lblAtualizacoes 'Não foi possível verificar' $corAmarela
    }
  } catch {
    $lblVersao.Text = 'Não foi possível ler a versão'
  } finally {
    Pop-Location
  }
}

# ---------- Execucao das acoes (em processo separado, sem travar a janela) ----------
function Start-Acao {
  param([string]$Titulo, [string]$Script, [string[]]$Argumentos = @())

  if ($script:processoAcao -and -not $script:processoAcao.HasExited) {
    [System.Windows.Forms.MessageBox]::Show('Aguarde a ação atual terminar.', 'Painel do Servidor') | Out-Null
    return
  }

  $saida = Join-Path $LogsDir 'painel-acao.out.log'
  $erro = Join-Path $LogsDir 'painel-acao.err.log'
  Remove-Item $saida, $erro -Force -ErrorAction SilentlyContinue
  $script:arquivosLog = @($saida, $erro)
  $script:posicoesLog = @{ $saida = 0L; $erro = 0L }

  $txtSaida.Clear()
  Add-Saida "=== $Titulo - $(Get-Date -Format 'dd/MM/yyyy HH:mm:ss') ===`n"
  $script:tituloAcao = $Titulo
  Set-Status $lblAcao "Executando: $Titulo..." $corAzul

  $argumentosProcesso = @(
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$(Join-Path $PSScriptRoot $Script)`""
  ) + $Argumentos
  $script:processoAcao = Start-Process -FilePath 'powershell.exe' -ArgumentList $argumentosProcesso `
    -WorkingDirectory $RepoRoot -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $saida -RedirectStandardError $erro
  # Guarda o handle: sem isso o ExitCode do Start-Process volta vazio
  $null = $script:processoAcao.Handle

  Update-Status
}

function Read-NovaSaida {
  foreach ($arquivo in $script:arquivosLog) {
    if (-not (Test-Path $arquivo)) { continue }
    $stream = [System.IO.File]::Open($arquivo, 'Open', 'Read', 'ReadWrite')
    try {
      if ($stream.Length -le $script:posicoesLog[$arquivo]) { continue }
      $null = $stream.Seek($script:posicoesLog[$arquivo], 'Begin')
      $leitor = New-Object System.IO.StreamReader($stream, $codificacaoConsole)
      Add-Saida $leitor.ReadToEnd()
      $script:posicoesLog[$arquivo] = $stream.Length
    } finally {
      $stream.Dispose()
    }
  }
}

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 700
$timer.Add_Tick({
  try {
    Read-NovaSaida
    if ($script:processoAcao -and $script:processoAcao.HasExited) {
      Read-NovaSaida
      if ($script:processoAcao.ExitCode -eq 0) {
        Set-Status $lblAcao "Concluído: $($script:tituloAcao)" $corVerde
      } else {
        Set-Status $lblAcao "Terminou com erro: $($script:tituloAcao) (veja as mensagens abaixo)" $corVermelha
      }
      $script:processoAcao = $null
      Update-Versao
      Update-Status
    }
    $script:ticks++
    if ($script:ticks % 7 -eq 0) { Update-Status }
  } catch {
    Set-Status $lblAcao "Erro no painel: $($_.Exception.Message)" $corVermelha
  }
})

# ---------- Eventos ----------
function Confirm-Acao {
  param([string]$Mensagem)
  return [System.Windows.Forms.MessageBox]::Show(
    $Mensagem, 'Painel do Servidor', 'YesNo', 'Question'
  ) -eq 'Yes'
}

$btnIniciar.Add_Click({ Start-Acao -Titulo 'Iniciar sistema' -Script 'backend.ps1' -Argumentos @('-Acao', 'iniciar') })
$btnParar.Add_Click({
  if (Confirm-Acao 'Parar o sistema? O painel e as integrações ficarão fora do ar até iniciar de novo.') {
    Start-Acao -Titulo 'Parar sistema' -Script 'backend.ps1' -Argumentos @('-Acao', 'parar')
  }
})
$btnReiniciar.Add_Click({ Start-Acao -Titulo 'Reiniciar sistema' -Script 'backend.ps1' -Argumentos @('-Acao', 'reiniciar') })
$btnIniciarSite.Add_Click({ Start-Acao -Titulo $textoSite -Script 'backend.ps1' -Argumentos @('-Acao', 'iniciar-site') })
$btnAtualizar.Add_Click({
  if (Confirm-Acao "Atualizar o sistema agora?`n`nSerá feito um backup do banco e o sistema ficará fora do ar por alguns minutos.") {
    Start-Acao -Titulo 'Atualizar sistema' -Script 'atualizar.ps1'
  }
})
$btnVerificar.Add_Click({ Start-Acao -Titulo 'Verificar atualizações' -Script 'backend.ps1' -Argumentos @('-Acao', 'verificar-atualizacoes') })
$btnBackup.Add_Click({ Start-Acao -Titulo 'Backup do banco' -Script 'backup.ps1' })
$btnInicio.Add_Click({
  if (Test-InicioAutomatico) {
    Start-Acao -Titulo 'Desativar início automático' -Script 'backend.ps1' -Argumentos @('-Acao', 'inicio-automatico-desligar')
  } else {
    Start-Acao -Titulo 'Ativar início automático' -Script 'backend.ps1' -Argumentos @('-Acao', 'inicio-automatico-ligar')
  }
})
if ($EhLocal) {
  $btnInicio.Visible = $false
  $btnBackup.Visible = $false
}

$btnAbrirPainel.Add_Click({ Start-Process $UrlPainel })
$btnLogs.Add_Click({ Start-Process 'explorer.exe' $LogsDir })
$btnBackups.Add_Click({
  New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
  Start-Process 'explorer.exe' $BackupDir
})
$btnEnv.Add_Click({
  [System.Windows.Forms.MessageBox]::Show(
    "Depois de salvar o .env, clique em 'Reiniciar sistema' para aplicar.",
    'Painel do Servidor'
  ) | Out-Null
  Start-Process 'notepad.exe' $EnvBackend
})

$form.Add_Shown({
  Update-Versao
  Update-Status
  $timer.Start()
})
$form.Add_FormClosing({ $timer.Stop() })

[System.Windows.Forms.Application]::Run($form)
