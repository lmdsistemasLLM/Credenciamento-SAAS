const DEFAULT_PRIMARY = '#1e6fff'
const DEFAULT_SECONDARY = '#0f172a'
const DEFAULT_BACKGROUND = '#081120'
const DEFAULT_TEXT = '#f8fafc'
const DEFAULT_SCANNER = '#93c5fd'
const DEFAULT_STATUS = '#22c55e'
const DEFAULT_LOGO_BACKGROUND = '#ffffff'
const DEFAULT_SEARCH_INPUT_BACKGROUND = '#f8fafc'
const DEFAULT_SEARCH_INPUT_TEXT = '#0f172a'
const DEFAULT_KEYPAD_KEY = '#f8fafc'
const DEFAULT_KEYPAD_KEY_TEXT = '#0f172a'
const DEFAULT_KEYPAD_ACTION = '#2563eb'
const DEFAULT_OVERLAY_COLOR = '#020817'
const DEFAULT_OVERLAY_OPACITY = 0.82
const DEFAULT_COMPANY_NAME = 'Empresa Teste'
const IDENTIFICATION_MODES = new Set(['SCANNER', 'SEARCH', 'HYBRID'])
const HEADER_STYLES = new Set(['minimal', 'logo-highlight'])
const HEADER_LOGO_SIZES = new Set(['small', 'medium', 'large', 'xlarge'])

function normalizeIdentificationMode(value) {
  const normalized = String(value || 'HYBRID').trim().toUpperCase()
  return IDENTIFICATION_MODES.has(normalized) ? normalized : 'HYBRID'
}

function normalizeHeaderStyle(value) {
  const normalized = String(value || 'minimal').trim().toLowerCase()
  return HEADER_STYLES.has(normalized) ? normalized : 'minimal'
}

function normalizeHeaderLogoSize(value) {
  const normalized = String(value || 'medium').trim().toLowerCase()
  return HEADER_LOGO_SIZES.has(normalized) ? normalized : 'medium'
}

const DEFAULT_TEXTS = {
  welcomeLabel: 'Autoatendimento',
  title: 'Escaneie seu QR Code',
  subtitle: 'Aponte o QR Code gerado no credenciamento para registrar sua entrada.',
  scannerEyebrow: 'Scanner USB',
  scannerHeadline: 'Scanner físico ativo',
  scannerReadyMessage: 'Aproxime o QR Code do leitor.',
  manualSearchLabel: 'Ou use a busca manual',
  manualSearchPlaceholder: 'Digite CPF, CNPJ, telefone ou código',
  searchDescription: 'Use o teclado numérico abaixo. A busca será feita por {campos}.',
  searchSectionLabel: 'Busca por {campos}',
  searchHint: 'Busca exata no banco por {campos}. Somente números.',
  actionButtonLabel: 'Buscar',
  processingMessage: 'Processando leitura...',
  successMessage: 'Entrada registrada com sucesso.',
  alreadyCheckedInMessage: 'Participante já realizou entrada.',
  invalidQrMessage: 'QR Code não encontrado.'
}

// Textos padrao antigos, gravados sem acento, aparecem corrigidos no Totem.
const LEGACY_TEXT_FIXES = {
  'Scanner fisico ativo': 'Scanner físico ativo',
  'Digite CPF, CNPJ, telefone ou codigo': 'Digite CPF, CNPJ, telefone ou código',
  'Participante ja realizou entrada.': 'Participante já realizou entrada.',
  'QR Code nao encontrado.': 'QR Code não encontrado.'
}

function firstNonEmpty(...values) {
  for (const value of values) {
    if (typeof value === 'string') {
      const trimmed = value.trim()
      if (trimmed) {
        return LEGACY_TEXT_FIXES[trimmed] || trimmed
      }
      continue
    }

    if (value !== undefined && value !== null && value !== false) {
      return value
    }
  }

  return ''
}

function normalizeHex(value, fallback) {
  const safeValue = String(value || '').trim()
  if (!safeValue) return fallback

  const prefixed = safeValue.startsWith('#') ? safeValue : `#${safeValue}`
  return /^#[0-9a-f]{6}$/i.test(prefixed) ? prefixed.toLowerCase() : fallback
}

function normalizeSearchFields(value, legacy = {}) {
  const source = Array.isArray(value) ? value : []
  const seen = new Set()
  const normalized = source
    .map((field) => ({
      fieldId: String(field?.fieldId || '').trim(),
      fieldKey: String(field?.fieldKey || field?.key || '').trim(),
      label: String(field?.label || '').trim(),
      dataType: String(field?.dataType || '').trim()
    }))
    .filter((field) => {
      const identity = field.fieldId
        ? `id:${field.fieldId.toLowerCase()}`
        : `key:${field.fieldKey.toLowerCase()}`

      if ((!field.fieldId && !field.fieldKey) || seen.has(identity)) return false
      seen.add(identity)
      return true
    })

  if (normalized.length) return normalized

  const legacyFieldId = String(legacy?.fieldId || '').trim()
  const legacyFieldKey = String(legacy?.fieldKey || '').trim()
  if (!legacyFieldId && !legacyFieldKey) return []

  return [{
    fieldId: legacyFieldId,
    fieldKey: legacyFieldKey,
    label: String(legacy?.label || '').trim(),
    dataType: String(legacy?.dataType || '').trim()
  }]
}

function normalizeUnitInterval(value, fallback = DEFAULT_OVERLAY_OPACITY) {
  if (value === undefined || value === null || value === '') {
    return fallback
  }

  const numericValue = Number(value)
  if (!Number.isFinite(numericValue)) {
    return fallback
  }

  return Math.min(1, Math.max(0, Number(numericValue.toFixed(2))))
}

function extractLayout(settings, payload) {
  if (settings?.layoutJson && typeof settings.layoutJson === 'object') {
    return settings.layoutJson
  }

  if (payload?.settings?.layoutJson && typeof payload.settings.layoutJson === 'object') {
    return payload.settings.layoutJson
  }

  if (payload?.totemSettings?.layoutJson && typeof payload.totemSettings.layoutJson === 'object') {
    return payload.totemSettings.layoutJson
  }

  if (payload?.layoutJson && typeof payload.layoutJson === 'object') {
    return payload.layoutJson
  }

  return {}
}

export function normalizeTotemSettings({ tenant, event, settings, payload } = {}) {
  const layout = extractLayout(settings, payload)
  const tenantSettings = tenant?.settings || {}
  const tenantBranding = tenantSettings?.brandingSettings || {}

  const companyDisplayName = firstNonEmpty(
    layout.companyDisplayName,
    layout.displayCompanyName,
    payload?.companyDisplayName,
    tenant?.displayName,
    tenantBranding.companyName,
    tenant?.name,
    DEFAULT_COMPANY_NAME
  )

  const eventName = firstNonEmpty(
    layout.eventName,
    layout.eventDisplayName,
    layout.displayEventName,
    payload?.eventName,
    event?.eventName,
    event?.name
  )

  const footerText = firstNonEmpty(
    layout.footerText,
    payload?.footerText
  )

  return {
    companyDisplayName,
    eventName,
    logoUrl: firstNonEmpty(
      layout.logoUrl,
      payload?.logoUrl,
      event?.logoUrl,
      tenantSettings.logoUrl,
      tenant?.logoUrl
    ),
    faviconUrl: firstNonEmpty(
      layout.faviconUrl,
      payload?.faviconUrl,
      event?.faviconUrl,
      tenantSettings.faviconUrl,
      tenant?.faviconUrl
    ),
    backgroundImageUrl: String(
      layout.backgroundImageUrl !== undefined
        ? layout.backgroundImageUrl || ''
        : payload?.backgroundImageUrl || ''
    ).trim(),
    headerStyle: normalizeHeaderStyle(layout.headerStyle || payload?.headerStyle),
    headerLogoSize: normalizeHeaderLogoSize(layout.headerLogoSize || payload?.headerLogoSize),
    identificationMode: normalizeIdentificationMode(
      layout.identificationMode || payload?.identificationMode
    ),
    searchFields: normalizeSearchFields(
      layout.searchFields || payload?.searchFields,
      {
        fieldId: firstNonEmpty(layout.searchFieldId, payload?.searchFieldId),
        fieldKey: firstNonEmpty(layout.searchFieldKey, payload?.searchFieldKey),
        label: firstNonEmpty(layout.searchFieldLabel, payload?.searchFieldLabel),
        dataType: firstNonEmpty(layout.searchFieldDataType, payload?.searchFieldDataType)
      }
    ),
    searchFieldId: firstNonEmpty(layout.searchFieldId, payload?.searchFieldId),
    searchFieldKey: firstNonEmpty(layout.searchFieldKey, payload?.searchFieldKey),
    searchFieldLabel: firstNonEmpty(layout.searchFieldLabel, payload?.searchFieldLabel),
    searchFieldDataType: firstNonEmpty(layout.searchFieldDataType, payload?.searchFieldDataType),
    welcomeLabel: firstNonEmpty(layout.welcomeLabel, payload?.welcomeLabel, DEFAULT_TEXTS.welcomeLabel),
    title: firstNonEmpty(layout.welcomeTitle, payload?.welcomeTitle, DEFAULT_TEXTS.title),
    subtitle: firstNonEmpty(layout.welcomeDescription, payload?.welcomeDescription, DEFAULT_TEXTS.subtitle),
    scannerEyebrow: firstNonEmpty(layout.scannerEyebrow, payload?.scannerEyebrow, DEFAULT_TEXTS.scannerEyebrow),
    scannerHeadline: firstNonEmpty(layout.scannerHeadline, payload?.scannerHeadline, DEFAULT_TEXTS.scannerHeadline),
    scannerReadyMessage: firstNonEmpty(layout.scannerReadyMessage, payload?.scannerReadyMessage, DEFAULT_TEXTS.scannerReadyMessage),
    manualSearchLabel: firstNonEmpty(layout.manualSearchLabel, payload?.manualSearchLabel, DEFAULT_TEXTS.manualSearchLabel),
    manualSearchPlaceholder: firstNonEmpty(layout.manualSearchPlaceholder, payload?.manualSearchPlaceholder, DEFAULT_TEXTS.manualSearchPlaceholder),
    searchDescription: firstNonEmpty(layout.searchDescription, payload?.searchDescription, DEFAULT_TEXTS.searchDescription),
    searchSectionLabel: firstNonEmpty(layout.searchSectionLabel, payload?.searchSectionLabel, DEFAULT_TEXTS.searchSectionLabel),
    searchHint: firstNonEmpty(layout.searchHint, payload?.searchHint, DEFAULT_TEXTS.searchHint),
    actionButtonLabel: firstNonEmpty(layout.actionButtonLabel, payload?.actionButtonLabel, DEFAULT_TEXTS.actionButtonLabel),
    processingMessage: firstNonEmpty(layout.processingMessage, payload?.processingMessage, DEFAULT_TEXTS.processingMessage),
    successMessage: firstNonEmpty(layout.successMessage, payload?.successMessage, DEFAULT_TEXTS.successMessage),
    alreadyCheckedInMessage: firstNonEmpty(layout.alreadyCheckedInMessage, payload?.alreadyCheckedInMessage, DEFAULT_TEXTS.alreadyCheckedInMessage),
    invalidQrMessage: firstNonEmpty(layout.invalidQrMessage, payload?.invalidQrMessage, DEFAULT_TEXTS.invalidQrMessage),
    scannerStyle: firstNonEmpty(layout.scannerStyle, payload?.scannerStyle, 'outline'),
    showFooter: layout.showFooter === true && Boolean(footerText),
    footerText,
    colors: {
      primary: normalizeHex(payload?.colors?.primary || layout.primaryColor, DEFAULT_PRIMARY),
      secondary: normalizeHex(payload?.colors?.secondary || layout.secondaryColor, DEFAULT_SECONDARY),
      background: normalizeHex(payload?.colors?.background || layout.backgroundColor, DEFAULT_BACKGROUND),
      button: normalizeHex(payload?.colors?.button || layout.buttonColor || layout.primaryColor, DEFAULT_PRIMARY),
      text: normalizeHex(payload?.colors?.text || layout.textColor, DEFAULT_TEXT),
      header: normalizeHex(payload?.colors?.header || layout.headerColor || layout.secondaryColor, DEFAULT_SECONDARY),
      scanner: normalizeHex(payload?.colors?.scanner || layout.scannerColor || layout.scannerFrameColor, DEFAULT_SCANNER),
      onlineStatus: normalizeHex(payload?.colors?.onlineStatus || layout.onlineStatusColor, DEFAULT_STATUS),
      logoBackground: normalizeHex(payload?.colors?.logoBackground || layout.logoBackgroundColor, DEFAULT_LOGO_BACKGROUND),
      searchInputBackground: normalizeHex(payload?.colors?.searchInputBackground || layout.searchInputBackgroundColor, DEFAULT_SEARCH_INPUT_BACKGROUND),
      searchInputText: normalizeHex(payload?.colors?.searchInputText || layout.searchInputTextColor, DEFAULT_SEARCH_INPUT_TEXT),
      keypadKey: normalizeHex(payload?.colors?.keypadKey || layout.keypadKeyColor, DEFAULT_KEYPAD_KEY),
      keypadKeyText: normalizeHex(payload?.colors?.keypadKeyText || layout.keypadKeyTextColor, DEFAULT_KEYPAD_KEY_TEXT),
      keypadAction: normalizeHex(payload?.colors?.keypadAction || layout.keypadActionColor || layout.buttonColor, DEFAULT_KEYPAD_ACTION),
      overlayColor: normalizeHex(layout.overlayColor || payload?.overlayColor, DEFAULT_OVERLAY_COLOR),
      overlayOpacity: normalizeUnitInterval(layout.overlayOpacity ?? payload?.overlayOpacity, DEFAULT_OVERLAY_OPACITY)
    },
    updatedAt: firstNonEmpty(
      payload?.updatedAt,
      settings?.updatedAt,
      event?.updatedAt,
      tenantSettings?.updatedAt,
      tenant?.updatedAt
    )
  }
}

export {
  DEFAULT_PRIMARY,
  DEFAULT_SECONDARY,
  DEFAULT_BACKGROUND,
  DEFAULT_TEXT,
  DEFAULT_SCANNER,
  DEFAULT_STATUS,
  DEFAULT_LOGO_BACKGROUND,
  DEFAULT_SEARCH_INPUT_BACKGROUND,
  DEFAULT_SEARCH_INPUT_TEXT,
  DEFAULT_KEYPAD_KEY,
  DEFAULT_KEYPAD_KEY_TEXT,
  DEFAULT_KEYPAD_ACTION,
  DEFAULT_OVERLAY_COLOR,
  DEFAULT_OVERLAY_OPACITY,
  DEFAULT_TEXTS,
  normalizeIdentificationMode
}
