import React, { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import './App.css'
import { buildApiUrl } from './api'
import { sanitizeAssetUrl } from './assetUrl'
import { applyTotemTheme, loadTotemConfig } from './tenantLoader?v=20260728-bootstrap2'
import { normalizeTotemSettings } from '../../shared/totem/normalizeTotemSettings'
import {
  getLocalHelperStatus,
  isLocalPrintInProgress,
  printLocalJob,
  requestLocalHelperAccess,
  resetLocalHelperAccess
} from '../../shared/printing/localPrintHelper'

const SUCCESS_RESET_MS = 2000
const WARNING_RESET_MS = 3200
const PRINT_RESET_MS = 2500
const SCANNER_DEBOUNCE_MS = 400
const MAX_MANUAL_LOOKUP_LENGTH = 32
const NUMERIC_KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'backspace']

function buildVersionedAssetUrl(url, version) {
  const safeUrl = String(url || '').trim()
  const safeVersion = String(version || '').trim()

  if (
    !safeUrl
    || !safeVersion
    || safeUrl.startsWith('data:')
    || safeUrl.startsWith('blob:')
  ) {
    return safeUrl
  }

  return `${safeUrl}${safeUrl.includes('?') ? '&' : '?'}v=${encodeURIComponent(safeVersion)}`
}

function hexToRgbChannels(value) {
  const safeValue = String(value || '').trim().replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(safeValue)) {
    return '2 8 23'
  }

  const red = Number.parseInt(safeValue.slice(0, 2), 16)
  const green = Number.parseInt(safeValue.slice(2, 4), 16)
  const blue = Number.parseInt(safeValue.slice(4, 6), 16)
  return `${red} ${green} ${blue}`
}

function formatEventDate(value) {
  if (!value) return 'Horário não informado'

  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(new Date(value))
  } catch {
    return 'Horário não informado'
  }
}

function getCompanyContact(event, tenant) {
  const contact = event?.contact || event?.contactJson || {}
  const channels = [
    contact.responsible,
    contact.phone,
    contact.email,
    tenant?.company?.contact,
    tenant?.settings?.whatsapp,
    tenant?.settings?.senderEmail
  ].filter(Boolean)

  return channels.length ? channels.join(' | ') : ''
}

function getInitials(value) {
  const safeValue = String(value || '').trim()
  if (!safeValue) return 'T'

  return safeValue
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

function onlyDigits(value) {
  return String(value ?? '').replace(/\D/g, '')
}

function isLikelyQrPayload(value) {
  const safeValue = String(value || '').trim()

  return safeValue.startsWith('{')
    || safeValue.includes('/checkin/')
    || safeValue.includes('participantId')
    || safeValue.includes('securityToken')
    || (safeValue.includes('event=') && safeValue.includes('token='))
}

function extractSearchValue(scannedValue) {
  const rawValue = String(scannedValue ?? '').trim()

  if (!rawValue) {
    return ''
  }

  try {
    const parsed = JSON.parse(rawValue)

    return (
      onlyDigits(parsed?.document)
      || onlyDigits(parsed?.phone)
      || onlyDigits(parsed?.telephone)
      || String(
        parsed?.token
        || parsed?.securityToken
        || parsed?.participantId
        || ''
      ).trim()
    )
  } catch {
    // O formato novo nao usa JSON. Mantemos compatibilidade com legados sem exigir parse.
  }

  try {
    const url = rawValue.startsWith('http')
      ? new URL(rawValue)
      : (rawValue.startsWith('/checkin/') || (rawValue.includes('event=') && rawValue.includes('token=')))
        ? new URL(rawValue, 'https://totem.local')
        : null

    if (url) {
      return (
        onlyDigits(url.searchParams.get('document'))
        || onlyDigits(url.searchParams.get('phone'))
        || onlyDigits(url.searchParams.get('telephone'))
        || String(
          url.searchParams.get('token')
          || url.searchParams.get('securityToken')
          || url.searchParams.get('participant')
          || url.searchParams.get('participantId')
          || ''
        ).trim()
      )
    }
  } catch {
    // Ignora erros de URL e segue para o tratamento simples abaixo.
  }

  return onlyDigits(rawValue) || rawValue
}

function createFeedback({
  tone,
  title,
  headline = '',
  message,
  description = '',
  icon = 'info',
  autoResetMs = WARNING_RESET_MS,
  ...extra
}) {
  return {
    tone,
    title,
    headline,
    message,
    description,
    icon,
    autoResetMs,
    ...extra
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

async function buildQrDataUrl(value, width = 220) {
  if (!String(value || '').trim()) {
    return ''
  }

  return QRCode.toDataURL(String(value), {
    errorCorrectionLevel: 'M',
    margin: 1,
    width,
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  })
}

async function openManualLabelPrintWindow({ label, eventName, companyName }) {
  const previewData = label?.previewData || {}
  const participant = previewData.participant || {}
  const branding = previewData.branding || {}
  const printer = previewData.printer || {}
  const qr = previewData.qr || {}
  const fields = Array.isArray(previewData.fields) ? previewData.fields : []
  const qrDataUrl = await buildQrDataUrl(qr.value, 240)
  const resolvedLogoUrl = sanitizeAssetUrl(branding.logoUrl)
  const hasNameField = fields.some((field) => field?.key === 'name')
  const printWindow = window.open('', '_blank', 'width=720,height=520')

  if (!printWindow) {
    throw new Error('Não foi possível abrir a janela de impressão. Libere pop-ups neste navegador.')
  }

  const safeEventName = escapeHtml(eventName || previewData.event?.name || 'Evento')
  const safeCompanyName = escapeHtml(companyName || 'Empresa Teste')
  const safeParticipantName = escapeHtml(participant.name || 'Participante')
  const logoMarkup = resolvedLogoUrl
    ? `<img src="${escapeHtml(resolvedLogoUrl)}" alt="${safeEventName}" style="width:100%;height:100%;object-fit:contain;" />`
    : `<span style="font-weight:800;font-size:16px;color:#0f172a;">${escapeHtml(branding.logoFallback || 'EV')}</span>`
  const fieldsMarkup = fields.map((field) => `
    <div style="display:grid;gap:2px;">
      <span style="font-size:9px;letter-spacing:0.08em;text-transform:uppercase;color:#475569;">${escapeHtml(field.label)}</span>
      <strong style="font-size:12px;line-height:1.2;color:#0f172a;">${escapeHtml(field.value)}</strong>
    </div>
  `).join('')

  printWindow.document.open()
  printWindow.document.write(`
    <!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <title>Etiqueta - ${safeEventName}</title>
        <style>
          * { box-sizing: border-box; }
          body {
            margin: 0;
            padding: 24px;
            background: #f8fafc;
            font-family: "Segoe UI", Arial, sans-serif;
            color: #0f172a;
          }
          .sheet {
            width: min(100%, 560px);
            margin: 0 auto;
            padding: 20px;
            border: 1px solid #cbd5e1;
            border-radius: 18px;
            background: #ffffff;
          }
          .label {
            display: grid;
            grid-template-columns: minmax(0, 1fr) ${qrDataUrl ? '84px' : '1fr'};
            gap: 12px;
            width: 100%;
            aspect-ratio: ${printer.width || 100} / ${printer.height || 40};
            min-height: 180px;
            padding: 14px;
            border-radius: 16px;
            border: 1px solid #0f172a;
            overflow: hidden;
          }
          .main {
            display: grid;
            gap: 10px;
            align-content: start;
            min-width: 0;
          }
          .header {
            display: flex;
            align-items: center;
            gap: 10px;
            min-width: 0;
          }
          .logo {
            width: 42px;
            height: 26px;
            border-radius: 10px;
            background: #e2e8f0;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            flex: 0 0 auto;
          }
          .title {
            display: grid;
            gap: 2px;
            min-width: 0;
          }
          .title strong {
            font-size: 14px;
            line-height: 1.1;
          }
          .title small {
            font-size: 11px;
            color: #475569;
          }
          .fields {
            display: grid;
            gap: 6px;
            min-width: 0;
          }
          .qr {
            display: flex;
            align-items: center;
            justify-content: center;
            min-width: 0;
          }
          .qr img {
            width: 76px;
            height: 76px;
            object-fit: contain;
          }
          .footer {
            margin-top: 16px;
            display: grid;
            gap: 4px;
            text-align: center;
          }
          .footer strong {
            font-size: 14px;
          }
          .footer span {
            font-size: 12px;
            color: #475569;
          }
          @media print {
            body {
              padding: 0;
              background: #ffffff;
            }
            .sheet {
              width: 100%;
              border: 0;
              border-radius: 0;
              padding: 0;
            }
          }
        </style>
      </head>
      <body>
        <main class="sheet">
          <section class="label">
            <div class="main">
              <div class="header">
                <div class="logo">${logoMarkup}</div>
                <div class="title">
                  <strong>${safeEventName}</strong>
                  <small>${safeCompanyName}</small>
                </div>
              </div>
              <div class="fields">
                ${hasNameField ? '' : `
                  <div style="display:grid;gap:2px;">
                    <span style="font-size:9px;letter-spacing:0.08em;text-transform:uppercase;color:#475569;">Participante</span>
                    <strong style="font-size:13px;line-height:1.2;color:#0f172a;">${safeParticipantName}</strong>
                  </div>
                `}
                ${fieldsMarkup}
              </div>
            </div>
            ${qrDataUrl ? `<div class="qr"><img src="${qrDataUrl}" alt="QR Code da etiqueta" /></div>` : ''}
          </section>
          <div class="footer">
            <strong>Etiqueta pronta para impressao</strong>
            <span>Revise o dialogo do navegador e confirme a impressao.</span>
          </div>
        </main>
        <script>
          window.addEventListener('load', function () {
            setTimeout(function () {
              window.focus();
              window.print();
            }, 150);
          });
        </script>
      </body>
    </html>
  `)
  printWindow.document.close()
}

function TotemLabelPreview({ label }) {
  const [labelQrDataUrl, setLabelQrDataUrl] = useState('')
  const hasPrintableQr = Boolean(label?.previewData?.qr?.value)

  useEffect(() => {
    let active = true

    async function generateQr() {
      const qrValue = label?.previewData?.qr?.value || ''

      if (!qrValue) {
        setLabelQrDataUrl('')
        return
      }

      try {
        const nextDataUrl = await buildQrDataUrl(qrValue, 220)

        if (!active) return
        setLabelQrDataUrl(nextDataUrl)
      } catch {
        if (!active) return
        setLabelQrDataUrl('')
      }
    }

    generateQr()

    return () => {
      active = false
    }
  }, [label?.previewData?.qr?.value])

  if (!label?.enabled || !label?.previewData) {
    return null
  }

  const participant = label.previewData.participant || {}
  const event = label.previewData.event || {}
  const printer = label.previewData.printer || {}
  const branding = label.previewData.branding || {}
  const qr = label.previewData.qr || {}
  const fields = Array.isArray(label.previewData.fields) ? label.previewData.fields : []
  const aspectRatio = `${printer.width || 100} / ${printer.height || 40}`
  const labelLogoUrl = sanitizeAssetUrl(branding.logoUrl)

  return (
    <div className="totem-label-preview">
      <div className="totem-label-preview__viewport">
        <div
          className={`totem-label-preview__sheet ${hasPrintableQr ? 'has-qr' : 'has-no-qr'}`}
          style={{ aspectRatio }}
        >
          <div className="totem-label-preview__main">
            <div className="totem-label-preview__header">
              <div className="totem-label-preview__logo">
                {labelLogoUrl ? (
                  <img src={labelLogoUrl} alt={event.name || 'Evento'} />
                ) : (
                  <span>{branding.logoFallback || 'EV'}</span>
                )}
              </div>

              <div className="totem-label-preview__title-group">
                <strong>{event.name || 'Evento'}</strong>
                <small>{participant.name || 'Participante'}</small>
              </div>
            </div>

            <div className="totem-label-preview__fields">
              {fields.map((field) => (
                <div key={field.key} className="totem-label-preview__field">
                  <span>{field.label}</span>
                  <strong>{field.value}</strong>
                </div>
              ))}
            </div>
          </div>

          {hasPrintableQr ? (
            <div className="totem-label-preview__qr-panel">
              {labelQrDataUrl ? (
                <img src={labelQrDataUrl} alt={qr.label || 'QR Code da etiqueta'} />
              ) : (
                <div className="totem-label-preview__qr-placeholder">QR</div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {label.printed ? (
        <div className="totem-label-preview__status is-success">Etiqueta enviada para a impressora.</div>
      ) : null}
    </div>
  )
}

function FeedbackIcon({ name }) {
  const paths = {
    success: <path d="M6 12.5 10 16.5 18 8" />,
    warning: <><path d="M12 7v6" /><path d="M12 16.8h.01" /></>,
    error: <path d="M8 8l8 8M16 8l-8 8" />,
    info: <><path d="M12 11v6" /><path d="M12 7.2h.01" /></>
  }

  if (name === 'processing') {
    return <span className="totem-feedback-card__spinner" aria-hidden="true" />
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {paths[name] || paths.info}
    </svg>
  )
}

function FeedbackOverlay({
  feedback,
  processingState,
  onReprint,
  reprinting = false,
  onRequestHelperAccess,
  helperAccessRequesting = false,
  onManualPrint,
  manualPrinting = false
}) {
  if (!feedback && !processingState) return null

  const tone = processingState ? 'processing' : feedback?.tone || 'info'
  const icon = processingState ? 'processing' : feedback?.icon || 'info'
  const hasLabelPreview = !processingState && feedback?.tone === 'success' && feedback?.label?.enabled && feedback?.label?.previewData
  const canReprint = !processingState && feedback?.allowReprint && typeof onReprint === 'function'
  const canRequestHelperAccess = !processingState
    && feedback?.allowHelperAccess
    && typeof onRequestHelperAccess === 'function'
  const canManualPrint = !processingState && feedback?.allowManualPrint && typeof onManualPrint === 'function'

  return (
    <div className="totem-feedback-overlay" role="status" aria-live="polite">
      <div className={`totem-feedback-card totem-feedback-card--${tone} ${hasLabelPreview ? 'has-label-preview' : ''}`}>
        <div className={`totem-feedback-card__icon is-${icon}`}>
          <FeedbackIcon name={icon} />
        </div>

        <div className="totem-feedback-card__copy">
          <span className="totem-kicker">
            {processingState ? 'Processando' : feedback?.tone === 'success' ? 'Sucesso' : feedback?.tone === 'warning' ? 'Atenção' : 'Aviso'}
          </span>
          <h2>{processingState?.title || feedback?.title}</h2>
          {feedback?.headline ? <strong>{feedback.headline}</strong> : null}
          <p>{processingState?.message || feedback?.message}</p>
          {processingState?.description || feedback?.description ? (
            <small>{processingState?.description || feedback?.description}</small>
          ) : null}
        </div>

        {hasLabelPreview ? (
          <TotemLabelPreview label={feedback.label} />
        ) : null}

        {canReprint || canRequestHelperAccess || canManualPrint ? (
          <div className="totem-feedback-card__actions">
            {canManualPrint ? (
              <button type="button" className="totem-feedback-card__action is-primary" onClick={onManualPrint} disabled={manualPrinting}>
                {manualPrinting ? 'Abrindo impressão...' : 'Imprimir etiqueta'}
              </button>
            ) : null}
            {canReprint ? (
              <button type="button" className="totem-feedback-card__action" onClick={onReprint} disabled={reprinting}>
                {reprinting ? 'Reimprimindo...' : 'Tentar imprimir novamente'}
              </button>
            ) : null}
            {canRequestHelperAccess ? (
              <button type="button" className="totem-feedback-card__action is-quiet" onClick={onRequestHelperAccess} disabled={helperAccessRequesting}>
                {helperAccessRequesting ? 'Solicitando permissão...' : 'Liberar acesso ao robô de impressão'}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function mapTotemErrorToFeedback(error, currentEvent, tenant, normalizedSettings) {
  const code = error?.code || ''
  const genericContact = getCompanyContact(currentEvent, tenant)

  if (code === 'TOTEM_SEARCH_DISABLED' || code === 'TOTEM_SCANNER_DISABLED') {
    return createFeedback({
      tone: 'warning',
      icon: 'warning',
      title: 'Modo de identificação indisponível',
      message: error?.message || 'Use o modo de identificação configurado para este Totem.',
      description: genericContact
    })
  }

  if (code === 'TOTEM_SEARCH_NUMERIC_ONLY' || code === 'TOTEM_SEARCH_FIELD_NOT_CONFIGURED') {
    return createFeedback({
      tone: 'warning',
      icon: 'warning',
      title: 'Busca não disponível',
      message: error?.message || 'A busca numérica deste Totem não está pronta.',
      description: genericContact
    })
  }

  if (code === 'TOTEM_PARTICIPANT_LOOKUP_NOT_FOUND' || code === 'TOTEM_QR_NOT_FOUND') {
    return createFeedback({
      tone: 'error',
      icon: 'error',
      title: 'Não encontramos seu cadastro',
      message: normalizedSettings?.invalidQrMessage || 'Procure a equipe responsável pelo evento para localizar sua inscrição.',
      description: genericContact
    })
  }

  if (code.startsWith('TOTEM_INVALID_QR')) {
    return createFeedback({
      tone: 'error',
      icon: 'error',
      title: 'QR Code não reconhecido',
      message: 'Use o QR Code recebido na inscrição deste evento ou procure a equipe de apoio.',
      description: genericContact
    })
  }

  if (code === 'TOTEM_PARTICIPANT_LOOKUP_AMBIGUOUS') {
    return createFeedback({
      tone: 'warning',
      icon: 'warning',
      title: 'Encontramos mais de um cadastro',
      message: 'Procure a equipe responsável pelo evento para concluir o atendimento.',
      description: genericContact
    })
  }

  if (code === 'TOTEM_EVENT_CANCELLED') {
    return createFeedback({
      tone: 'warning',
      icon: 'warning',
      title: 'Evento indisponível',
      message: currentEvent?.cancelReason || 'Este evento foi cancelado pela organização.',
      description: genericContact
    })
  }

  return createFeedback({
    tone: 'error',
    icon: 'error',
    title: 'Leitura não concluída',
    message: error?.message || 'Tente novamente ou procure a equipe de apoio.',
    description: genericContact
  })
}

function formatSearchCopy(template, searchFieldLabel) {
  const safeTemplate = String(template || '')
  const safeLabel = String(searchFieldLabel || 'identificação')

  return safeTemplate
    .replaceAll('{campos}', safeLabel)
    .replaceAll('{campo}', safeLabel)
}

export default function App({ initialData }) {
  const tenant = initialData?.tenant || null
  const company = initialData?.company || null
  const events = Array.isArray(initialData?.events) ? initialData.events : []
  const requestedEventId = initialData?.requestedEventId || ''
  const tenantSlug = initialData?.tenantSlug || ''

  const [selectedEventId, setSelectedEventId] = useState(() => {
    if (events.some((event) => event.id === requestedEventId)) {
      return requestedEventId
    }

    return ''
  })
  const [configLoading, setConfigLoading] = useState(false)
  const [configError, setConfigError] = useState(initialData?.error || '')
  const [totemData, setTotemData] = useState(initialData?.totemData || null)
  const [manualValue, setManualValue] = useState('')
  const [manualKeypadOpen, setManualKeypadOpen] = useState(false)
  const [scannerValue, setScannerValue] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [manualPrinting, setManualPrinting] = useState(false)
  const [reprinting, setReprinting] = useState(false)
  const [helperAccessRequesting, setHelperAccessRequesting] = useState(false)
  const [localAccessGranted, setLocalAccessGranted] = useState(false)
  const [helperAccessError, setHelperAccessError] = useState('Acesso ao Helper ainda não autorizado.')
  const [processingState, setProcessingState] = useState(null)
  const [logoLoadFailed, setLogoLoadFailed] = useState(false)
  const [isOnline, setIsOnline] = useState(() => {
    if (typeof navigator === 'undefined') {
      return true
    }

    return navigator.onLine
  })

  const scannerInputRef = useRef(null)
  const manualInputRef = useRef(null)
  const scannerDebounceRef = useRef(null)
  const feedbackTimerRef = useRef(null)
  const processingTimerRef = useRef(null)
  const helperPollingRef = useRef(null)
  const helperPollRunningRef = useRef(false)
  const helperPageActiveRef = useRef(true)
  const printingJobIdsRef = useRef(new Set())
  const printedJobIdsRef = useRef(new Set())

  const selectedEvent = useMemo(
    () => events.find((event) => event.id === selectedEventId) || null,
    [events, selectedEventId]
  )

  useEffect(() => {
    if (!tenant || !selectedEventId) {
      setTotemData(null)
      return
    }

    if (totemData?.event?.id === selectedEventId) {
      return
    }

    let active = true

    async function fetchConfig() {
      setConfigLoading(true)
      setConfigError('')

      try {
        const nextData = await loadTotemConfig({
          tenantSlug,
          eventId: selectedEventId
        })

        if (!active) return

        setTotemData(nextData)
        applyTotemTheme(nextData?.tenant || tenant, nextData)
      } catch (error) {
        if (!active) return
        setConfigError(error.message || 'Não foi possível carregar a configuração do Totem.')
      } finally {
        if (active) setConfigLoading(false)
      }
    }

    fetchConfig()

    return () => {
      active = false
    }
  }, [selectedEventId, tenant, tenantSlug, totemData?.event?.id])

  useEffect(() => {
    const nextUrl = new URL(window.location.href)
    const hasPathToken = window.location.pathname.split('/').filter(Boolean).length > 0

    if (hasPathToken) {
      return
    }

    if (tenantSlug) {
      nextUrl.searchParams.set('tenant', tenantSlug)
    }

    if (selectedEventId) {
      nextUrl.searchParams.set('event', selectedEventId)
    } else {
      nextUrl.searchParams.delete('event')
    }

    window.history.replaceState({}, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`)
  }, [selectedEventId, tenantSlug])

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  function stopHelperPolling(reason = 'manual') {
    if (helperPollingRef.current !== null) {
      window.clearInterval(helperPollingRef.current)
      helperPollingRef.current = null
      console.log('[HELPER_POLLING_STOPPED]', { reason })
    }
  }

  async function pollHelper() {
    if (helperPollRunningRef.current || isLocalPrintInProgress()) return
    helperPollRunningRef.current = true
    try {
      await getLocalHelperStatus()
      if (!helperPageActiveRef.current) return
      setLocalAccessGranted(true)
      setHelperAccessError('')
    } catch (error) {
      if (!helperPageActiveRef.current) return
      const permissionBlocked = [
        'LOCAL_NETWORK_ACCESS_REQUIRED',
        'LOCAL_NETWORK_ACCESS_BLOCKED'
      ].includes(error?.code)
      if (permissionBlocked) {
        resetLocalHelperAccess()
        setLocalAccessGranted(false)
        stopHelperPolling('permission-blocked')
      }
      setHelperAccessError(error?.message || 'Printer Helper não encontrado.')
    } finally {
      helperPollRunningRef.current = false
    }
  }

  function startHelperPolling() {
    stopHelperPolling('restart')
    helperPollingRef.current = window.setInterval(pollHelper, 5000)
    console.log('[HELPER_POLLING_STARTED]')
  }

  useEffect(() => {
    helperPageActiveRef.current = true
    resetLocalHelperAccess()
    stopHelperPolling('context-changed')
    setLocalAccessGranted(false)
    setHelperAccessError('Acesso ao Helper ainda não autorizado.')

    return () => {
      helperPageActiveRef.current = false
      stopHelperPolling('unmount-or-context-changed')
      resetLocalHelperAccess()
    }
  }, [tenantSlug, selectedEventId])

  const settings = totemData?.settings || totemData?.totemSettings || {}
  const currentEvent = totemData?.event || selectedEvent
  const showBlockedState = currentEvent?.status === 'cancelled'
  const normalizedSettings = useMemo(() => normalizeTotemSettings({
    tenant: totemData?.tenant || tenant,
    event: currentEvent,
    settings,
    payload: totemData
  }), [currentEvent, settings, tenant, totemData])
  const assetVersion = normalizedSettings.updatedAt || ''
  const rawLogoUrl = buildVersionedAssetUrl(
    sanitizeAssetUrl(normalizedSettings.logoUrl),
    assetVersion
  )
  const logoUrl = logoLoadFailed ? '' : rawLogoUrl
  const backgroundUrl = buildVersionedAssetUrl(
    sanitizeAssetUrl(normalizedSettings.backgroundImageUrl),
    assetVersion
  )
  const companyDisplayName = normalizedSettings.companyDisplayName || company?.name || 'Empresa Teste'
  const eventDisplayName = normalizedSettings.eventName || ''
  const headerStyle = normalizedSettings.headerStyle || 'minimal'
  const headerLogoSize = normalizedSettings.headerLogoSize || 'medium'
  const logoHighlightActive = headerStyle === 'logo-highlight' && Boolean(logoUrl)
  const showFooter = normalizedSettings.showFooter && Boolean(normalizedSettings.footerText)
  const footerText = normalizedSettings.footerText
  const identificationMode = normalizedSettings.identificationMode || 'HYBRID'
  const scannerEnabled = identificationMode !== 'SEARCH'
  const searchEnabled = identificationMode !== 'SCANNER'
  const configuredSearchFields = Array.isArray(normalizedSettings.searchFields)
    ? normalizedSettings.searchFields
    : []
  const searchFieldLabels = configuredSearchFields
    .map((field) => field.label || field.fieldKey)
    .filter(Boolean)
  const searchFieldLabel = searchFieldLabels.length
    ? searchFieldLabels.join(', ')
    : (normalizedSettings.searchFieldLabel || 'identificação')
  const hasMultipleSearchFields = searchFieldLabels.length > 1
  const keypadVisible = identificationMode === 'SEARCH' || manualKeypadOpen
  const welcomeLabel = normalizedSettings.welcomeLabel
  const welcomeTitle = identificationMode === 'SEARCH' && normalizedSettings.title === 'Escaneie seu QR Code'
    ? (hasMultipleSearchFields ? 'Digite seu dado de identificação' : `Digite sua ${searchFieldLabel}`)
    : normalizedSettings.title
  const welcomeDescription = identificationMode === 'SEARCH'
    ? formatSearchCopy(normalizedSettings.searchDescription, searchFieldLabel)
    : normalizedSettings.subtitle
  const manualSearchLabel = identificationMode === 'SEARCH'
    ? formatSearchCopy(normalizedSettings.searchSectionLabel, searchFieldLabel)
    : normalizedSettings.manualSearchLabel
  const manualSearchHint = formatSearchCopy(normalizedSettings.searchHint, searchFieldLabel)
  const manualLookupPlaceholder = normalizedSettings.manualSearchPlaceholder
  const manualButtonLabel = normalizedSettings.actionButtonLabel
  const scannerEyebrow = normalizedSettings.scannerEyebrow
  const scannerHeadline = normalizedSettings.scannerHeadline

  useEffect(() => {
    setLogoLoadFailed(false)
  }, [rawLogoUrl])

  useEffect(() => {
    if (!import.meta.env.DEV) {
      return
    }

    console.log('[TOTEM LOGO]', normalizedSettings.logoUrl)
    console.log('[TOTEM FAVICON]', normalizedSettings.faviconUrl)
    console.log('[TOTEM BACKGROUND]', normalizedSettings.backgroundImageUrl)
  }, [
    normalizedSettings.backgroundImageUrl,
    normalizedSettings.faviconUrl,
    normalizedSettings.logoUrl
  ])

  function clearProcessingState() {
    if (processingTimerRef.current) {
      window.clearInterval(processingTimerRef.current)
      processingTimerRef.current = null
    }

    setProcessingState(null)
  }

  function clearScannerDebounce() {
    if (scannerDebounceRef.current) {
      window.clearTimeout(scannerDebounceRef.current)
      scannerDebounceRef.current = null
    }
  }

  async function confirmHelperPrintJob(jobId, { attempts = 6, delayMs = 450 } = {}) {
    const safeJobId = String(jobId || '').trim()
    if (!safeJobId) return null

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      if (attempt > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, delayMs))
      }

      try {
        const response = await fetch(
          `http://127.0.0.1:3210/print/status?jobId=${encodeURIComponent(safeJobId)}`,
          {
            method: 'GET',
            cache: 'no-store'
          }
        )

        if (!response.ok) {
          continue
        }

        const body = await response.json().catch(() => ({}))
        const status = body?.data || null

        if (status?.state === 'success' && status?.result?.spoolAccepted === true) {
          return status.result
        }

        if (status?.state === 'failed') {
          return null
        }
      } catch {
        // A consulta de confirmacao é apenas recuperação de contingência.
      }
    }

    return null
  }

  async function sendPrintJobToHelper(result, { source, explicitReprint = false } = {}) {
    const printJob = result?.print?.printJob || null
    const jobId = printJob?.jobId || printJob?.id || ''
    const flowDiagnostic = source === 'totem-reprint'
      ? '[TOTEM_REPRINT]'
      : '[TOTEM_CHECKIN_PRINT]'

    console.log(flowDiagnostic, {
      source,
      jobId,
      kind: printJob?.kind,
      jobs: printJob ? 1 : 0
    })

    console.log('[TOTEM_PRINT_JOB_FINAL]', {
      hasPrintJob: Boolean(printJob),
      jobId,
      destination: printJob?.destination,
      language: printJob?.language,
      contentLength: printJob?.contentBase64?.length ?? 0
    })

    if (!printJob) {
      const error = new Error('O servidor não retornou o trabalho de impressão.')
      error.code = 'TOTEM_PRINT_JOB_MISSING'
      throw error
    }

    if (!explicitReprint && jobId && printedJobIdsRef.current.has(jobId)) {
      const error = new Error('Esta etiqueta já foi enviada com sucesso.')
      error.code = 'TOTEM_PRINT_JOB_ALREADY_SENT'
      throw error
    }

    if (jobId && printingJobIdsRef.current.has(jobId)) {
      const error = new Error('Esta etiqueta já está sendo enviada.')
      error.code = 'TOTEM_PRINT_JOB_IN_PROGRESS'
      throw error
    }

    if (jobId) {
      printingJobIdsRef.current.add(jobId)
    }

    setProcessingState({
      title: explicitReprint ? 'Reimprimindo etiqueta' : 'Enviando a etiqueta',
      message: 'Aguardando a confirmacao da impressora.',
      description: 'Não desligue ou atualize este terminal.'
    })

    console.log('[TOTEM_HELPER_REQUEST]', {
      url: 'http://127.0.0.1:3210/print',
      jobId
    })

    try {
      const helperResult = await printLocalJob(printJob, { source })
      console.log('[TOTEM_HELPER_RESPONSE]', helperResult)

      if (helperResult?.success !== true || helperResult?.spoolAccepted !== true) {
        const error = new Error(
          helperResult?.message || 'O robô de impressão não confirmou o envio à impressora.'
        )
        error.code = helperResult?.code || 'TOTEM_HELPER_SPOOL_NOT_CONFIRMED'
        error.details = helperResult
        throw error
      }

      if (jobId) {
        printedJobIdsRef.current.add(jobId)
      }

      return helperResult
    } catch (error) {
      const isPermissionError = [
        'LOCAL_NETWORK_ACCESS_REQUIRED',
        'LOCAL_NETWORK_ACCESS_BLOCKED'
      ].includes(error?.code)

      if (!isPermissionError && jobId) {
        const recoveredResult = await confirmHelperPrintJob(jobId)

        if (recoveredResult?.success === true && recoveredResult?.spoolAccepted === true) {
          console.warn('[TOTEM_HELPER_RECOVERED_FROM_JOB_STATUS]', {
            jobId,
            code: recoveredResult?.code,
            spoolAccepted: recoveredResult?.spoolAccepted,
            spoolJobId: recoveredResult?.spoolJobId
          })

          printedJobIdsRef.current.add(jobId)

          return {
            ...recoveredResult,
            recoveredFromJobStatus: true
          }
        }
      }

      if (isPermissionError) {
        resetLocalHelperAccess()
        setLocalAccessGranted(false)
        setHelperAccessError(error.message)
        stopHelperPolling('print-permission-blocked')
      }
      console.error('[TOTEM_HELPER_ERROR]', {
        code: error?.code,
        message: error?.message,
        details: error?.details
      })
      throw error
    } finally {
      if (jobId) {
        printingJobIdsRef.current.delete(jobId)
      }
    }
  }

  function focusScannerInput({ force = false } = {}) {
    if (!scannerEnabled || !scannerInputRef.current || !currentEvent?.id || showBlockedState) {
      return
    }

    const activeElement = document.activeElement
    if (!force && activeElement === manualInputRef.current) {
      return
    }

    if (activeElement !== scannerInputRef.current) {
      scannerInputRef.current.focus({ preventScroll: true })
    }
  }

  useEffect(() => {
    return () => {
      clearProcessingState()
      clearScannerDebounce()

      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!feedback?.autoResetMs) {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current)
        feedbackTimerRef.current = null
      }
      return undefined
    }

    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current)
    }

    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null)
    }, feedback.autoResetMs)

    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current)
        feedbackTimerRef.current = null
      }
    }
  }, [feedback])

  useEffect(() => {
    if (!scannerEnabled || !currentEvent?.id || showBlockedState || feedback || processingState || submitting) {
      return
    }

    const focusTimer = window.setTimeout(() => {
      focusScannerInput({ force: true })
    }, 40)

    const isManualInteraction = (target) => (
      target instanceof Element && Boolean(target.closest('.totem-manual-section'))
    )

    const handleFocusIn = (event) => {
      if (
        event.target === manualInputRef.current
        || event.target === scannerInputRef.current
        || isManualInteraction(event.target)
      ) {
        return
      }

      window.setTimeout(() => {
        focusScannerInput()
      }, 0)
    }

    const handleWindowFocus = () => {
      window.setTimeout(() => {
        focusScannerInput()
      }, 0)
    }

    const handlePointerDown = (event) => {
      if (isManualInteraction(event.target)) {
        return
      }

      window.setTimeout(() => {
        focusScannerInput()
      }, 0)
    }

    document.addEventListener('focusin', handleFocusIn)
    document.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('focus', handleWindowFocus)

    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('focusin', handleFocusIn)
      document.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('focus', handleWindowFocus)
    }
  }, [currentEvent?.id, feedback, processingState, scannerEnabled, showBlockedState, submitting])

  useEffect(() => {
    setFeedback(null)
    setManualValue('')
    setManualKeypadOpen(false)
    setScannerValue('')
  }, [selectedEventId])

  useEffect(() => {
    setManualKeypadOpen(identificationMode === 'SEARCH')
  }, [identificationMode])

  function startProcessingState() {
    clearProcessingState()

    const stages = settings.useLabelPrint
      ? [
          {
            title: normalizedSettings.processingMessage,
            message: 'Estamos validando os dados do participante.',
            description: 'Aguarde alguns instantes.'
          },
          {
            title: 'Preparando identificação',
            message: 'Organizando os dados da etiqueta para impressão.',
            description: 'Não retire o participante da fila de leitura.'
          },
          {
            title: 'Imprimindo identificação',
            message: 'Finalizando o atendimento no terminal.',
            description: 'Obrigado por aguardar.'
          }
        ]
      : [
          {
            title: normalizedSettings.processingMessage,
            message: 'Estamos validando os dados do participante.',
            description: 'Aguarde alguns instantes.'
          }
        ]

    let index = 0
    setProcessingState(stages[index])

    if (stages.length === 1) {
      return
    }

    processingTimerRef.current = window.setInterval(() => {
      index = Math.min(index + 1, stages.length - 1)
      setProcessingState(stages[index])
    }, 1100)
  }

  function processScannerCapture(rawValue) {
    const safeValue = String(rawValue || '').trim()

    clearScannerDebounce()
    setScannerValue('')

    if (!scannerEnabled || !safeValue) {
      focusScannerInput()
      return
    }

    submitCheckin({
      rawValue: safeValue,
      source: 'totem_public_usb_scanner',
      device: 'usb-scanner'
    })
  }

  function handleScannerChange(event) {
    const nextValue = event.target.value
    setScannerValue(nextValue)

    clearScannerDebounce()

    if (!nextValue.trim()) {
      return
    }

    scannerDebounceRef.current = window.setTimeout(() => {
      processScannerCapture(nextValue)
    }, SCANNER_DEBOUNCE_MS)
  }

  function handleScannerKeyDown(event) {
    if (event.key === 'Enter' || event.key === 'NumpadEnter') {
      event.preventDefault()
      processScannerCapture(scannerValue || event.currentTarget.value)
    }
  }

  function handleScannerBlur() {
    window.setTimeout(() => {
      focusScannerInput()
    }, 0)
  }

  async function handleReprintLabel() {
    if (!feedback?.participant?.id || !feedback?.event?.id) {
      return
    }

    const params = new URLSearchParams()
    if (tenantSlug) {
      params.set('tenant', tenantSlug)
    }

    setReprinting(true)

    try {
      const response = await fetch(buildApiUrl(`/api/v1/totem/reprint?${params.toString()}`), {
        method: 'POST',
        headers: {
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          eventId: feedback.event.id,
          participantId: feedback.participant.id,
          source: 'totem_public_reprint',
          device: 'totem-screen'
        })
      })

      const body = await response.json().catch(() => ({}))

      if (!response.ok) {
        const error = new Error(body?.message || 'Não foi possível reenviar a etiqueta para a impressora.')
        error.code = body?.code || 'TOTEM_LABEL_REPRINT_FAILED'
        throw error
      }

      const result = body?.data || {}
      if (result?.print?.localRequired) {
        const localResult = await sendPrintJobToHelper(result, {
          source: 'totem-reprint',
          explicitReprint: true
        })
        result.print = { ...result.print, ...localResult, success: true, localRequired: false }
        if (result.label) result.label = { ...result.label, printed: true }
      } else if (!result?.print?.manualRequired) {
        const error = new Error('O servidor não retornou a etiqueta para reimpressão.')
        error.code = 'TOTEM_REPRINT_JOB_MISSING'
        throw error
      }
      setFeedback(
        createFeedback({
          tone: 'success',
          icon: 'success',
          title: 'Etiqueta reenviada',
          headline: result?.participant?.name || feedback?.participant?.name || 'Participante',
          message: result?.message || 'A etiqueta foi reenviada para a impressora configurada.',
          description: 'O atendimento será retomado automaticamente em instantes.',
          autoResetMs: PRINT_RESET_MS,
          label: result?.label || feedback?.label || null,
          participant: result?.participant || feedback?.participant || null,
          event: result?.event || feedback?.event || null,
          print: result?.print || null,
          allowReprint: false
        })
      )
    } catch (error) {
      const allowHelperAccess = [
        'LOCAL_NETWORK_ACCESS_REQUIRED',
        'LOCAL_NETWORK_ACCESS_BLOCKED'
      ].includes(error?.code)
      setFeedback((current) => {
        if (!current) {
          return current
        }

        return createFeedback({
          tone: 'warning',
          icon: 'warning',
          title: 'Check-in realizado, mas a etiqueta não foi impressa',
          headline: current?.headline || current?.participant?.name || 'Participante',
          message: error.message || 'Não foi possível reenviar a etiqueta para a impressora configurada.',
          description: 'Procure um atendente para concluir a impressão manualmente.',
          autoResetMs: null,
          label: current?.label || null,
          participant: current?.participant || null,
          event: current?.event || null,
          print: current?.print || null,
          allowReprint: true,
          allowHelperAccess
        })
      })
    } finally {
      clearProcessingState()
      setReprinting(false)
      window.setTimeout(() => {
        focusScannerInput()
      }, 0)
    }
  }

  async function handleRequestHelperAccess() {
    setHelperAccessRequesting(true)

    try {
      await requestLocalHelperAccess()
      setLocalAccessGranted(true)
      setHelperAccessError('')
      startHelperPolling()
      setFeedback((current) => current
        ? createFeedback({
            ...current,
            tone: 'warning',
            icon: 'warning',
            title: 'Acesso ao Helper liberado',
            message: 'Agora toque em "Tentar imprimir novamente" para enviar a etiqueta.',
            description: 'O check-in continua salvo.',
            autoResetMs: null,
            allowHelperAccess: false,
            allowReprint: true
          })
        : current)
    } catch (error) {
      resetLocalHelperAccess()
      setLocalAccessGranted(false)
      setHelperAccessError(error?.message || 'Permita o acesso ao dispositivo local nas configurações deste site.')
      stopHelperPolling('permission-request-failed')
      setFeedback((current) => current
        ? createFeedback({
            ...current,
            tone: 'warning',
            icon: 'warning',
            title: 'Permissão para dispositivo local necessária',
            message: error?.message || 'Permita o acesso ao dispositivo local nas configurações deste site.',
            description: 'O check-in continua salvo e pode ser reimpresso depois.',
            autoResetMs: null,
            allowHelperAccess: true,
            allowReprint: true
          })
        : current)
    } finally {
      setHelperAccessRequesting(false)
    }
  }

  async function handleManualPrintLabel() {
    if (!feedback?.label?.previewData) {
      return
    }

    setManualPrinting(true)

    try {
      await openManualLabelPrintWindow({
        label: feedback.label,
        eventName: feedback?.event?.name || currentEvent?.name || eventDisplayName,
        companyName: companyDisplayName
      })

      setFeedback((current) => {
        if (!current) {
          return current
        }

        return createFeedback({
          tone: 'success',
          icon: 'success',
          title: 'Janela de impressão aberta',
          headline: current.headline || current?.participant?.name || 'Participante',
          message: 'Conclua a impressão da etiqueta no diálogo do navegador.',
          description: 'Retornando para nova leitura em instantes.',
          autoResetMs: PRINT_RESET_MS,
          label: current.label ? { ...current.label, printed: true } : null,
          participant: current.participant || null,
          event: current.event || null,
          print: current.print ? { ...current.print, manualRequired: false } : null,
          allowManualPrint: false,
          allowReprint: false
        })
      })
    } catch (error) {
      setFeedback((current) => createFeedback({
        tone: 'warning',
        icon: 'warning',
        title: 'Não foi possível abrir a impressão',
        headline: current?.headline || current?.participant?.name || 'Participante',
        message: error.message || 'Libere pop-ups no navegador para imprimir a etiqueta manualmente.',
        description: 'Se preferir, procure um atendente para concluir a impressão.',
        autoResetMs: null,
        label: current?.label || null,
        participant: current?.participant || null,
        event: current?.event || null,
        print: current?.print || null,
        allowManualPrint: true,
        allowReprint: false
      }))
    } finally {
      setManualPrinting(false)
      window.setTimeout(() => {
        focusScannerInput()
      }, 0)
    }
  }

  async function submitCheckin({ rawValue, source, device }) {
    const safeValue = String(rawValue || '').trim()

    if (!safeValue) {
      setFeedback(
        createFeedback({
          tone: 'error',
          icon: 'error',
          title: 'Informe um dado para continuar',
          message: 'Use o QR Code, CPF, telefone ou código do participante.',
          description: getCompanyContact(currentEvent, tenant)
        })
      )
      return
    }

    if (!currentEvent?.id) {
      return
    }

    const params = new URLSearchParams()
    if (tenantSlug) {
      params.set('tenant', tenantSlug)
    }

    const scannerRequest = source === 'totem_public_usb_scanner'
    const extractedLookupValue = extractSearchValue(safeValue)
    const useQrFlow = scannerRequest && isLikelyQrPayload(safeValue)
    setSubmitting(true)
    setFeedback(null)
    startProcessingState()

    try {
      const response = await fetch(buildApiUrl(`/api/v1/totem/checkin?${params.toString()}`), {
        method: 'POST',
        headers: {
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          eventId: currentEvent.id,
          source,
          device,
          triggerPrint: true,
          ...(useQrFlow
            ? { qrCode: safeValue }
            : { lookup: scannerRequest ? safeValue : (extractedLookupValue || safeValue) })
        })
      })

      const body = await response.json().catch(() => ({}))

      console.log('[TOTEM_CHECKIN_RESPONSE]', {
        responseKeys: body ? Object.keys(body) : [],
        dataKeys: body?.data ? Object.keys(body.data) : [],
        hasPrintJobAtRoot: Boolean(body?.printJob),
        hasPrintJobAtData: Boolean(body?.data?.printJob),
        hasPrintJobNested: Boolean(body?.data?.print?.printJob),
        print: body?.data?.print || null
      })

      if (!response.ok) {
        const error = new Error(body?.message || 'Não foi possível validar esta leitura.')
        error.code = body?.code || 'TOTEM_CHECKIN_ERROR'
        throw error
      }

      const data = body?.data || {}
      if (data?.print?.localRequired) {
        try {
          const localResult = await sendPrintJobToHelper(data, {
            source: 'totem-checkin'
          })
          data.print = { ...data.print, ...localResult, success: true, localRequired: false }
          if (data.label) data.label = { ...data.label, printed: true }
        } catch (printError) {
          const allowHelperAccess = [
            'LOCAL_NETWORK_ACCESS_REQUIRED',
            'LOCAL_NETWORK_ACCESS_BLOCKED'
          ].includes(printError?.code)
          data.print = {
            ...data.print,
            success: false,
            code: printError.code || 'LOCAL_PRINT_FAILED',
            message: printError.message,
            details: printError.details,
            reprintAvailable: true,
            allowHelperAccess
          }
        }
      }
      const participantName = data?.participant?.name || data?.registrant?.name || 'Participante'
      const printFailed = Boolean(settings.useLabelPrint && data?.print && data.print.success === false)
      const manualPrintRequired = Boolean(settings.useLabelPrint && data?.print?.manualRequired)

      if (data.status === 'already_checked_in') {
        const allowReprint = Boolean(
          data?.label?.enabled
          && (data?.participant?.id || data?.registrant?.id)
          && data?.event?.id
          && !manualPrintRequired
          && data?.print?.reprintAvailable !== false
        )
        const allowManualPrint = Boolean(
          manualPrintRequired
          && data?.label?.enabled
          && data?.event?.id
        )
        setFeedback(
          createFeedback({
            tone: 'warning',
            icon: 'warning',
            title: 'Check-in já realizado',
            headline: participantName,
            message: normalizedSettings.alreadyCheckedInMessage || `Este QR Code ja foi utilizado em ${formatEventDate(data.checkedInAt)}.`,
            description: `Ultima leitura: ${formatEventDate(data.checkedInAt)}`,
            autoResetMs: allowReprint || allowManualPrint ? null : WARNING_RESET_MS,
            label: data?.label || null,
            participant: data?.participant || data?.registrant || null,
            event: data?.event || null,
            print: data?.print || null,
            allowReprint,
            allowManualPrint,
            allowHelperAccess: Boolean(data?.print?.allowHelperAccess)
          })
        )
      } else {
        const allowReprint = Boolean(
          printFailed
          && data?.label?.enabled
          && (data?.participant?.id || data?.registrant?.id)
          && data?.event?.id
          && !manualPrintRequired
          && data?.print?.reprintAvailable !== false
        )
        const allowManualPrint = Boolean(
          manualPrintRequired
          && data?.label?.enabled
          && data?.event?.id
        )
        setFeedback(
          createFeedback({
            tone: printFailed ? 'warning' : 'success',
            icon: printFailed ? 'warning' : 'success',
            title: 'Entrada liberada',
            headline: participantName,
            message: manualPrintRequired
              ? 'Seu check-in foi registrado. Toque em "Imprimir etiqueta" para concluir a impressão.'
              : printFailed
              ? 'Seu check-in foi registrado. Procure um atendente para retirar sua identificação.'
              : normalizedSettings.successMessage || 'Credenciamento realizado com sucesso.',
            description: manualPrintRequired
              ? 'A impressão será aberta neste navegador.'
              : printFailed
              ? 'A equipe de apoio pode concluir a impressão para você.'
              : settings.useLabelPrint
                ? 'Etiqueta gerada. Retornando para nova leitura...'
                : 'Retornando para nova leitura...',
            autoResetMs: allowReprint || allowManualPrint ? null : settings.useLabelPrint ? PRINT_RESET_MS : SUCCESS_RESET_MS,
            label: data?.label || null,
            participant: data?.participant || data?.registrant || null,
            event: data?.event || null,
            print: data?.print || null,
            allowReprint,
            allowManualPrint,
            allowHelperAccess: Boolean(data?.print?.allowHelperAccess)
          })
        )
      }

      setManualValue('')
      if (identificationMode === 'HYBRID') {
        setManualKeypadOpen(false)
      }
      setScannerValue('')
    } catch (error) {
      setFeedback(mapTotemErrorToFeedback(error, currentEvent, tenant, normalizedSettings))
    } finally {
      clearProcessingState()
      setSubmitting(false)
      clearScannerDebounce()
    }
  }

  function handleManualSubmit(event) {
    event.preventDefault()
    if (!searchEnabled) return

    clearScannerDebounce()
    submitCheckin({
      rawValue: manualValue,
      source: 'totem_public_manual',
      device: 'numeric-keypad'
    })
  }

  function openManualKeypad() {
    if (!searchEnabled || submitting || configLoading) return
    setManualKeypadOpen(true)
  }

  function closeManualKeypad() {
    if (identificationMode !== 'HYBRID') return
    setManualKeypadOpen(false)
    window.setTimeout(() => {
      focusScannerInput({ force: true })
    }, 0)
  }

  function handleNumericKey(key) {
    if (!searchEnabled || submitting || configLoading) return

    if (key === 'clear') {
      setManualValue('')
      return
    }

    if (key === 'backspace') {
      setManualValue((current) => current.slice(0, -1))
      return
    }

    if (!/^\d$/.test(key)) return

    setManualValue((current) => (
      current.length >= MAX_MANUAL_LOOKUP_LENGTH
        ? current
        : `${current}${key}`
    ))
  }

  const scannerPresentation = useMemo(() => {
    if (!currentEvent?.id) {
      return {
        label: 'Totem indisponível',
        description: 'Nenhum evento público foi carregado para este terminal.',
        tone: 'warning'
      }
    }

    if (showBlockedState) {
      return {
        label: 'Evento indisponível',
        description: currentEvent?.cancelReason || 'Este evento foi cancelado pela organização.',
        tone: 'warning'
      }
    }

    if (configLoading) {
      return {
        label: 'Sincronizando configurações',
        description: 'Carregando as configurações do evento.',
        tone: 'processing'
      }
    }

    if (processingState || submitting) {
      return {
        label: normalizedSettings.processingMessage,
        description: 'Estamos validando o credenciamento do participante.',
        tone: 'processing'
      }
    }

    if (scannerValue.trim()) {
      return {
        label: 'Leitura recebida',
        description: 'Aguarde enquanto processamos o QR Code lido pelo scanner.',
        tone: 'neutral'
      }
    }

    if (configError) {
      return {
        label: 'Leitor pronto',
        description: 'O terminal segue pronto para leitura, mas a última sincronização falhou.',
        tone: 'warning'
      }
    }

    return {
      label: isOnline ? 'Leitor pronto' : 'Modo offline',
      description: normalizedSettings.scannerReadyMessage,
      tone: isOnline ? 'ready' : 'warning'
    }
  }, [
    configError,
    configLoading,
    currentEvent?.cancelReason,
    currentEvent?.id,
    isOnline,
    normalizedSettings.processingMessage,
    normalizedSettings.scannerReadyMessage,
    processingState,
    scannerValue,
    showBlockedState,
    submitting
  ])

  const headerStatusLabel = configError
    ? 'Atenção'
    : isOnline
      ? 'Online'
      : 'Offline'
  const headerStatusTone = configError
    ? 'is-warning'
    : isOnline
      ? 'is-online'
      : 'is-offline'
  const scannerStyle = normalizedSettings.scannerStyle || 'outline'
  const overlayOpacity = normalizedSettings.colors.overlayOpacity
  const overlayRgb = hexToRgbChannels(normalizedSettings.colors.overlayColor).split(' ').join(', ')
  const overlayEndOpacity = Math.max(0.18, Math.min(1, overlayOpacity - 0.14))

  return (
    <div
      className="totem-shell"
      style={{
        '--totem-primary': normalizedSettings.colors.primary,
        '--totem-secondary': normalizedSettings.colors.secondary,
        '--totem-background': normalizedSettings.colors.background,
        '--totem-button': normalizedSettings.colors.button,
        '--totem-text': normalizedSettings.colors.text,
        '--totem-header-surface': normalizedSettings.colors.header,
        '--totem-scanner-frame': normalizedSettings.colors.scanner,
        '--totem-online-status': normalizedSettings.colors.onlineStatus,
        '--totem-logo-surface': normalizedSettings.colors.logoBackground,
        '--totem-backdrop-image': backgroundUrl ? `url("${backgroundUrl}")` : 'none',
        '--totem-backdrop-overlay-start': `rgba(${overlayRgb}, ${overlayOpacity})`,
        '--totem-backdrop-overlay-end': `rgba(${overlayRgb}, ${overlayEndOpacity})`,
        '--totem-overlay-opacity': String(overlayOpacity),
        '--totem-search-field': normalizedSettings.colors.searchInputBackground,
        '--totem-search-text': normalizedSettings.colors.searchInputText,
        '--totem-keypad-key': normalizedSettings.colors.keypadKey,
        '--totem-keypad-text': normalizedSettings.colors.keypadKeyText,
        '--totem-keypad-action': normalizedSettings.colors.keypadAction,
        backgroundColor: normalizedSettings.colors.background
      }}
    >
      <div className="totem-shell__backdrop" />

      <FeedbackOverlay
        feedback={feedback}
        processingState={processingState}
        onReprint={handleReprintLabel}
        reprinting={reprinting}
        onRequestHelperAccess={handleRequestHelperAccess}
        helperAccessRequesting={helperAccessRequesting}
        onManualPrint={handleManualPrintLabel}
        manualPrinting={manualPrinting}
      />

      <main className="totem-terminal">
        {scannerEnabled ? (
          <input
            ref={scannerInputRef}
            className="totem-scanner-input"
            type="text"
            value={scannerValue}
            onChange={handleScannerChange}
            onKeyDown={handleScannerKeyDown}
            onBlur={handleScannerBlur}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            tabIndex={-1}
            aria-label="Leitor de QR Code do credenciamento"
          />
        ) : null}

        {!localAccessGranted ? (
          <div className="totem-inline-warning">
            <strong>Robô de impressão ainda não autorizado neste navegador</strong>
            <span>{helperAccessError}</span>
            <button
              type="button"
              className="totem-primary-button"
              onClick={handleRequestHelperAccess}
              disabled={helperAccessRequesting}
            >
              {helperAccessRequesting ? 'Solicitando permissão...' : 'Liberar acesso'}
            </button>
          </div>
        ) : null}

        <header
          className={`totem-header ${
            logoHighlightActive
              ? `is-logo-highlight size-${headerLogoSize}`
              : 'is-minimal'
          }`}
        >
          <div className={`totem-header__brand ${logoHighlightActive ? 'is-highlight' : ''}`}>
            <div className={`totem-header__logo ${logoUrl ? '' : 'totem-header__logo--fallback'}`}>
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={companyDisplayName}
                  onError={() => setLogoLoadFailed(true)}
                />
              ) : (
                <span>{getInitials(companyDisplayName)}</span>
              )}
            </div>

            {!logoHighlightActive ? (
              <div className="totem-header__identity">
                <strong>{companyDisplayName}</strong>
                <span>{eventDisplayName}</span>
              </div>
            ) : null}
          </div>

          <div className="totem-header__status">
            <span className={`totem-status-dot ${headerStatusTone}`} />
            <strong>{headerStatusLabel}</strong>
          </div>
        </header>

        {showBlockedState ? (
          <section className="totem-state-card is-blocked">
            <span className="totem-kicker">Evento cancelado</span>
            <h1>{eventDisplayName}</h1>
            <p>{currentEvent?.cancelReason || 'Este evento foi cancelado pela organização.'}</p>
            <strong>{getCompanyContact(currentEvent, tenant)}</strong>
          </section>
        ) : currentEvent ? (
          <section className={`totem-stage is-${identificationMode.toLowerCase()}`}>
            <div className="totem-stage__copy">
              <span className="totem-kicker">{welcomeLabel}</span>
              <h1>{welcomeTitle}</h1>
              <p>{welcomeDescription}</p>
            </div>

            {scannerEnabled ? (
              <div className={`totem-scanner-frame is-${scannerStyle} is-${scannerPresentation.tone}`}>
                <div className="totem-scanner-frame__corners" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <div className="totem-scanner-frame__line" aria-hidden="true" />

                <div className="totem-scanner-frame__content">
                  <span className="totem-scanner-frame__eyebrow">{scannerEyebrow}</span>
                  <svg className="totem-scanner-frame__glyph" viewBox="0 0 48 48" aria-hidden="true">
                    <rect x="6" y="6" width="14" height="14" rx="3" />
                    <rect x="28" y="6" width="14" height="14" rx="3" />
                    <rect x="6" y="28" width="14" height="14" rx="3" />
                    <path d="M11 11h4v4h-4zM33 11h4v4h-4zM11 33h4v4h-4z" className="is-fill" />
                    <path d="M28 28h5v5h-5zM37 28h5v5h-5zM32.5 37.5h5v4.5h-5z" className="is-fill" />
                  </svg>
                  <strong>{scannerHeadline}</strong>
                  <p className="totem-scanner-frame__status">
                    <span aria-hidden="true" />
                    {scannerPresentation.label}
                  </p>
                  <small>{scannerPresentation.description}</small>
                </div>
              </div>
            ) : null}

            {searchEnabled ? (
              <div className={`totem-manual-section ${scannerEnabled ? '' : 'is-search-only'}`}>
                <div className="totem-manual-section__separator">
                  <span>{manualSearchLabel}</span>
                </div>

                <form className="totem-manual-form" onSubmit={handleManualSubmit}>
                  <input
                    ref={manualInputRef}
                    type="text"
                    value={manualValue}
                    readOnly
                    onClick={openManualKeypad}
                    onFocus={openManualKeypad}
                    placeholder={manualLookupPlaceholder}
                    autoComplete="off"
                    inputMode="none"
                    aria-label={`Busca por ${searchFieldLabel}`}
                    aria-expanded={keypadVisible}
                  />

                  <button
                    type="submit"
                    className="totem-primary-button"
                    disabled={submitting || configLoading || !manualValue}
                  >
                    {submitting ? 'Buscando...' : manualButtonLabel}
                  </button>
                </form>

                {keypadVisible ? (
                  <div className={`totem-numeric-keypad-shell ${identificationMode === 'HYBRID' ? 'is-hybrid' : 'is-search'}`}>
                    {identificationMode === 'HYBRID' ? (
                      <div className="totem-numeric-keypad-shell__head">
                        <span>Teclado numérico</span>
                        <button type="button" onClick={closeManualKeypad}>Fechar</button>
                      </div>
                    ) : null}

                    <div className="totem-numeric-keypad" role="group" aria-label="Teclado numérico">
                      {NUMERIC_KEYPAD.map((key) => (
                        <button
                          key={key}
                          type="button"
                          className={`totem-numeric-keypad__key is-${key}`}
                          onClick={() => handleNumericKey(key)}
                          disabled={submitting || configLoading}
                          aria-label={key === 'clear' ? 'Limpar' : key === 'backspace' ? 'Apagar' : key}
                        >
                          {key === 'clear' ? 'Limpar' : key === 'backspace' ? '⌫' : key}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="totem-manual-section__open-keypad"
                    onClick={openManualKeypad}
                    disabled={submitting || configLoading}
                  >
                    Toque no campo acima para abrir o teclado numérico
                  </button>
                )}

                <small className="totem-manual-section__hint">
                  {manualSearchHint}
                </small>
              </div>
            ) : null}
          </section>
        ) : (
          <section className="totem-state-card">
            <span className="totem-kicker">Totem indisponível</span>
            <h1>{configError || 'Nenhum evento foi vinculado a este terminal'}</h1>
            <p>{configError
              ? 'Verifique o link informado ou tente novamente em alguns instantes.'
              : 'Selecione um evento no painel administrativo antes de abrir o Totem.'}</p>
          </section>
        )}

        {showFooter ? (
          <footer className="totem-footer">
            <span>{footerText}</span>
          </footer>
        ) : null}

        {configError ? (
          <div className="totem-inline-warning">
            <strong>Falha ao carregar a configuração mais recente do Totem.</strong>
            <span>{configError}</span>
          </div>
        ) : null}
      </main>
    </div>
  )
}
