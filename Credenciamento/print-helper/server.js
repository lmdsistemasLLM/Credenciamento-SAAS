const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const packagedRuntime = Boolean(process.pkg) || /^(LMD.*Printer.*Helper.*|uninstall)\.exe$/i.test(path.basename(process.execPath));
const runtimeRoot = packagedRuntime ? path.dirname(process.execPath) : __dirname;
const envFile = packagedRuntime ? path.join(runtimeRoot, 'config', '.env') : path.join(runtimeRoot, '.env');
if (fsSync.existsSync(envFile)) {
  for (const line of fsSync.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}

const execFileAsync = promisify(execFile);
const HOST = '127.0.0.1';
const PORT = Number(process.env.LMD_HELPER_PORT || 3210);
const VERSION = '1.7.4';
const MAX_BODY_BYTES = 10 * 1024 * 1024;
const DEFAULT_ALLOWED_ORIGINS = 'https://admincredenciamento.lmdsistemasdev.qzz.io,https://credenciamento.lmdsistemasdev.qzz.io,https://totemcredenciamento.lmdsistemasdev.qzz.io,http://localhost:5173,http://localhost:5174,http://localhost:5175,http://127.0.0.1:5173,http://127.0.0.1:5174,http://127.0.0.1:5175';
const allowedOrigins = new Set(String(process.env.LMD_ALLOWED_ORIGINS || DEFAULT_ALLOWED_ORIGINS).split(',').map((value) => value.trim()).filter(Boolean));
// A pagina de status do proprio Helper (http://127.0.0.1:3210/) tambem precisa chamar a API.
allowedOrigins.add(`http://${HOST}:${PORT}`);
allowedOrigins.add(`http://localhost:${PORT}`);
const SUPPORTED_LANGUAGES = new Set(['TSPL', 'ZPL', 'EPL', 'ESC/POS', 'DRIVER']);
const DEFAULT_ENV = `LMD_HELPER_PORT=3210\r\nLMD_ALLOWED_ORIGINS=${DEFAULT_ALLOWED_ORIGINS}\r\n`;
const LOG_DIR = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'LMD', 'PrinterHelper', 'logs');

function writeRuntimeLog(event, details = {}) {
  if (!packagedRuntime) return;
  try {
    fsSync.mkdirSync(LOG_DIR, { recursive: true });
    fsSync.appendFileSync(path.join(LOG_DIR, 'helper.log'), `${JSON.stringify({
      timestamp: new Date().toISOString(),
      event,
      executablePath: process.execPath,
      workingDirectory: process.cwd(),
      version: VERSION,
      port: PORT,
      pid: process.pid,
      ...details
    })}\r\n`, 'utf8');
  } catch {
    // O Helper nao deve deixar de iniciar se o log estiver temporariamente indisponivel.
  }
}

// Contadores mostrados na pagina de status e no icone da bandeja.
// Ultima etiqueta desenhada pelo robo, mostrada na pagina de status para conferir.
let lastLabelImage = null;

const printActivity = { startedAt: new Date().toISOString(), printed: 0, failed: 0, last: null };

function recordPrintActivity(success, info = {}) {
  if (success) printActivity.printed += 1;
  else printActivity.failed += 1;
  printActivity.last = {
    at: new Date().toISOString(),
    success,
    printer: info.printer || null,
    message: info.message || null
  };
}

function createPrintError(code, message, details = {}) {
  return Object.assign(new Error(message), { code, details });
}

function buildRuntimeStatus(req) {
  const origin = String(req.headers.origin || '').trim();
  return {
    status: 'online',
    success: true,
    name: 'LMD Totem Helper',
    version: VERSION,
    cors: true,
    privateNetwork: true,
    localNetworkAccess: true,
    host: HOST,
    port: PORT,
    origin: origin || null,
    originAllowed: !origin || allowedOrigins.has(origin),
    activity: printActivity,
    capabilities: {
      rawPassThrough: true,
      freeLayoutBitmap: true,
      freeLayoutBitmapVersion: 2,
      freeTypographyV2: true,
      freeTextAlignmentX: true,
      freeTextWordWrapV2: true,
      printJobStatus: true,
      freeLogoDataUrl: true,
      freeLogoHttp: true,
      driverImagePrint: true
    }
  };
}

function send(res, statusCode, payload) {
  const requestOrigin = res.req?.headers?.origin || '';
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': allowedOrigins.has(requestOrigin) ? requestOrigin : 'null',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'Content-Type, Authorization',
    'access-control-allow-private-network': 'true',
    'access-control-max-age': '600',
    'cache-control': 'no-store',
    vary: 'Origin, Access-Control-Request-Headers, Access-Control-Request-Private-Network'
  });
  res.end(statusCode === 204 ? undefined : JSON.stringify(payload));
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('Payload de impressao excede 10 MB.'), { code: 'PAYLOAD_TOO_LARGE' });
    chunks.push(chunk);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}

async function listWindowsPrinters() {
  if (process.platform !== 'win32') return [];
  const command = [
    'Get-Printer | ForEach-Object {',
    '  $sharePath = if ($_.ComputerName -and $_.ShareName) { "\\\\$($_.ComputerName.TrimStart(\"\\\\\"))\\$($_.ShareName)" } elseif ($_.Name -like "\\\\*") { $_.Name } else { $null };',
    '  [pscustomobject]@{ Name=$_.Name; DriverName=$_.DriverName; PortName=$_.PortName; PrinterStatus=$_.PrinterStatus; ComputerName=$_.ComputerName; ShareName=$_.ShareName; Shared=$_.Shared; Default=$_.Default; SharePath=$sharePath }',
    '} | ConvertTo-Json -Compress'
  ].join(' ');
  let stdout;
  try {
    ({ stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { windowsHide: true, maxBuffer: 1024 * 1024 }));
  } catch (error) {
    throw Object.assign(new Error('O servico de spooler do Windows nao esta disponivel.'), { code: 'WINDOWS_SPOOLER_UNAVAILABLE', cause: error });
  }
  if (!stdout.trim()) return [];
  const parsed = JSON.parse(stdout);
  return (Array.isArray(parsed) ? parsed : [parsed]).map((printer) => {
    const sharePath = printer.SharePath || (/^\\\\/.test(printer.Name || '') ? printer.Name : null);
    const computerName = String(printer.ComputerName || sharePath?.split('\\').filter(Boolean)[0] || '').replace(/^\\+/, '') || null;
    const shared = Boolean(sharePath);
    return {
    name: printer.Name,
    sharePath,
    connectionType: shared ? 'windows-share' : 'windows',
    computerName,
    local: !shared,
    shared,
    default: Boolean(printer.Default),
    driverName: printer.DriverName,
    portName: printer.PortName,
    status: Number(printer.PrinterStatus) === 1 || String(printer.PrinterStatus).toLowerCase() === 'normal' ? 'ready' : String(printer.PrinterStatus || 'unknown').toLowerCase(),
    type: shared ? 'Windows compartilhada' : (/usb/i.test(printer.PortName || '') ? 'USB' : 'Windows')
  };
  });
}

function normalizePrinterName(value) {
  return String(value ?? '').normalize('NFC').trim();
}

async function resolveWindowsPrinter(printerName, availablePrinters = null) {
  const requestedPrinterName = String(printerName || '');
  const normalizedRequestedName = normalizePrinterName(requestedPrinterName);
  const printers = availablePrinters || await listWindowsPrinters();
  const matchesName = (candidate, requested, caseInsensitive = false) => {
    const normalizedCandidate = normalizePrinterName(candidate);
    if (!normalizedCandidate || !requested) return false;
    return caseInsensitive
      ? normalizedCandidate.toLocaleLowerCase() === requested.toLocaleLowerCase()
      : normalizedCandidate === requested;
  };

  const exactMatch = printers.find((printer) => (
    matchesName(printer.name, normalizedRequestedName)
    || matchesName(printer.sharePath, normalizedRequestedName)
  ));
  const matchedPrinter = exactMatch || printers.find((printer) => (
    matchesName(printer.name, normalizedRequestedName, true)
    || matchesName(printer.sharePath, normalizedRequestedName, true)
  )) || null;

  return {
    requestedPrinterName,
    normalizedRequestedName,
    availablePrinterNames: printers.map((printer) => printer.name),
    matchFound: Boolean(matchedPrinter),
    matchType: exactMatch ? 'exact' : matchedPrinter ? 'case-insensitive' : null,
    matchedPrinter
  };
}

function resolvePrintJob(body) {
  const candidate = body?.printJob
    ?? body?.job
    ?? body?.data?.printJob
    ?? body?.printerConfig
    ?? body;
  return candidate && typeof candidate === 'object' && !Array.isArray(candidate)
    ? candidate
    : null;
}

function normalizePrintJob(body) {
  const source = resolvePrintJob(body);
  if (!source) return null;
  const destination = source.destination ?? source.printerDestination ?? {};
  const profile = source.profile ?? {};
  const type = String(destination.type ?? source.connectionType ?? source.type ?? 'windows').trim().toLowerCase();
  const language = String(
    source.language ?? source.printerLanguage ?? source.resolvedPrinterLanguage ?? profile.language ?? ''
  ).trim().toUpperCase();

  return {
    id: source.id ?? source.jobId ?? null,
    kind: source.kind ?? 'print-label',
    destination: {
      type: type === 'ip' ? 'network' : type,
      printerName: normalizePrinterName(destination.printerName ?? source.printerName ?? ''),
      host: String(destination.host ?? source.host ?? source.ip ?? '').trim(),
      port: Number(destination.port ?? source.port ?? 9100),
      timeoutMs: Number(destination.timeoutMs ?? source.timeoutMs ?? 5000),
      transportMode: String(destination.transportMode ?? source.transportMode ?? 'raw').trim().toLowerCase()
    },
    language,
    dataType: String(source.dataType ?? source.transportMode ?? 'RAW').trim().toUpperCase(),
    contentBase64: source.contentBase64 ?? source.payloadBase64 ?? source.rawBase64 ?? source.content ?? null,
    renderSpec: source.renderSpec && typeof source.renderSpec === 'object' && !Array.isArray(source.renderSpec)
      ? source.renderSpec
      : null,
    profile: {
      ...profile,
      language: String(profile.language ?? language).trim().toUpperCase(),
      dpi: Number(profile.dpi ?? source.dpi ?? 203),
      widthMm: Number(profile.widthMm ?? source.labelWidth ?? 100),
      heightMm: Number(profile.heightMm ?? source.labelHeight ?? 40),
      gapMm: Number(profile.gapMm ?? source.gapMm ?? 3),
      speed: Number(profile.speed ?? 4),
      density: Number(profile.density ?? 8),
      copies: Number(profile.copies ?? source.copies ?? 1)
    }
  };
}

function decodeBase64Strict(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw createPrintError('PRINT_JOB_EMPTY', 'Trabalho de impressao sem conteudo.');
  }
  const normalized = value.replace(/\s+/g, '');
  if (
    normalized.length % 4 !== 0
    || !/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)
  ) {
    throw createPrintError('PRINT_JOB_INVALID_BASE64', 'Conteudo de impressao em base64 invalido.');
  }
  const buffer = Buffer.from(normalized, 'base64');
  if (!buffer.length || buffer.toString('base64') !== normalized) {
    throw createPrintError('PRINT_JOB_INVALID_BASE64', 'Conteudo de impressao em base64 invalido.');
  }
  return buffer;
}


const FREE_RENDER_POWERSHELL = String.raw`
param(
  [Parameter(Mandatory=$true)][string]$SpecPath,
  [Parameter(Mandatory=$true)][string]$OutputBmp
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Net.Http
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$spec = Get-Content -LiteralPath $SpecPath -Raw | ConvertFrom-Json
$dpi = [double]$spec.dpi
$widthPx = [Math]::Max(1, [int][Math]::Round(([double]$spec.widthMm * $dpi) / 25.4))
$heightPx = [Math]::Max(1, [int][Math]::Round(([double]$spec.heightMm * $dpi) / 25.4))
$pxPerMm = $dpi / 25.4

$valueFontScale = 1.12
$titleFontScale = 1.08
$labelValueGapMm = 0.85

$bitmap = New-Object -TypeName System.Drawing.Bitmap -ArgumentList $widthPx, $heightPx, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$bitmap.SetResolution([single]$dpi, [single]$dpi)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.Clear([System.Drawing.Color]::White)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::SingleBitPerPixelGridFit

$logoRendered = $false
$logoFallbackUsed = $false
$logoSource = 'none'
$logoError = ''
$wrappedTextBlocks = 0
$maxRenderedLines = 1

function MmToPx([double]$value) {
  return [single]($value * $pxPerMm)
}

function New-LabelFont([double]$sizeMm, [bool]$bold, [double]$scale) {
  $sizePx = [single]([Math]::Max(5.0, (MmToPx $sizeMm) * $scale))
  $style = if ($bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }

  foreach ($family in @('Arial', 'Segoe UI')) {
    try {
      return New-Object -TypeName System.Drawing.Font -ArgumentList $family, $sizePx, $style, ([System.Drawing.GraphicsUnit]::Pixel)
    } catch {}
  }

  throw 'Nenhuma fonte compativel foi encontrada no Windows.'
}

function New-TypographicFormat {
  $format = [System.Drawing.StringFormat]::GenericTypographic.Clone()
  $format.Trimming = [System.Drawing.StringTrimming]::None
  $format.FormatFlags = [System.Drawing.StringFormatFlags]::LineLimit
  return $format
}

function Measure-TextWidth([string]$text, $font) {
  if (-not $text) { return 0.0 }
  $size = $graphics.MeasureString($text, $font)
  return [double]$size.Width
}

function Split-WordToWidth([string]$word, $font, [double]$maxWidthPx) {
  $parts = New-Object System.Collections.Generic.List[string]
  $remaining = [string]$word

  while ($remaining.Length -gt 0) {
    $bestLength = 1

    for ($length = 1; $length -le $remaining.Length; $length++) {
      $candidate = $remaining.Substring(0, $length)
      if ((Measure-TextWidth $candidate $font) -le $maxWidthPx) {
        $bestLength = $length
      }
      else {
        break
      }
    }

    $parts.Add($remaining.Substring(0, $bestLength))
    $remaining = $remaining.Substring($bestLength)
  }

  return @($parts)
}

function Wrap-TextLines([string]$text, $font, [double]$maxWidthPx, [int]$maxLines) {
  $result = New-Object System.Collections.Generic.List[string]
  $paragraphs = [regex]::Split(([string]$text), '
?
')

  foreach ($paragraph in $paragraphs) {
    if ($result.Count -ge $maxLines) { break }

    $words = @([regex]::Split(([string]$paragraph).Trim(), '\s+') | Where-Object { $_ })
    if ($words.Count -eq 0) {
      if ($result.Count -lt $maxLines) { $result.Add('') }
      continue
    }

    $line = ''

    foreach ($word in $words) {
      if ($result.Count -ge $maxLines) { break }

      $candidate = if ($line) { "$line $word" } else { [string]$word }

      if ((Measure-TextWidth $candidate $font) -le $maxWidthPx) {
        $line = $candidate
        continue
      }

      if ($line) {
        $result.Add($line)
        if ($result.Count -ge $maxLines) {
          $line = ''
          break
        }
        $line = ''
      }

      if ((Measure-TextWidth ([string]$word) $font) -le $maxWidthPx) {
        $line = [string]$word
        continue
      }

      $wordParts = @(Split-WordToWidth ([string]$word) $font $maxWidthPx)
      foreach ($part in $wordParts) {
        if ($result.Count -ge $maxLines) { break }

        if ($line) {
          $result.Add($line)
          $line = ''
          if ($result.Count -ge $maxLines) { break }
        }

        if ($part -eq $wordParts[-1]) {
          $line = $part
        }
        else {
          $result.Add($part)
        }
      }
    }

    if ($line -and $result.Count -lt $maxLines) {
      $result.Add($line)
    }
  }

  if ($result.Count -eq 0) {
    $result.Add('')
  }

  return @($result)
}

function Get-LogoBytes([string]$logoUrl) {
  if (-not $logoUrl) {
    return $null
  }

  if ($logoUrl -match '^data:image/[^;]+;base64,(.+)$') {
    $script:logoSource = 'data-url'
    return [Convert]::FromBase64String($Matches[1])
  }

  if ($logoUrl -notmatch '^https?://') {
    throw 'Formato de logo nao suportado. Use imagem enviada ao sistema ou URL HTTP/HTTPS.'
  }

  $handler = New-Object System.Net.Http.HttpClientHandler
  $handler.AllowAutoRedirect = $true
  $client = New-Object System.Net.Http.HttpClient($handler)
  $client.Timeout = [TimeSpan]::FromSeconds(8)
  $client.DefaultRequestHeaders.UserAgent.ParseAdd('LMD-Totem-Helper/1.4.4')
  $client.DefaultRequestHeaders.Accept.ParseAdd('image/png')
  $client.DefaultRequestHeaders.Accept.ParseAdd('image/jpeg')
  $client.DefaultRequestHeaders.Accept.ParseAdd('image/gif')
  $client.DefaultRequestHeaders.Accept.ParseAdd('image/bmp')
  $client.DefaultRequestHeaders.Accept.ParseAdd('*/*;q=0.1')

  try {
    $response = $client.GetAsync($logoUrl).GetAwaiter().GetResult()
    $response.EnsureSuccessStatusCode()
    $script:logoSource = 'http'
    return $response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
  }
  finally {
    $client.Dispose()
    $handler.Dispose()
  }
}

function New-ImageFromBytes([byte[]]$bytes) {
  if (-not $bytes -or $bytes.Length -eq 0) {
    throw 'A imagem da logo esta vazia.'
  }

  $stream = New-Object -TypeName System.IO.MemoryStream -ArgumentList (,$bytes)
  try {
    $sourceImage = [System.Drawing.Image]::FromStream($stream, $true, $true)
    try {
      return New-Object -TypeName System.Drawing.Bitmap -ArgumentList $sourceImage
    }
    finally {
      $sourceImage.Dispose()
    }
  }
  finally {
    $stream.Dispose()
  }
}

function Draw-FittedImage($image, [System.Drawing.RectangleF]$target) {
  $ratio = [Math]::Min($target.Width / $image.Width, $target.Height / $image.Height)
  $drawWidth = [single]($image.Width * $ratio)
  $drawHeight = [single]($image.Height * $ratio)
  $drawX = [single]($target.X + (($target.Width - $drawWidth) / 2.0))
  $drawY = [single]($target.Y + (($target.Height - $drawHeight) / 2.0))
  $graphics.DrawImage($image, $drawX, $drawY, $drawWidth, $drawHeight)
}

try {
  foreach ($element in @($spec.elements)) {
    if ($element.type -eq 'qr') { continue }

    $rect = New-Object -TypeName System.Drawing.RectangleF -ArgumentList (MmToPx([double]$element.x)), (MmToPx([double]$element.y)), (MmToPx([double]$element.width)), (MmToPx([double]$element.height))

    if ($element.type -eq 'logo') {
      $logoUrl = [string]$element.logoUrl

      if ($logoUrl) {
        try {
          $bytes = Get-LogoBytes $logoUrl
          $image = New-ImageFromBytes $bytes
          try {
            Draw-FittedImage $image $rect
            $logoRendered = $true
          }
          finally {
            $image.Dispose()
          }
          continue
        }
        catch {
          $logoError = $_.Exception.Message
        }
      }

      if (-not $logoUrl) {
        $fallback = [string]$element.fallback
        if ($fallback) {
          $logoFallbackUsed = $true
          $font = New-LabelFont 2.2 $true 1.0
          try {
            $format = New-TypographicFormat
            $format.Alignment = [System.Drawing.StringAlignment]::Center
            $format.LineAlignment = [System.Drawing.StringAlignment]::Center
            $graphics.DrawString($fallback, $font, [System.Drawing.Brushes]::Black, $rect, $format)
            $format.Dispose()
          }
          finally {
            $font.Dispose()
          }
        }
      }
      continue
    }

    if ($element.type -eq 'title' -or $element.type -eq 'field') {
      $fontSizeMm = [double]$element.fontSizeMm
      $scale = if ($element.type -eq 'title') { $titleFontScale } else { $valueFontScale }
      $valueFont = New-LabelFont $fontSizeMm $true $scale
      $labelSizeMm = [Math]::Max(1.2, $fontSizeMm * 0.58)
      $labelFont = New-LabelFont $labelSizeMm $false 1.0

      $showLabel = [bool]$element.showLabel -and [bool]([string]$element.label)
      $labelGapPx = if ($showLabel) { MmToPx $labelValueGapMm } else { 0 }
      $labelLineHeightPx = if ($showLabel) { [single][Math]::Ceiling($labelFont.GetHeight($graphics)) } else { 0 }

      $valueY = [single]($rect.Y + $labelLineHeightPx + $labelGapPx)
      $valueRectHeight = [single][Math]::Max(1, ($rect.Y + $rect.Height) - $valueY)
      $valueRect = New-Object -TypeName System.Drawing.RectangleF -ArgumentList $rect.X, $valueY, $rect.Width, $valueRectHeight

      if (-not $showLabel) {
        $valueRect = $rect
      }

      $format = New-TypographicFormat

      switch ([string]$element.alignX) {
        'center' { $format.Alignment = [System.Drawing.StringAlignment]::Center }
        'end' { $format.Alignment = [System.Drawing.StringAlignment]::Far }
        default { $format.Alignment = [System.Drawing.StringAlignment]::Near }
      }

      switch ([string]$element.alignY) {
        'center' { $format.LineAlignment = [System.Drawing.StringAlignment]::Center }
        'end' { $format.LineAlignment = [System.Drawing.StringAlignment]::Far }
        default { $format.LineAlignment = [System.Drawing.StringAlignment]::Near }
      }

      if ($showLabel) {
        $labelRect = New-Object -TypeName System.Drawing.RectangleF -ArgumentList $rect.X, $rect.Y, $rect.Width, $labelLineHeightPx
        $labelFormat = New-TypographicFormat

        switch ([string]$element.alignX) {
          'center' { $labelFormat.Alignment = [System.Drawing.StringAlignment]::Center }
          'end' { $labelFormat.Alignment = [System.Drawing.StringAlignment]::Far }
          default { $labelFormat.Alignment = [System.Drawing.StringAlignment]::Near }
        }

        $labelFormat.LineAlignment = [System.Drawing.StringAlignment]::Near
        $labelFormat.Trimming = [System.Drawing.StringTrimming]::EllipsisCharacter
        $labelFormat.FormatFlags = [System.Drawing.StringFormatFlags]::NoWrap
        $graphics.DrawString([string]$element.label, $labelFont, [System.Drawing.Brushes]::Black, $labelRect, $labelFormat)
        $labelFormat.Dispose()
      }

      $lineHeightPx = [single][Math]::Ceiling($valueFont.GetHeight($graphics) * 1.04)
      $maxLinesByHeight = [Math]::Max(1, [Math]::Floor($valueRect.Height / $lineHeightPx))
      $maxLines = [Math]::Min(3, $maxLinesByHeight)
      $valueLines = @(Wrap-TextLines ([string]$element.value) $valueFont ([double]$valueRect.Width) $maxLines)

      if ($valueLines.Count -gt 1) {
        $wrappedTextBlocks++
      }
      if ($valueLines.Count -gt $maxRenderedLines) {
        $maxRenderedLines = $valueLines.Count
      }

      $totalValueHeight = [single]($valueLines.Count * $lineHeightPx)
      $startY = [single]$valueRect.Y

      switch ([string]$element.alignY) {
        'center' {
          $startY = [single]($valueRect.Y + [Math]::Max(0, ($valueRect.Height - $totalValueHeight) / 2.0))
        }
        'end' {
          $startY = [single]($valueRect.Y + [Math]::Max(0, $valueRect.Height - $totalValueHeight))
        }
      }

      for ($lineIndex = 0; $lineIndex -lt $valueLines.Count; $lineIndex++) {
        $lineRect = New-Object -TypeName System.Drawing.RectangleF -ArgumentList $valueRect.X, ([single]($startY + ($lineIndex * $lineHeightPx))), $valueRect.Width, $lineHeightPx

        $lineFormat = New-TypographicFormat

        switch ([string]$element.alignX) {
          'center' { $lineFormat.Alignment = [System.Drawing.StringAlignment]::Center }
          'end' { $lineFormat.Alignment = [System.Drawing.StringAlignment]::Far }
          default { $lineFormat.Alignment = [System.Drawing.StringAlignment]::Near }
        }

        $lineFormat.LineAlignment = [System.Drawing.StringAlignment]::Near
        $lineFormat.Trimming = [System.Drawing.StringTrimming]::None
        $lineFormat.FormatFlags = [System.Drawing.StringFormatFlags]::NoWrap

        $graphics.DrawString(
          [string]$valueLines[$lineIndex],
          $valueFont,
          [System.Drawing.Brushes]::Black,
          $lineRect,
          $lineFormat
        )

        $lineFormat.Dispose()
      }

      $format.Dispose()
      $valueFont.Dispose()
      $labelFont.Dispose()
    }
  }

  $bitmap.Save($OutputBmp, [System.Drawing.Imaging.ImageFormat]::Bmp)

  [pscustomobject]@{
    success = $true
    widthPx = $widthPx
    heightPx = $heightPx
    typographyVersion = 'WYSIWYG_TEXT_V2'
    valueFontScale = $valueFontScale
    titleFontScale = $titleFontScale
    labelValueGapMm = $labelValueGapMm
    wrappedTextBlocks = $wrappedTextBlocks
    maxRenderedLines = $maxRenderedLines
    logoRendered = $logoRendered
    logoFallbackUsed = $logoFallbackUsed
    logoSource = $logoSource
    logoError = $logoError
  } | ConvertTo-Json -Compress
}
finally {
  $graphics.Dispose()
  $bitmap.Dispose()
}
`

function parseRenderedBmpToMonochrome(buffer, threshold = 205) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 54 || buffer.toString('ascii', 0, 2) !== 'BM') {
    throw createPrintError('FREE_RENDER_BMP_INVALID', 'O renderizador local nao gerou um bitmap Windows valido.');
  }

  const pixelOffset = buffer.readUInt32LE(10);
  const width = buffer.readInt32LE(18);
  const signedHeight = buffer.readInt32LE(22);
  const height = Math.abs(signedHeight);
  const bitsPerPixel = buffer.readUInt16LE(28);
  const compression = buffer.readUInt32LE(30);

  if (width <= 0 || height <= 0 || ![24, 32].includes(bitsPerPixel) || compression !== 0) {
    throw createPrintError('FREE_RENDER_BMP_UNSUPPORTED', 'O bitmap gerado pelo Helper possui formato nao suportado.', {
      width,
      height,
      bitsPerPixel,
      compression
    });
  }

  const bytesPerPixel = bitsPerPixel / 8;
  const sourceRowStride = Math.floor(((bitsPerPixel * width) + 31) / 32) * 4;
  const widthBytes = Math.ceil(width / 8);
  const monochrome = Buffer.alloc(widthBytes * height, 0xff);
  const bottomUp = signedHeight > 0;

  for (let y = 0; y < height; y += 1) {
    const sourceY = bottomUp ? (height - 1 - y) : y;
    const sourceRow = pixelOffset + (sourceY * sourceRowStride);
    const targetRow = y * widthBytes;

    for (let x = 0; x < width; x += 1) {
      const source = sourceRow + (x * bytesPerPixel);
      const blue = buffer[source] || 0;
      const green = buffer[source + 1] || 0;
      const red = buffer[source + 2] || 0;
      const luminance = ((red * 299) + (green * 587) + (blue * 114)) / 1000;

      if (luminance < threshold) {
        monochrome[targetRow + Math.floor(x / 8)] &= ~(1 << (7 - (x % 8)));
      }
    }
  }

  return { width, height, widthBytes, data: monochrome };
}

function setMonochromePixel(buffer, widthBytes, x, y, black) {
  if (x < 0 || y < 0) return;
  const index = (y * widthBytes) + Math.floor(x / 8);
  if (index < 0 || index >= buffer.length) return;
  const mask = 1 << (7 - (x % 8));
  if (black) buffer[index] &= ~mask;
  else buffer[index] |= mask;
}

function overlayQrBitmap(monochrome, qrElement) {
  if (!qrElement?.bitmap?.dataBase64) return;

  const clear = qrElement.clearRegion || {};
  const clearX = Math.max(0, Math.round(Number(clear.xDots || 0)));
  const clearY = Math.max(0, Math.round(Number(clear.yDots || 0)));
  const clearWidth = Math.max(0, Math.round(Number(clear.widthDots || 0)));
  const clearHeight = Math.max(0, Math.round(Number(clear.heightDots || 0)));

  for (let y = clearY; y < Math.min(monochrome.height, clearY + clearHeight); y += 1) {
    for (let x = clearX; x < Math.min(monochrome.width, clearX + clearWidth); x += 1) {
      setMonochromePixel(monochrome.data, monochrome.widthBytes, x, y, false);
    }
  }

  const bitmap = qrElement.bitmap;
  const source = decodeBase64Strict(bitmap.dataBase64);
  const sourceWidthBytes = Math.max(1, Number(bitmap.widthBytes || 0));
  const sourceWidthDots = Math.max(1, Number(bitmap.widthDots || (sourceWidthBytes * 8)));
  const sourceHeight = Math.max(1, Number(bitmap.heightDots || 0));
  const xOffset = Math.round(Number(bitmap.xDots || 0));
  const yOffset = Math.round(Number(bitmap.yDots || 0));

  if (source.length !== sourceWidthBytes * sourceHeight) {
    throw createPrintError('FREE_RENDER_QR_INVALID', 'Os bytes do QR Code nao correspondem as dimensoes informadas.');
  }

  for (let y = 0; y < sourceHeight; y += 1) {
    for (let x = 0; x < sourceWidthDots; x += 1) {
      const sourceByte = source[(y * sourceWidthBytes) + Math.floor(x / 8)];
      const black = (sourceByte & (1 << (7 - (x % 8)))) === 0;
      if (!black) continue;
      setMonochromePixel(monochrome.data, monochrome.widthBytes, xOffset + x, yOffset + y, true);
    }
  }
}

function buildFullBitmapTspl(renderSpec, monochrome) {
  const dpi = Number(renderSpec.dpi || 203);
  const dotsPerMm = dpi / 25.4;
  const referenceX = Math.round(dotsPerMm * Number(renderSpec.offsetHorizontal || 0));
  const referenceY = Math.round(dotsPerMm * Number(renderSpec.offsetVertical || 0));
  const copies = Math.max(1, Number(renderSpec.copies || 1));
  const lines = [
    `SIZE ${Number(renderSpec.widthMm || 100)} mm, ${Number(renderSpec.heightMm || 40)} mm`,
    `GAP ${Number(renderSpec.gapMm || 3)} mm, 0 mm`,
    `SPEED ${Number(renderSpec.speed || 4)}`,
    `DENSITY ${Number(renderSpec.density || 8)}`,
    `REFERENCE ${referenceX},${referenceY}`,
    'DIRECTION 1',
    'CLS'
  ];

  const prefix = Buffer.from(
    `${lines.join('\r\n')}\r\nBITMAP 0,0,${monochrome.widthBytes},${monochrome.height},0,`,
    'ascii'
  );
  const suffix = Buffer.from(`\r\nPRINT 1,${copies}\r\n`, 'ascii');
  return Buffer.concat([prefix, monochrome.data, suffix]);
}

async function renderFreeLayoutBitmap(renderSpec) {
  if (process.platform !== 'win32') {
    throw createPrintError('FREE_RENDER_WINDOWS_REQUIRED', 'O renderizador WYSIWYG da etiqueta requer Windows.');
  }
  if (!renderSpec || renderSpec.mode !== 'FREE_BITMAP_V1') {
    throw createPrintError('FREE_RENDER_SPEC_INVALID', 'Especificacao FREE_BITMAP_V1 invalida.');
  }

  const token = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const specPath = path.join(os.tmpdir(), `lmd-free-label-${token}.json`);
  const bmpPath = path.join(os.tmpdir(), `lmd-free-label-${token}.bmp`);
  const ps1Path = path.join(os.tmpdir(), `lmd-free-label-${token}.ps1`);

  try {
    await fs.writeFile(specPath, JSON.stringify(renderSpec), 'utf8');
    await fs.writeFile(ps1Path, FREE_RENDER_POWERSHELL, 'utf8');

    const { stdout, stderr } = await execFileAsync('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', ps1Path,
      '-SpecPath', specPath,
      '-OutputBmp', bmpPath
    ], {
      windowsHide: true,
      timeout: 10000,
      maxBuffer: 1024 * 1024
    });

    const outputLine = String(stdout || '').trim().split(/\r?\n/).filter(Boolean).at(-1);
    const powerShellDiagnostics = outputLine ? JSON.parse(outputLine) : {};
    const bmp = await fs.readFile(bmpPath);
    const monochrome = parseRenderedBmpToMonochrome(bmp);

    const qrElement = Array.isArray(renderSpec.elements)
      ? renderSpec.elements.find((element) => element?.type === 'qr')
      : null;
    if (qrElement) overlayQrBitmap(monochrome, qrElement);

    const content = buildFullBitmapTspl(renderSpec, monochrome);
    return {
      content,
      monochrome,
      diagnostics: {
        mode: 'FREE_BITMAP_V1',
        widthDots: monochrome.width,
        heightDots: monochrome.height,
        widthBytes: monochrome.widthBytes,
        rawBitmapBytes: monochrome.data.length,
        tsplBytes: content.length,
        typographyVersion: powerShellDiagnostics.typographyVersion || null,
        valueFontScale: Number(powerShellDiagnostics.valueFontScale || 1),
        titleFontScale: Number(powerShellDiagnostics.titleFontScale || 1),
        labelValueGapMm: Number(powerShellDiagnostics.labelValueGapMm || 0),
        wrappedTextBlocks: Number(powerShellDiagnostics.wrappedTextBlocks || 0),
        maxRenderedLines: Number(powerShellDiagnostics.maxRenderedLines || 1),
        logoRendered: Boolean(powerShellDiagnostics.logoRendered),
        logoFallbackUsed: Boolean(powerShellDiagnostics.logoFallbackUsed),
        logoSource: powerShellDiagnostics.logoSource || null,
        logoError: powerShellDiagnostics.logoError || null,
        qrRendered: Boolean(qrElement),
        stderr: String(stderr || '').trim(),
        sha256: crypto.createHash('sha256').update(content).digest('hex').toUpperCase()
      }
    };
  } catch (error) {
    if (error?.code && String(error.code).startsWith('FREE_RENDER_')) throw error;
    throw createPrintError('FREE_RENDER_FAILED', 'O Helper nao conseguiu renderizar a etiqueta personalizada.', {
      cause: error?.message || String(error)
    });
  } finally {
    await Promise.all([
      fs.rm(specPath, { force: true }).catch(() => {}),
      fs.rm(bmpPath, { force: true }).catch(() => {}),
      fs.rm(ps1Path, { force: true }).catch(() => {})
    ]);
  }
}

function buildFreeRenderSelfTestSpec() {
  return {
    version: 1,
    mode: 'FREE_BITMAP_V1',
    widthMm: 100,
    heightMm: 40,
    dpi: 203,
    gapMm: 3,
    speed: 4,
    density: 8,
    copies: 1,
    offsetHorizontal: 0,
    offsetVertical: 0,
    elements: [
      {
        id: 'logo',
        type: 'logo',
        x: 2,
        y: 2,
        width: 12,
        height: 10,
        logoUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAFElEQVR4nGP4z8DAwMDAxMDAwMAAAAwBAQDJ/pLvAAAAAElFTkSuQmCC',
        fallback: 'LMD'
      },
      { id: 'title', type: 'title', x: 16, y: 2, width: 62, height: 9, fontSizeMm: 3.4, alignY: 'center', alignX: 'center', label: '', value: 'TESTE WYSIWYG', showLabel: false },
      { id: 'field', type: 'field', x: 2, y: 15, width: 76, height: 17, fontSizeMm: 4.8, alignY: 'center', alignX: 'center', label: '', value: 'PAULO MAURICIO DE ALMEIDA FERREIRA', showLabel: false },
      {
        id: 'qr',
        type: 'qr',
        x: 84,
        y: 2,
        width: 8,
        height: 8,
        clearRegion: {
          xDots: 670,
          yDots: 16,
          widthDots: 10,
          heightDots: 10
        },
        bitmap: {
          xDots: 670,
          yDots: 16,
          widthDots: 8,
          heightDots: 8,
          widthBytes: 1,
          dataBase64: 'gb2lpb2B/wA='
        }
      }
    ]
  };
}

function socketOperation(host, port, payload = null, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      error ? reject(error) : resolve();
    };
    socket.setTimeout(timeoutMs, () => finish(Object.assign(new Error(`A impressora de rede nao respondeu em ${host}:${port}.`), { code: 'NETWORK_PRINTER_TIMEOUT' })));
    socket.once('error', (error) => {
      if (error.code === 'ECONNREFUSED') error.code = 'NETWORK_PRINTER_REFUSED';
      finish(error);
    });
    socket.once('connect', () => {
      if (payload) socket.end(payload, () => finish());
      else socket.end(() => finish());
    });
  });
}

async function printWindowsRaw(printerName, content, { timeoutMs = 15000 } = {}) {
  if (process.platform !== 'win32') throw Object.assign(new Error('Impressao Windows disponivel apenas no Windows.'), { code: 'WINDOWS_REQUIRED' });
  const tempFile = path.join(os.tmpdir(), `lmd-print-${process.pid}-${Date.now()}.bin`);
  await fs.writeFile(tempFile, content);
  const startedAt = Date.now();
  let child = null;
  try {
    const args = [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', path.join(runtimeRoot, 'scripts', 'send-raw.ps1'),
      '-PrinterName', printerName,
      '-DataFile', tempFile
    ];
    const processResult = await new Promise((resolve, reject) => {
      child = execFile('powershell.exe', args, {
        windowsHide: true,
        maxBuffer: 1024 * 1024
      }, (error, stdout, stderr) => {
        if (error) {
          error.stdout = stdout;
          error.stderr = stderr;
          reject(error);
        } else {
          resolve({ stdout, stderr });
        }
      });
      writeRuntimeLog('RAW_PROCESS_STARTED', {
        printerName,
        childPid: child.pid,
        bytesReceived: content.length
      });
      const timer = setTimeout(() => {
        const timeoutError = createPrintError(
          'RAW_PRINT_TIMEOUT',
          'O envio para a impressora excedeu o tempo limite.',
          {
            printerName,
            bytesSent: 0,
            exitCode: null,
            stderr: '',
            spoolAccepted: false,
            childPid: child?.pid || null,
            durationMs: Date.now() - startedAt
          }
        );
        if (child?.pid) {
          execFile('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
        }
        reject(timeoutError);
      }, timeoutMs);
      child.once('exit', () => clearTimeout(timer));
    });
    const { stdout, stderr } = processResult;
    const outputLine = String(stdout || '').trim().split(/\r?\n/).filter(Boolean).at(-1);
    const result = outputLine ? JSON.parse(outputLine) : {};
    if (!result.spoolAccepted || Number(result.bytesSent) !== content.length) {
      throw Object.assign(new Error('O spooler nao confirmou o envio completo dos bytes RAW.'), {
        code: 'RAW_PRINT_NOT_ACCEPTED',
        details: {
          printerName,
          bytesSent: Number(result.bytesSent || 0),
          exitCode: Number(result.exitCode || 0),
          stderr: String(stderr || result.stderr || '').trim(),
          spoolAccepted: Boolean(result.spoolAccepted)
        }
      });
    }
    return {
      printerName,
      bytesSent: Number(result.bytesSent),
      exitCode: Number(result.exitCode || 0),
      stderr: String(stderr || result.stderr || '').trim(),
      spoolAccepted: true,
      spoolJobId: result.spoolJobId || null,
      childPid: child?.pid || null,
      durationMs: Date.now() - startedAt
    };
  } catch (error) {
    if (error.code === 'RAW_PRINT_TIMEOUT') {
      writeRuntimeLog('PRINT_TIMEOUT', error.details);
      throw error;
    }
    const output = `${error?.stdout || ''} ${error?.stderr || ''} ${error?.message || ''}`.toLowerCase();
    let code = String(error?.code || '').startsWith('RAW_') ? error.code : 'RAW_PRINT_FAILED';
    if (code === 'RAW_PRINT_FAILED' && /access|acesso|denied|negado/.test(output)) code = 'WINDOWS_SHARE_ACCESS_DENIED';
    else if (code === 'RAW_PRINT_FAILED' && /spooler/.test(output)) code = 'WINDOWS_SPOOLER_UNAVAILABLE';
    else if (code === 'RAW_PRINT_FAILED' && /not found|nao.*encontr|não.*encontr/.test(output)) code = 'WINDOWS_PRINTER_NOT_FOUND';
    const failureDetails = error.details || {
      printerName,
      bytesSent: 0,
      exitCode: Number.isInteger(error?.code) ? error.code : 1,
      stderr: String(error?.stderr || error?.message || '').trim(),
      spoolAccepted: false,
      childPid: child?.pid || null,
      durationMs: Date.now() - startedAt
    };
    writeRuntimeLog('RAW_PROCESS_EXITED', failureDetails);
    throw Object.assign(new Error(`Falha ao enviar os bytes RAW para a fila "${printerName}".`), {
      code,
      cause: error,
      details: failureDetails
    });
  } finally {
    await fs.rm(tempFile, { force: true });
  }
}

function normalizeConfig(config = {}) {
  const destination = config.destination || {};
  const profile = config.profile || {};
  const type = String(destination.type || config.connectionType || config.type || '').toLowerCase();
  return {
    type: type === 'ip' ? 'network' : type,
    printerName: String(destination.printerName || config.printerName || '').trim(),
    host: String(destination.host || config.host || config.ip || '').trim(),
    port: Number(destination.port || config.port || 9100),
    language: String(profile.language || config.resolvedPrinterLanguage || config.printerLanguage || '').trim().toUpperCase(),
    profile
  };
}

function assertProfile(config) {
  if (!config.language || config.language === 'AUTO') {
    throw Object.assign(new Error('Selecione manualmente a linguagem confirmada para esta impressora.'), { code: 'PRINTER_LANGUAGE_NOT_CONFIGURED' });
  }
  if (!SUPPORTED_LANGUAGES.has(config.language)) {
    throw Object.assign(new Error(`A linguagem ${config.language} nao e suportada pelo helper.`), { code: 'UNSUPPORTED_PRINTER_LANGUAGE' });
  }
  const width = Number(config.profile.widthMm || config.profile.labelWidth || 100);
  const height = Number(config.profile.heightMm || config.profile.labelHeight || 40);
  if (!(width > 0 && height > 0)) {
    throw Object.assign(new Error('As dimensoes fisicas da etiqueta sao invalidas.'), { code: 'INVALID_LABEL_DIMENSIONS' });
  }
}

async function assertWindowsDestination(config, printers = null) {
  const resolution = await resolveWindowsPrinter(config.printerName, printers);
  const printer = resolution.matchedPrinter;
  writeRuntimeLog('PRINTER_RESOLUTION', {
    requestedPrinterName: resolution.requestedPrinterName,
    normalizedRequestedName: resolution.normalizedRequestedName,
    matchedPrinterName: printer?.name || null,
    matchFound: resolution.matchFound,
    matchType: resolution.matchType,
    availablePrinterNames: resolution.availablePrinterNames
  });
  if (!resolution.matchFound) {
    const code = config.type === 'windows-share' ? 'WINDOWS_SHARE_NOT_INSTALLED' : 'WINDOWS_PRINTER_NOT_FOUND';
    const message = config.type === 'windows-share'
      ? `A impressora compartilhada nao esta instalada neste totem.\n\nInstale a impressora:\n${config.printerName}`
      : `A impressora salva "${config.printerName}" nao foi encontrada neste computador.`;
    throw Object.assign(new Error(message), {
      code,
      details: {
        printerName: config.printerName,
        requestedPrinterName: resolution.requestedPrinterName,
        normalizedRequestedName: resolution.normalizedRequestedName,
        availablePrinterNames: resolution.availablePrinterNames,
        matchFound: false,
        language: config.language,
        bytesSent: 0,
        exitCode: null,
        stderr: '',
        spoolAccepted: false
      }
    });
  }
  if (config.type === 'windows-share' && printer.computerName) {
    try {
      const { stdout } = await execFileAsync('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-Command',
        `Test-Connection -ComputerName '${String(printer.computerName).replace(/'/g, "''")}' -Count 1 -Quiet`
      ], { windowsHide: true, timeout: 4000, maxBuffer: 1024 * 64 });
      if (String(stdout).trim().toLowerCase() !== 'true') throw new Error('unreachable');
    } catch (error) {
      throw Object.assign(
        new Error('O computador que compartilha a impressora nao esta acessivel. Verifique se ele esta ligado e conectado a rede.'),
        { code: 'REMOTE_COMPUTER_UNREACHABLE', cause: error }
      );
    }
  }
  return resolution;
}

async function testPrinter(body = {}, dependencies = {}) {
  const job = normalizePrintJob(body) || {};
  const normalized = normalizeConfig(job);
  const connectionType = normalized.type;
  const checks = [];
  let queueResolution = null;
  if (connectionType === 'network') {
    const host = normalized.host;
    const port = normalized.port;
    checks.push({ key: 'printer', label: `Impressora configurada em ${host}`, status: host ? 'success' : 'error' });
    try {
      await socketOperation(host, port);
      checks.push({ key: 'port', label: `Porta ${port} aberta`, status: 'success' });
      checks.push({ key: 'communication', label: 'Comunicacao OK', status: 'success' });
    } catch (error) {
      checks.push({ key: 'port', label: error.code === 'NETWORK_PRINTER_TIMEOUT' ? `Timeout na porta ${port}` : `Porta ${port} fechada`, status: 'error' });
      checks.push({ key: 'communication', label: 'Comunicacao indisponivel', status: 'error' });
      return { success: false, code: error.code || 'PRINTER_UNREACHABLE', message: error.message, diagnostics: { status: 'unreachable', checks, lastTest: { testedAt: new Date().toISOString(), success: false, message: error.message } } };
    }
  } else {
    const printers = dependencies.printers || await listWindowsPrinters();
    try {
      queueResolution = await assertWindowsDestination(normalized, printers);
    } catch (error) {
      checks.push({ key: 'printer', label: `Impressora "${normalized.printerName}" nao encontrada`, status: 'error' });
      return {
        success: false,
        code: error.code,
        message: error.message,
        printerName: normalized.printerName,
        requestedPrinterName: error.details?.requestedPrinterName || normalized.printerName,
        normalizedRequestedName: error.details?.normalizedRequestedName || normalizePrinterName(normalized.printerName),
        availablePrinterNames: error.details?.availablePrinterNames || printers.map((printer) => printer.name),
        matchFound: false,
        matchedPrinter: null,
        language: normalized.language,
        bytesSent: 0,
        exitCode: null,
        stderr: '',
        spoolAccepted: false,
        diagnostics: { status: 'unreachable', checks }
      };
    }
    checks.push({ key: 'printer', label: 'Impressora encontrada', status: 'success' });
    checks.push({ key: 'communication', label: 'Fila de impressao disponivel', status: 'success' });
  }
  try {
    assertProfile(normalized);
  } catch (error) {
    return { success: false, code: error.code, message: error.message, diagnostics: { status: 'invalid', checks } };
  }
  checks.push({ key: 'language', label: `Linguagem ${normalized.language} configurada`, status: 'success' });
  checks.push({ key: 'printing', label: 'Impressao disponivel', status: 'success' });
  return {
    success: true,
    code: connectionType === 'network' ? 'NETWORK_PRINTER_READY' : 'WINDOWS_PRINTER_READY',
    message: connectionType === 'network' ? 'Comunicacao com a impressora validada.' : 'Impressora localizada.',
    ...(connectionType === 'network' ? {} : {
      printerName: queueResolution.matchedPrinter.name,
      driverName: queueResolution.matchedPrinter.driverName,
      portName: queueResolution.matchedPrinter.portName,
      requestedPrinterName: queueResolution.requestedPrinterName,
      normalizedRequestedName: queueResolution.normalizedRequestedName,
      availablePrinterNames: queueResolution.availablePrinterNames,
      matchFound: true,
      matchType: queueResolution.matchType,
      matchedPrinter: queueResolution.matchedPrinter
    }),
    diagnostics: {
      status: 'connected',
      checks,
      resolvedPrinterLanguage: normalized.language,
      lastTest: { testedAt: new Date().toISOString(), success: true, message: 'Comunicacao validada.' }
    }
  };
}

const RECENT_PRINT_JOB_TTL_MS = 10 * 60 * 1000;
const recentPrintJobs = new Map();

function cleanupRecentPrintJobs() {
  const cutoff = Date.now() - RECENT_PRINT_JOB_TTL_MS;
  recentPrintJobs.forEach((entry, jobId) => {
    if (Number(entry?.updatedAt || 0) < cutoff) {
      recentPrintJobs.delete(jobId);
    }
  });
}

function rememberPrintJob(jobId, state, result = null) {
  const safeJobId = String(jobId || '').trim();
  if (!safeJobId) return;

  cleanupRecentPrintJobs();
  recentPrintJobs.set(safeJobId, {
    found: true,
    jobId: safeJobId,
    state,
    updatedAt: Date.now(),
    result
  });
}

function getRememberedPrintJob(jobId) {
  cleanupRecentPrintJobs();
  return recentPrintJobs.get(String(jobId || '').trim()) || null;
}

// ---------- Impressao pelo driver do Windows (qualquer impressora) ----------
// Converte o bitmap 1-bit da etiqueta (bit 1 = branco) em um BMP monocromatico.
function monochromeToBmp(monochrome, dpi = 300) {
  const { width, height, widthBytes, data } = monochrome;
  const rowStride = Math.ceil(widthBytes / 4) * 4;
  const pixelBytes = rowStride * height;
  const headerSize = 14 + 40 + 8;
  const buffer = Buffer.alloc(headerSize + pixelBytes, 0);
  const pixelsPerMeter = Math.round((dpi / 25.4) * 1000);
  buffer.write('BM', 0, 'ascii');
  buffer.writeUInt32LE(buffer.length, 2);
  buffer.writeUInt32LE(headerSize, 10);
  buffer.writeUInt32LE(40, 14);
  buffer.writeInt32LE(width, 18);
  buffer.writeInt32LE(height, 22);
  buffer.writeUInt16LE(1, 26);
  buffer.writeUInt16LE(1, 28);
  buffer.writeUInt32LE(0, 30);
  buffer.writeUInt32LE(pixelBytes, 34);
  buffer.writeInt32LE(pixelsPerMeter, 38);
  buffer.writeInt32LE(pixelsPerMeter, 42);
  buffer.writeUInt32LE(2, 46);
  buffer.writeUInt32LE(2, 50);
  // Paleta: indice 0 = preto, indice 1 = branco.
  buffer.writeUInt32LE(0x00000000, 54);
  buffer.writeUInt32LE(0x00ffffff, 58);
  for (let y = 0; y < height; y += 1) {
    const sourceRow = y * widthBytes;
    const targetRow = headerSize + ((height - 1 - y) * rowStride);
    data.copy(buffer, targetRow, sourceRow, sourceRow + widthBytes);
    for (let pad = widthBytes; pad < rowStride; pad += 1) buffer[targetRow + pad] = 0xff;
  }
  return buffer;
}

const DRIVER_PRINT_POWERSHELL = String.raw`
param(
  [Parameter(Mandatory=$true)][string]$PrinterName,
  [Parameter(Mandatory=$true)][string]$ImagePath,
  [double]$WidthMm = 100,
  [double]$HeightMm = 40,
  [int]$Copies = 1
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$image = [System.Drawing.Image]::FromFile($ImagePath)
$document = New-Object System.Drawing.Printing.PrintDocument
$document.PrinterSettings.PrinterName = $PrinterName
if (-not $document.PrinterSettings.IsValid) { throw "Impressora nao encontrada no Windows: $PrinterName" }
$document.DocumentName = 'Etiqueta LMD Credenciamento'
$document.PrinterSettings.Copies = [int16][Math]::Max(1, $Copies)
$document.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
$script:placement = $null
$document.add_PrintPage({
  param($sender, $e)
  $graphics = $e.Graphics
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
  # Unidade padrao: 1/100 de polegada.
  $labelWidth = $WidthMm / 25.4 * 100
  $labelHeight = $HeightMm / 25.4 * 100
  $page = $e.PageBounds
  $hardX = $e.PageSettings.HardMarginX
  $hardY = $e.PageSettings.HardMarginY
  $printableWidth = $e.PageSettings.PrintableArea.Width
  $printableHeight = $e.PageSettings.PrintableArea.Height
  # Folha grande (A4/carta): etiqueta no tamanho real, a 1 cm do canto. Papel pequeno: encaixa.
  $margin = 0
  if ($page.Width -ge ($labelWidth + 80) -and $page.Height -ge ($labelHeight + 80)) { $margin = 39.37 }
  $x = [Math]::Max($margin - $hardX, 0)
  $y = [Math]::Max($margin - $hardY, 0)
  $scale = [Math]::Min(1, [Math]::Min(($printableWidth - $x) / $labelWidth, ($printableHeight - $y) / $labelHeight))
  if ($scale -le 0) { $scale = 1 }
  $drawWidth = $labelWidth * $scale
  $drawHeight = $labelHeight * $scale
  $graphics.DrawImage($image, [single]$x, [single]$y, [single]$drawWidth, [single]$drawHeight)
  $script:placement = @{ pageWidthMm = [Math]::Round($page.Width * 0.254, 1); pageHeightMm = [Math]::Round($page.Height * 0.254, 1); scale = [Math]::Round($scale, 3) }
  $e.HasMorePages = $false
})
try { $document.Print() } finally { $image.Dispose(); $document.Dispose() }
@{ spooled = $true; printer = $PrinterName; placement = $script:placement } | ConvertTo-Json -Compress
`;

async function printWindowsDriverImage(printerName, bmp, renderSpec, { timeoutMs = 30000 } = {}) {
  if (process.platform !== 'win32') {
    throw createPrintError('DRIVER_PRINT_WINDOWS_REQUIRED', 'A impressao pelo driver precisa do Windows.');
  }
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const imagePath = path.join(os.tmpdir(), `lmd-driver-label-${token}.bmp`);
  const ps1Path = path.join(os.tmpdir(), `lmd-driver-print-${token}.ps1`);
  try {
    await fs.writeFile(imagePath, bmp);
    await fs.writeFile(ps1Path, `﻿${DRIVER_PRINT_POWERSHELL}`, 'utf8');
    const { stdout, stderr } = await execFileAsync('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1Path,
      '-PrinterName', printerName,
      '-ImagePath', imagePath,
      '-WidthMm', String(Number(renderSpec.widthMm || 100)),
      '-HeightMm', String(Number(renderSpec.heightMm || 40)),
      '-Copies', String(Math.max(1, Number(renderSpec.copies || 1)))
    ], { windowsHide: true, timeout: timeoutMs, maxBuffer: 1024 * 1024 });
    const outputLine = String(stdout || '').trim().split(/\r?\n/).filter(Boolean).at(-1) || '{}';
    const output = JSON.parse(outputLine);
    return {
      printerName,
      bytesSent: bmp.length,
      exitCode: 0,
      stderr: String(stderr || '').trim(),
      spoolAccepted: output.spooled === true,
      transport: 'windows-driver',
      placement: output.placement || null
    };
  } catch (error) {
    if (error?.code && String(error.code).startsWith('DRIVER_PRINT_')) throw error;
    const detail = String(error?.stderr || error?.message || '').split(/\r?\n/).find((line) => line.trim()) || '';
    throw createPrintError('DRIVER_PRINT_FAILED', `O Windows nao conseguiu imprimir a etiqueta pelo driver da impressora. ${detail}`.trim(), {
      cause: error?.message || String(error)
    });
  } finally {
    await fs.rm(imagePath, { force: true }).catch(() => {});
    await fs.rm(ps1Path, { force: true }).catch(() => {});
  }
}

function describePlacement(placement, renderSpec) {
  const width = Number(placement.pageWidthMm || 0);
  const height = Number(placement.pageHeightMm || 0);
  const scale = Number(placement.scale || 1);
  const labelWidth = Number(renderSpec?.widthMm || 100);
  const labelHeight = Number(renderSpec?.heightMm || 40);
  let note = `Papel configurado no driver: ${width} x ${height} mm (etiqueta de ${labelWidth} x ${labelHeight} mm).`;
  if (scale < 0.98) note += ` A etiqueta foi reduzida para ${Math.round(scale * 100)}% para caber.`;
  if (height && height < labelHeight - 1) note += ' O papel do driver e menor que a etiqueta: ajuste o tamanho do papel nas preferencias da impressora no Windows.';
  return note;
}

// Avisos para quem testa: o que estava no layout e nao saiu na etiqueta.
function describeRenderWarnings(renderSpec, diagnostics) {
  if (!renderSpec || !diagnostics) return [];
  const warnings = [];
  const elements = Array.isArray(renderSpec.elements) ? renderSpec.elements : [];
  const logo = elements.find((element) => element?.type === 'logo');
  if (logo && !diagnostics.logoRendered) {
    warnings.push(logo.logoUrl
      ? `A logo nao foi impressa (${diagnostics.logoError || 'imagem nao carregou'}).`
      : 'A logo nao foi impressa porque o Totem e a empresa nao tem logo cadastrada.');
  }
  const qrStatus = renderSpec.diagnostics?.qrStatus;
  const hasQr = elements.some((element) => element?.type === 'qr');
  if (!hasQr && qrStatus === 'no-phone') {
    warnings.push('O QR Code nao saiu: este participante nao tem telefone valido no cadastro.');
  } else if (!hasQr && qrStatus === 'disabled' && renderSpec.diagnostics?.layoutHasQr) {
    warnings.push('O QR Code nao saiu porque esta desligado na aba Etiqueta.');
  }
  return warnings;
}

async function printJob(body, dependencies = {}) {
  const startedAt = Date.now();
  const job = normalizePrintJob(body);
  if (!job) throw createPrintError('PRINT_JOB_INVALID', 'Trabalho de impressao invalido.');
  writeRuntimeLog('PRINT_RECEIVED', {
    jobId: job.id,
    requestedPrinterName: job.destination.printerName || null,
    language: job.language || null,
    contentCharacters: typeof job.contentBase64 === 'string' ? job.contentBase64.length : 0
  });
  let content = decodeBase64Strict(job.contentBase64);
  let freeRenderDiagnostics = null;
  const driverMode = String(job.language || job.profile?.language || '').toUpperCase() === 'DRIVER';
  if (driverMode && job.renderSpec?.mode !== 'FREE_BITMAP_V1') {
    throw createPrintError('DRIVER_RENDER_SPEC_MISSING', 'O sistema nao enviou o desenho da etiqueta para imprimir pelo driver. Atualize o painel.');
  }
  if (driverMode && job.destination.type === 'network') {
    throw createPrintError('DRIVER_REQUIRES_WINDOWS_PRINTER', 'Para imprimir pelo driver, a impressora precisa estar instalada no Windows.');
  }
  if (job.renderSpec?.mode === 'FREE_BITMAP_V1') {
    const renderer = dependencies.renderFreeLayoutBitmap || renderFreeLayoutBitmap;
    const rendered = await renderer(job.renderSpec);
    const labelBmp = rendered.monochrome ? monochromeToBmp(rendered.monochrome, Number(job.renderSpec.dpi || 300)) : null;
    if (labelBmp) {
      lastLabelImage = { bmp: labelBmp, at: new Date().toISOString(), printer: job.destination.printerName || job.destination.host || null, mode: driverMode ? 'driver' : 'raw', placement: null, elements: (job.renderSpec.elements || []).map((element) => element?.type) };
    }
    content = driverMode ? labelBmp : rendered.content;
    freeRenderDiagnostics = rendered.diagnostics;
    writeRuntimeLog('FREE_LAYOUT_RENDERED', { jobId: job.id, ...freeRenderDiagnostics });
  }
  const config = normalizeConfig(job);
  assertProfile(config);
  const jobId = job.id;
  const baseDiagnostics = {
    jobId,
    destinationType: config.type,
    printerName: config.printerName || null,
    language: config.language,
    bytesSent: 0,
    exitCode: null,
    stderr: '',
    spoolAccepted: false
  };
  writeRuntimeLog('PRINT_JOB_NORMALIZED', {
    ...baseDiagnostics,
    dataType: job.dataType,
    renderMode: job.renderSpec?.mode || null,
    freeRenderDiagnostics,
    profile: {
      dpi: job.profile.dpi,
      widthMm: job.profile.widthMm,
      heightMm: job.profile.heightMm,
      copies: job.profile.copies
    }
  });
  console.log('[PRINT_JOB_RECEIVED]', JSON.stringify(baseDiagnostics));
  let transportResult;
  if (config.type === 'network') {
    const sendNetwork = dependencies.socketOperation || socketOperation;
    await sendNetwork(config.host, config.port, content, 15000);
    transportResult = {
      printerName: `${config.host}:${config.port}`,
      bytesSent: content.length,
      exitCode: 0,
      stderr: '',
      spoolAccepted: true
    };
  } else {
    const printers = dependencies.printers || null;
    const queueResolution = await assertWindowsDestination(config, printers);
    writeRuntimeLog('PRINTER_RESOLUTION', {
      jobId,
      requestedPrinterName: queueResolution.requestedPrinterName,
      matchedPrinterName: queueResolution.matchedPrinter.name,
      matchType: queueResolution.matchType
    });
    if (driverMode) {
      const sendDriver = dependencies.printWindowsDriverImage || printWindowsDriverImage;
      transportResult = await sendDriver(queueResolution.matchedPrinter.name, content, job.renderSpec);
    } else {
      const sendWindowsRaw = dependencies.printWindowsRaw || printWindowsRaw;
      transportResult = await sendWindowsRaw(
        queueResolution.matchedPrinter.name,
        content,
        { timeoutMs: 15000 }
      );
    }
  }
  if (lastLabelImage && transportResult?.placement) lastLabelImage.placement = transportResult.placement;
  const placementNote = driverMode && transportResult?.placement
    ? describePlacement(transportResult.placement, job.renderSpec)
    : '';
  const result = {
    success: true,
    code: driverMode ? 'DRIVER_PRINT_ACCEPTED' : 'RAW_PRINT_ACCEPTED',
    jobId,
    provider: 'lmd-totem-helper',
    printedAt: new Date().toISOString(),
    message: [
      driverMode ? 'Etiqueta enviada pelo driver do Windows.' : 'Trabalho enviado para a impressora.',
      ...describeRenderWarnings(job.renderSpec, freeRenderDiagnostics),
      placementNote
    ].filter(Boolean).join(' '),
    warnings: describeRenderWarnings(job.renderSpec, freeRenderDiagnostics),
    language: config.language,
    durationMs: Date.now() - startedAt,
    renderedMode: freeRenderDiagnostics?.mode || 'RAW_PASSTHROUGH',
    renderDiagnostics: freeRenderDiagnostics,
    ...transportResult
  };
  if (result.spoolAccepted !== true || result.bytesSent !== content.length) {
    throw createPrintError(
      'RAW_PRINT_NOT_ACCEPTED',
      'O spooler nao confirmou o envio completo dos bytes RAW.',
      { ...result, success: false, spoolAccepted: false }
    );
  }
  writeRuntimeLog('RAW_PROCESS_EXITED', result);
  writeRuntimeLog('PRINT_SUCCESS', result);
  console.log('[PRINT_JOB_RESULT]', JSON.stringify(result));
  return result;
}

function wantsHtml(req) {
  return /text\/html/i.test(String(req.headers.accept || ''));
}

function sendHtml(res, html) {
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data: 'self'"
  });
  res.end(html);
}

// Pagina que a pessoa ve ao abrir http://127.0.0.1:3210 no navegador do computador do evento.
function buildStatusPage() {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>LMD Robô de Impressão</title>
<style>
  :root { --bg:#f3f6fb; --card:#fff; --line:#e3e9f2; --text:#0f172a; --muted:#64748b; --primary:#2563eb; --ok:#16a34a; --bad:#dc2626; --warn:#d97706; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:15px/1.5 "Segoe UI", system-ui, -apple-system, sans-serif; }
  main { width:min(760px, 100%); margin:0 auto; padding:24px 16px 48px; display:grid; gap:16px; }
  .brand { display:flex; align-items:center; gap:12px; padding:4px 2px; }
  .brand strong { display:block; font-size:17px; letter-spacing:-.01em; }
  .brand small { color:var(--muted); font-size:13px; }
  .live { margin-left:auto; display:inline-flex; align-items:center; gap:8px; padding:6px 12px; border-radius:999px; background:#dcfce7; color:#166534; font-size:13px; font-weight:600; }
  .live i { width:8px; height:8px; border-radius:50%; background:var(--ok); animation:pulse 1.6s infinite; }
  .live.off { background:#fee2e2; color:#991b1b; } .live.off i { background:var(--bad); animation:none; }
  @keyframes pulse { 0% { box-shadow:0 0 0 0 rgba(22,163,74,.5); } 70% { box-shadow:0 0 0 8px rgba(22,163,74,0); } 100% { box-shadow:0 0 0 0 rgba(22,163,74,0); } }
  .stats { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:8px; margin-top:16px; }
  .stat { padding:12px; border-radius:12px; background:#f6f8fc; }
  .stat b { display:block; font-size:22px; letter-spacing:-.02em; }
  .stat span { font-size:12.5px; color:var(--muted); }
  .lastline { margin-top:10px; font-size:13px; color:var(--muted); }
  @media (max-width:520px) { .stats { grid-template-columns:1fr 1fr; } .stats .stat:last-child { grid-column:1 / -1; } }
  .card { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:20px 22px; }
  .hero { display:flex; gap:16px; align-items:center; }
  .badge { width:56px; height:56px; flex:0 0 56px; border-radius:16px; display:grid; place-items:center; background:#dcfce7; color:var(--ok); font-size:28px; font-weight:700; }
  .hero.is-off .badge { background:#fee2e2; color:var(--bad); }
  h1 { margin:0; font-size:22px; letter-spacing:-.01em; }
  h2 { margin:0 0 4px; font-size:16px; }
  p { margin:0; color:var(--muted); }
  .done { display:none; border-color:#bbf7d0; background:#f0fdf4; }
  .done.show { display:block; }
  .done strong { color:#166534; }
  .meta { display:flex; flex-wrap:wrap; gap:8px 20px; margin-top:12px; font-size:13px; color:var(--muted); }
  .meta b { color:var(--text); font-weight:600; }
  .head { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:12px; }
  button { font:inherit; font-weight:600; font-size:14px; border-radius:10px; padding:8px 14px; cursor:pointer; border:1px solid var(--line); background:#fff; color:var(--text); }
  button:hover { border-color:#cfd8e6; background:#f8fafc; }
  button.primary { background:var(--primary); border-color:var(--primary); color:#fff; }
  button:disabled { opacity:.55; cursor:wait; }
  ul { list-style:none; margin:0; padding:0; display:grid; gap:8px; }
  li { display:grid; grid-template-columns:1fr auto; gap:4px 12px; align-items:center; padding:12px 14px; border:1px solid var(--line); border-radius:12px; }
  li .name { font-weight:600; overflow-wrap:anywhere; }
  li .sub { font-size:13px; color:var(--muted); }
  li .result { grid-column:1 / -1; font-size:13px; }
  .tag { display:inline-block; font-size:12px; font-weight:600; padding:1px 8px; border-radius:999px; background:#eef2f8; color:var(--muted); margin-left:6px; }
  .tag.ready { background:#dcfce7; color:#166534; }
  .ok { color:var(--ok); } .bad { color:var(--bad); } .warn { color:var(--warn); }
  ol { margin:8px 0 0; padding-left:20px; color:var(--muted); }
  ol li { display:list-item; border:0; padding:2px 0; }
  .empty { padding:14px; border:1px dashed #cfd8e6; border-radius:12px; color:var(--muted); }
  footer { text-align:center; font-size:12.5px; color:var(--muted); }
</style>
</head>
<body>
<main>
  <header class="brand">
    <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0ea5e9"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs><rect x="2" y="2" width="60" height="60" rx="14" fill="url(#g)"/><rect x="21" y="13" width="22" height="13" rx="2" fill="none" stroke="#fff" stroke-width="3"/><rect x="13" y="24" width="38" height="19" rx="5" fill="#fff"/><rect x="21" y="37" width="22" height="16" rx="2" fill="#fff"/><rect x="24" y="41" width="16" height="2" fill="#2563eb"/><rect x="24" y="46" width="11" height="2" fill="#2563eb"/><circle cx="44" cy="30" r="2.2" fill="#10b981"/></svg>
    <div><strong>LMD Robô de Impressão</strong><small>Imprime as etiquetas do credenciamento neste computador</small></div>
    <span class="live" id="live"><i></i><span id="liveText">Ativo</span></span>
  </header>

  <section class="card done" id="done">
    <strong>Instalação concluída.</strong>
    <p>O robô de impressão já está rodando e vai abrir sozinho sempre que o Windows iniciar. Você pode fechar esta página.</p>
  </section>

  <section class="card">
    <div class="hero" id="hero">
      <div class="badge" id="badge">✓</div>
      <div>
        <h1 id="title">Robô de impressão ativo</h1>
        <p id="subtitle">Este computador está pronto para imprimir as etiquetas do credenciamento.</p>
      </div>
    </div>
    <div class="meta">
      <span>Versão <b id="version">-</b></span>
      <span>Endereço <b>http://127.0.0.1:${PORT}</b></span>
      <span>Verificado às <b id="checkedAt">-</b></span>
    </div>
    <div class="stats">
      <div class="stat"><b id="printed">0</b><span>etiquetas impressas</span></div>
      <div class="stat"><b id="failed">0</b><span>falhas</span></div>
      <div class="stat"><b id="since">-</b><span>ligado desde</span></div>
    </div>
    <p class="lastline" id="lastLine">Nenhuma etiqueta impressa desde que o robô foi ligado.</p>
  </section>

  <section class="card">
    <div class="head">
      <div>
        <h2>Impressoras deste computador</h2>
        <p>Use “Verificar” para confirmar que o Windows encontra a impressora.</p>
      </div>
      <button id="reload">Atualizar</button>
    </div>
    <ul id="printers"><li class="empty">Carregando impressoras...</li></ul>
  </section>

  <section class="card" id="lastLabelCard" style="display:none">
    <h2>Última etiqueta desenhada</h2>
    <p id="lastLabelInfo">É exatamente isto que o robô mandou para a impressora.</p>
    <img id="lastLabelImg" alt="Última etiqueta" style="display:block;width:100%;max-width:520px;margin-top:12px;border:1px solid var(--line);border-radius:8px;image-rendering:pixelated;background:#fff">
  </section>

  <section class="card">
    <h2>Próximo passo</h2>
    <ol>
      <li>No painel, abra <b>Totem › Impressora</b>.</li>
      <li>Clique em <b>Conectar</b> e escolha a impressora de etiquetas na lista.</li>
      <li>Clique em <b>Imprimir teste</b> para conferir a etiqueta.</li>
    </ol>
  </section>

  <footer>LMD Robô de Impressão · funciona só neste computador, sem acesso pela internet.</footer>
</main>
<script>
(function () {
  var params = new URLSearchParams(location.search);
  if (params.get('instalado') === '1') document.getElementById('done').classList.add('show');

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function setOnline(data) {
    document.getElementById('version').textContent = data && data.version ? data.version : '-';
    document.getElementById('checkedAt').textContent = new Date().toLocaleTimeString('pt-BR');
    var off = !data;
    document.getElementById('hero').classList.toggle('is-off', off);
    document.getElementById('badge').textContent = off ? '!' : '✓';
    document.getElementById('title').textContent = off ? 'Robô de impressão parado' : 'Robô de impressão ativo';
    document.getElementById('live').classList.toggle('off', off);
    document.getElementById('liveText').textContent = off ? 'Parado' : 'Ativo';
    var activity = data && data.activity;
    if (activity) {
      document.getElementById('printed').textContent = activity.printed;
      document.getElementById('failed').textContent = activity.failed;
      document.getElementById('since').textContent = new Date(activity.startedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      var last = activity.last;
      var line = document.getElementById('lastLine');
      if (last) {
        var when = new Date(last.at).toLocaleTimeString('pt-BR');
        line.className = 'lastline ' + (last.success ? 'ok' : 'bad');
        line.textContent = last.success
          ? 'Última etiqueta impressa às ' + when + (last.printer ? ' em ' + last.printer : '') + '.'
          : 'A última etiqueta não saiu (' + when + '): ' + String(last.message || 'erro na impressora').replace(/\.+$/, '') + '.';
      }
    }
    document.getElementById('subtitle').textContent = off
      ? 'Abra o LMD Printer Helper pelo menu Iniciar ou reinicie o computador.'
      : 'Este computador está pronto para imprimir as etiquetas do credenciamento.';
  }

  function verify(printer, button, result) {
    button.disabled = true;
    result.className = 'result';
    result.textContent = 'Verificando...';
    fetch('/printer/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ printerConfig: { type: 'windows', printerName: printer.name } }) })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        result.className = 'result ' + (data.success ? 'ok' : 'bad');
        result.textContent = data.success ? 'Tudo certo: o Windows aceitou a impressora.' : (data.message || 'Não foi possível falar com a impressora.');
      })
      .catch(function () { result.className = 'result bad'; result.textContent = 'O robô não respondeu. Atualize a página.'; })
      .then(function () { button.disabled = false; });
  }

  function renderPrinters(list) {
    var ul = document.getElementById('printers');
    ul.innerHTML = '';
    if (!list.length) { ul.appendChild(el('li', 'empty', 'Nenhuma impressora instalada no Windows. Instale o driver da impressora de etiquetas e clique em Atualizar.')); return; }
    list.forEach(function (printer) {
      var li = el('li');
      var info = el('div');
      var name = el('div', 'name', printer.name);
      if (printer.default) name.appendChild(el('span', 'tag', 'padrão'));
      name.appendChild(el('span', 'tag' + (printer.status === 'ready' ? ' ready' : ''), printer.status === 'ready' ? 'pronta' : (printer.status || 'desconhecido')));
      info.appendChild(name);
      info.appendChild(el('div', 'sub', [printer.shared ? 'Compartilhada' : 'Local', printer.portName, printer.driverName].filter(Boolean).join(' · ')));
      var button = el('button', '', 'Verificar');
      var result = el('div', 'result');
      button.addEventListener('click', function () { verify(printer, button, result); });
      li.appendChild(info); li.appendChild(button); li.appendChild(result);
      ul.appendChild(li);
    });
  }

  function load() {
    fetch('/health').then(function (r) { return r.json(); }).then(setOnline).catch(function () { setOnline(null); });
    fetch('/printers').then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data.success) throw new Error(data.message);
        renderPrinters((data.data && data.data.printers) || []);
      })
      .catch(function (error) {
        var ul = document.getElementById('printers');
        ul.innerHTML = '';
        ul.appendChild(el('li', 'empty bad', (error && error.message) || 'Não foi possível listar as impressoras.'));
      });
  }

  var lastLabelAt = '';
  function loadLastLabel() {
    fetch('/last-label').then(function (r) { return r.json(); }).then(function (body) {
      var info = body && body.data;
      if (!info || info.at === lastLabelAt) return;
      lastLabelAt = info.at;
      document.getElementById('lastLabelCard').style.display = '';
      document.getElementById('lastLabelImg').src = '/last-label.bmp?t=' + encodeURIComponent(info.at);
      var text = 'Gerada às ' + new Date(info.at).toLocaleTimeString('pt-BR') + (info.printer ? ' para ' + info.printer : '') + '. Itens: ' + (info.elements || []).join(', ') + '.';
      if (info.placement) text += ' Papel do driver: ' + info.placement.pageWidthMm + ' x ' + info.placement.pageHeightMm + ' mm, escala ' + Math.round(info.placement.scale * 100) + '%.';
      document.getElementById('lastLabelInfo').textContent = text;
    }).catch(function () {});
  }
  loadLastLabel();
  setInterval(loadLastLabel, 5000);

  document.getElementById('reload').addEventListener('click', load);
  load();
  setInterval(function () {
    fetch('/health').then(function (r) { return r.json(); }).then(setOnline).catch(function () { setOnline(null); });
  }, 5000);
})();
</script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const origin = String(req.headers.origin || '').trim();
  if (origin && !allowedOrigins.has(origin)) return send(res, 403, { success: false, code: 'ORIGIN_NOT_ALLOWED', message: 'Origem nao autorizada no LMD Totem Helper.' });
  if (req.method === 'OPTIONS') return send(res, 204, {});
  try {
    const pathname = String(req.url || '/').split('?')[0];
    if (req.method === 'GET' && (pathname === '/status' || (pathname === '/' && wantsHtml(req)))) return sendHtml(res, buildStatusPage());
    if (req.method === 'GET' && pathname === '/last-label.bmp') {
      if (!lastLabelImage) return send(res, 404, { success: false, code: 'NO_LABEL_YET', message: 'Nenhuma etiqueta desenhada ainda.' });
      res.writeHead(200, { 'content-type': 'image/bmp', 'cache-control': 'no-store' });
      return res.end(lastLabelImage.bmp);
    }
    if (req.method === 'GET' && pathname === '/last-label') {
      return send(res, 200, { success: true, data: lastLabelImage ? { at: lastLabelImage.at, printer: lastLabelImage.printer, mode: lastLabelImage.mode, placement: lastLabelImage.placement, elements: lastLabelImage.elements } : null });
    }
    if (req.method === 'GET' && (pathname === '/' || pathname === '/health')) return send(res, 200, buildRuntimeStatus(req));
    if (req.method === 'GET' && req.url === '/printers') return send(res, 200, { success: true, data: { printers: await listWindowsPrinters() } });
    if (req.method === 'POST' && req.url === '/printer/test') {
      const body = await readJson(req);
      const result = await testPrinter(body);
      return send(res, 200, result);
    }
    if (req.method === 'POST' && req.url === '/render/free-test') {
      const rendered = await renderFreeLayoutBitmap(buildFreeRenderSelfTestSpec());
      return send(res, 200, {
        success: true,
        code: 'FREE_RENDER_SELF_TEST_OK',
        data: rendered.diagnostics
      });
    }
    if (req.method === 'GET' && req.url.startsWith('/print/status')) {
      const requestUrl = new URL(req.url, `http://${HOST}:${PORT}`);
      const jobId = String(requestUrl.searchParams.get('jobId') || '').trim();

      if (!jobId) {
        return send(res, 400, {
          success: false,
          code: 'JOB_ID_REQUIRED',
          message: 'Informe o jobId.'
        });
      }

      const remembered = getRememberedPrintJob(jobId);
      return send(res, 200, {
        success: true,
        data: remembered || {
          found: false,
          jobId,
          state: 'unknown',
          result: null
        }
      });
    }

    if (req.method === 'POST' && req.url === '/print') {
      const body = await readJson(req);
      const jobId = String(body?.id || body?.jobId || '').trim();

      rememberPrintJob(jobId, 'processing', null);

      try {
        const result = await printJob(body);
        rememberPrintJob(jobId, 'success', result);
        recordPrintActivity(true, { printer: result.printerName || null, message: result.message });
        return send(res, 200, result);
      } catch (error) {
        recordPrintActivity(false, { printer: body?.printJob?.destination?.printerName || body?.printJob?.destination?.host || null, message: error.message });
        rememberPrintJob(jobId, 'failed', {
          success: false,
          code: error.code || 'LOCAL_PRINT_ERROR',
          message: error.message || 'Falha no servico de impressao local.',
          ...(error.details || {})
        });
        throw error;
      }
    }
    return send(res, 404, { success: false, code: 'NOT_FOUND', message: 'Endpoint nao encontrado.' });
  } catch (error) {
    const failure = {
      success: false,
      code: error.code || 'LOCAL_PRINT_ERROR',
      message: error.message || 'Falha no servico de impressao local.',
      ...(error.details || {})
    };
    writeRuntimeLog('PRINT_ERROR', failure);
    console.error('[PRINT_JOB_ERROR]', JSON.stringify(failure));
    return send(res, 422, failure);
  }
});

function visibleShortcutPaths() {
  const appData = process.env.APPDATA;
  const userProfile = process.env.USERPROFILE;
  const paths = [];
  if (appData) paths.push(path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'LMD Robo de Impressao.lnk'));
  if (userProfile) paths.push(path.join(userProfile, 'Desktop', 'LMD Robo de Impressao.lnk'));
  return paths;
}

async function installPackagedHelper() {
  const localAppData = process.env.LOCALAPPDATA;
  const appData = process.env.APPDATA;
  if (!localAppData || !appData) throw new Error('Nao foi possivel localizar o perfil do usuario Windows.');
  const installDir = path.join(localAppData, 'Programs', 'LMD Printer Helper');
  const scriptsDir = path.join(installDir, 'scripts');
  const configDir = path.join(installDir, 'config');
  const startupDir = path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
  const installedExe = path.join(installDir, 'LMD-Printer-Helper.exe');
  const uninstallExe = path.join(installDir, 'uninstall.exe');
  const shortcutPath = path.join(startupDir, 'LMD Printer Helper.lnk');
  await execFileAsync('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-Command',
    `$helperPids = @(Get-NetTCPConnection -State Listen -LocalPort ${PORT} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique); `
      + `$helperPids += @(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '${installedExe.replace(/'/g, "''")}' } | Select-Object -ExpandProperty ProcessId); `
      + `$helperPids | Where-Object { $_ -and $_ -ne ${process.pid} } | Sort-Object -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }; `
      + 'Start-Sleep -Milliseconds 500'
  ], { windowsHide: true, maxBuffer: 1024 * 128 });
  await fs.mkdir(installDir, { recursive: true });
  await fs.mkdir(scriptsDir, { recursive: true });
  await fs.mkdir(configDir, { recursive: true });
  await fs.mkdir(LOG_DIR, { recursive: true });
  await fs.mkdir(startupDir, { recursive: true });
  await fs.copyFile(process.execPath, installedExe);
  await fs.copyFile(process.execPath, uninstallExe);
  const rawScript = require('node:sea').getAsset('send-raw.ps1');
  const iconFile = path.join(installDir, 'helper.ico');
  try {
    await fs.writeFile(iconFile, Buffer.from(require('node:sea').getAsset('helper.ico')));
  } catch (error) {
    writeRuntimeLog('icon_write_error', { error: error.message });
  }
  await fs.writeFile(path.join(scriptsDir, 'send-raw.ps1'), Buffer.from(rawScript));
  await fs.writeFile(path.join(scriptsDir, 'start-hidden.ps1'), [
    '$ErrorActionPreference = "Stop"',
    '$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path',
    '$AppDir = Split-Path -Parent $ScriptDir',
    '$ExePath = Join-Path $AppDir "LMD-Printer-Helper.exe"',
    'if (-not (Test-Path -LiteralPath $ExePath)) { throw "Executavel do LMD Printer Helper nao encontrado: $ExePath" }',
    'Start-Process -FilePath $ExePath -WorkingDirectory $AppDir -WindowStyle Hidden'
  ].join('\r\n'), 'utf8');
  const configFile = path.join(configDir, '.env');
  if (!fsSync.existsSync(configFile)) await fs.writeFile(configFile, DEFAULT_ENV);
  const shortcutScript = path.join(os.tmpdir(), `lmd-helper-shortcut-${process.pid}.ps1`);
  // Atalhos: inicializacao do Windows, menu Iniciar e area de trabalho (abrir de novo mostra o status).
  const shortcutTargets = [shortcutPath, ...visibleShortcutPaths()];
  await fs.writeFile(shortcutScript, [
    '$shell = New-Object -ComObject WScript.Shell',
    ...shortcutTargets.flatMap((target) => [
      `$shortcut = $shell.CreateShortcut('${target.replace(/'/g, "''")}')`,
      `$shortcut.TargetPath = '${installedExe.replace(/'/g, "''")}'`,
      `$shortcut.WorkingDirectory = '${installDir.replace(/'/g, "''")}'`,
      "$shortcut.Description = 'LMD Robo de Impressao'",
      `if (Test-Path -LiteralPath '${iconFile.replace(/'/g, "''")}') { $shortcut.IconLocation = '${iconFile.replace(/'/g, "''")}' }`,
      '$shortcut.WindowStyle = 7',
      '$shortcut.Save()'
    ])
  ].join('\r\n'), 'utf8');
  await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', shortcutScript], { windowsHide: true });
  await fs.rm(shortcutScript, { force: true });
  await fs.rm(path.join(startupDir, 'LMD Printer Helper.vbs'), { force: true });
  const child = require('node:child_process').spawn(installedExe, [], {
    cwd: installDir,
    detached: true,
    stdio: 'ignore',
    windowsHide: true
  });
  child.unref();
  writeRuntimeLog('installed', { installDirectory: installDir, shortcutPath });
  console.log(`LMD Printer Helper instalado em ${installDir}`);
  // Sem janela de instalador: abrimos a pagina de status para a pessoa ver que deu certo.
  const online = await waitForHelperOnline(15000);
  openInBrowser(`http://${HOST}:${PORT}/status${online ? '?instalado=1' : ''}`);
}

function waitForHelperOnline(timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const attempt = () => {
      const request = http.get({ host: HOST, port: PORT, path: '/health', timeout: 1500 }, (response) => {
        response.resume();
        if (response.statusCode === 200) return resolve(true);
        retry();
      });
      request.on('timeout', () => request.destroy());
      request.on('error', retry);
    };
    const retry = () => (Date.now() > deadline ? resolve(false) : setTimeout(attempt, 500));
    attempt();
  });
}

function openInBrowser(url) {
  if (process.platform !== 'win32') return;
  try {
    const child = require('node:child_process').spawn('explorer.exe', [url], { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', (error) => writeRuntimeLog('open_browser_error', { error: error.message }));
    child.unref();
  } catch (error) {
    writeRuntimeLog('open_browser_error', { error: error.message });
  }
}

// Icone na bandeja do Windows (perto do relogio) com o status e atalhos.
// E um PowerShell separado: se ele falhar, a impressao continua funcionando.
function buildTrayScript() {
  const esc = (value) => String(value).replace(/'/g, "''");
  const iconFile = path.join(runtimeRoot, 'helper.ico');
  return [
    '$ErrorActionPreference = "Stop"',
    `$trayLog = '${esc(path.join(LOG_DIR, 'tray.log'))}'`,
    'function Write-TrayLog([string]$text) { try { Add-Content -LiteralPath $trayLog -Value ((Get-Date).ToString("s") + " " + $text) } catch {} }',
    'trap { Write-TrayLog ("erro: " + $_.Exception.Message + " (linha " + $_.InvocationInfo.ScriptLineNumber + ")"); exit 1 }',
    'Add-Type -AssemblyName System.Windows.Forms',
    'Add-Type -AssemblyName System.Drawing',
    `$helperPid = ${process.pid}`,
    `$statusUrl = 'http://${HOST}:${PORT}/status'`,
    `$healthUrl = 'http://${HOST}:${PORT}/health'`,
    `$logDir = '${esc(LOG_DIR)}'`,
    `$iconFile = '${esc(iconFile)}'`,
    `$exeFile = '${esc(process.execPath)}'`,
    '$tray = New-Object System.Windows.Forms.NotifyIcon',
    // Sem icone o Windows nao mostra nada na bandeja: tenta o nosso, depois o do .exe, depois o padrao.
    'try { $tray.Icon = New-Object System.Drawing.Icon($iconFile, 16, 16) } catch { Write-TrayLog ("icone proprio falhou: " + $_.Exception.Message) }',
    'if (-not $tray.Icon) { try { $tray.Icon = [System.Drawing.Icon]::ExtractAssociatedIcon($exeFile) } catch {} }',
    'if (-not $tray.Icon) { $tray.Icon = [System.Drawing.SystemIcons]::Application }',
    '$tray.Text = "LMD Robo de Impressao - ativo"',
    '$menu = New-Object System.Windows.Forms.ContextMenuStrip',
    '$itemStatus = $menu.Items.Add("Robo de impressao ativo")',
    '$itemStatus.Enabled = $false',
    '$itemCount = $menu.Items.Add("Nenhuma etiqueta impressa ainda")',
    '$itemCount.Enabled = $false',
    '[void]$menu.Items.Add("-")',
    '$itemOpen = $menu.Items.Add("Abrir painel do robo")',
    '$itemOpen.Font = New-Object System.Drawing.Font($itemOpen.Font, [System.Drawing.FontStyle]::Bold)',
    '$itemOpen.add_Click({ Start-Process $statusUrl })',
    '$itemLogs = $menu.Items.Add("Abrir pasta de logs")',
    '$itemLogs.add_Click({ Start-Process explorer.exe $logDir })',
    '[void]$menu.Items.Add("-")',
    '$itemQuit = $menu.Items.Add("Encerrar robo de impressao")',
    '$itemQuit.add_Click({',
    '  $answer = [System.Windows.Forms.MessageBox]::Show("Sem o robo, o Totem para de imprimir etiquetas. Encerrar mesmo assim?", "LMD Robo de Impressao", "YesNo", "Warning")',
    '  if ($answer -eq "Yes") { Stop-Process -Id $helperPid -Force; $tray.Visible = $false; [System.Windows.Forms.Application]::Exit() }',
    '})',
    '$tray.ContextMenuStrip = $menu',
    '$tray.add_MouseClick({ param($sender, $e) if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) { Start-Process $statusUrl } })',
    '$tray.add_BalloonTipClicked({ Start-Process $statusUrl })',
    '$tray.Visible = $true',
    'Write-TrayLog "icone na bandeja exibido"',
    '$tray.ShowBalloonTip(6000, "Robo de impressao ativo", "Pronto para imprimir as etiquetas do credenciamento. Clique aqui para ver o status.", [System.Windows.Forms.ToolTipIcon]::Info)',
    '$script:lastAt = ""',
    '$script:wasOnline = $true',
    '$timer = New-Object System.Windows.Forms.Timer',
    '$timer.Interval = 5000',
    '$timer.add_Tick({',
    '  $ErrorActionPreference = "Continue"',
    '  if (-not (Get-Process -Id $helperPid -ErrorAction SilentlyContinue)) { $tray.Visible = $false; [System.Windows.Forms.Application]::Exit(); return }',
    '  try {',
    '    $health = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 3',
    '    $printed = [int]$health.activity.printed',
    '    $failed = [int]$health.activity.failed',
    '    $tray.Text = "LMD Robo de Impressao - ativo ($printed impressas)"',
    '    $itemStatus.Text = "Robo de impressao ativo"',
    '    $itemCount.Text = if ($printed -eq 0 -and $failed -eq 0) { "Nenhuma etiqueta impressa ainda" } else { "$printed etiqueta(s) impressa(s), $failed falha(s)" }',
    '    if (-not $script:wasOnline) { $tray.ShowBalloonTip(4000, "Robo de impressao voltou", "As etiquetas voltaram a ser impressas.", [System.Windows.Forms.ToolTipIcon]::Info) }',
    '    $script:wasOnline = $true',
    '    $last = $health.activity.last',
    '    if ($last -and $last.at -ne $script:lastAt) {',
    '      $script:lastAt = $last.at',
    '      if (-not $last.success) {',
    '        $msg = if ($last.message) { [string]$last.message } else { "Confira se a impressora esta ligada e com etiquetas." }',
    '        if ($msg.Length -gt 200) { $msg = $msg.Substring(0, 200) }',
    '        $tray.ShowBalloonTip(8000, "A etiqueta nao saiu", $msg, [System.Windows.Forms.ToolTipIcon]::Error)',
    '      }',
    '    }',
    '  } catch {',
    '    $tray.Text = "LMD Robo de Impressao - sem resposta"',
    '    $itemStatus.Text = "Robo de impressao sem resposta"',
    '    $script:wasOnline = $false',
    '  }',
    '})',
    '$timer.Start()',
    '$ErrorActionPreference = "Continue"',
    '[System.Windows.Forms.Application]::Run()',
    '$tray.Dispose()'
  ].join('\r\n');
}

function startTrayIcon() {
  if (process.platform !== 'win32' || !packagedRuntime || process.env.LMD_HELPER_TRAY === '0') return;
  try {
    fsSync.mkdirSync(LOG_DIR, { recursive: true });
    const trayScript = path.join(LOG_DIR, 'tray.ps1');
    fsSync.writeFileSync(trayScript, `\ufeff${buildTrayScript()}`, 'utf8');
    const child = require('node:child_process').spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', trayScript], { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', (error) => writeRuntimeLog('tray_error', { error: error.message }));
    child.on('exit', (code) => writeRuntimeLog('tray_exit', { code }));
    writeRuntimeLog('tray_started', { pid: child.pid });
    child.unref();
  } catch (error) {
    writeRuntimeLog('tray_error', { error: error.message });
  }
}

async function uninstallPackagedHelper() {
  const localAppData = process.env.LOCALAPPDATA;
  const appData = process.env.APPDATA;
  const installDir = path.resolve(localAppData, 'Programs', 'LMD Printer Helper');
  const allowedRoot = `${path.resolve(localAppData, 'Programs')}\\`;
  if (!installDir.toLowerCase().startsWith(allowedRoot.toLowerCase())) throw new Error('Diretorio de desinstalacao invalido.');
  const shortcutPath = path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'LMD Printer Helper.lnk');
  await fs.rm(shortcutPath, { force: true });
  for (const visible of visibleShortcutPaths()) await fs.rm(visible, { force: true });
  const installedExe = path.join(installDir, 'LMD-Printer-Helper.exe');
  await execFileAsync('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-Command',
    `Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '${installedExe.replace(/'/g, "''")}' -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`
  ], { windowsHide: true });
  const cleanupScript = path.join(LOG_DIR, `uninstall-${process.pid}.ps1`);
  await fs.mkdir(LOG_DIR, { recursive: true });
  await fs.writeFile(cleanupScript, [
    `Wait-Process -Id ${process.pid} -ErrorAction SilentlyContinue`,
    `Remove-Item -LiteralPath '${installDir.replace(/'/g, "''")}' -Recurse -Force -ErrorAction SilentlyContinue`
  ].join('\r\n'), 'utf8');
  const child = require('node:child_process').spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', cleanupScript], { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  writeRuntimeLog('uninstall_requested', { installDirectory: installDir });
}

const executableName = path.basename(process.execPath);
if (require.main === module && /setup/i.test(executableName)) {
  installPackagedHelper().catch((error) => {
    writeRuntimeLog('install_error', { error: error.message });
    console.error(`Falha na instalacao: ${error.message}`);
    process.exitCode = 1;
  });
} else if (require.main === module && /^uninstall\.exe$/i.test(executableName)) {
  uninstallPackagedHelper().catch((error) => {
    writeRuntimeLog('uninstall_error', { error: error.message });
    process.exitCode = 1;
  });
} else if (require.main === module) {
  process.on('uncaughtException', (error) => writeRuntimeLog('uncaught_exception', { error: error.stack || error.message }));
  process.on('unhandledRejection', (error) => writeRuntimeLog('unhandled_rejection', { error: error?.stack || String(error) }));
  server.on('error', async (error) => {
    writeRuntimeLog('startup_error', { error: error.stack || error.message });
    // Abriu de novo pelo atalho com o robo ja rodando: mostra a pagina de status e sai.
    if (error.code === 'EADDRINUSE' && await waitForHelperOnline(2000)) {
      openInBrowser(`http://${HOST}:${PORT}/status`);
      setTimeout(() => process.exit(0), 1500);
    }
  });
  server.listen(PORT, HOST, () => {
    writeRuntimeLog('started');
    startTrayIcon();
    console.log(`LMD Totem Helper ativo em http://${HOST}:${PORT}`);
  });
}

module.exports = {
  server,
  listWindowsPrinters,
  normalizePrinterName,
  resolveWindowsPrinter,
  resolvePrintJob,
  normalizePrintJob,
  decodeBase64Strict,
  parseRenderedBmpToMonochrome,
  buildFullBitmapTspl,
  renderFreeLayoutBitmap,
  normalizeConfig,
  testPrinter,
  printJob,
  printWindowsRaw,
  printWindowsDriverImage,
  monochromeToBmp,
  overlayQrBitmap,
  installPackagedHelper,
  buildStatusPage,
  buildTrayScript
};
