import { sanitizeAssetUrl } from './assetUrl'
import { buildApiUrl } from './api'
import { normalizeTotemSettings } from '../../shared/totem/normalizeTotemSettings'
import { resolveTenant } from '../../shared/tenant/resolveTenant'
import { resolvePublicResourceToken } from '../../shared/routing/publicResourceToken'

function normalizeHex(value, fallback) {
  if (!value) return fallback
  const prefixed = value.startsWith('#') ? value : `#${value}`
  return /^#[0-9a-f]{6}$/i.test(prefixed) ? prefixed.toLowerCase() : fallback
}

function normalizeUnitInterval(value, fallback = 0.82) {
  if (value === undefined || value === null || value === '') {
    return fallback
  }

  const numericValue = Number(value)
  if (!Number.isFinite(numericValue)) {
    return fallback
  }

  return Math.min(1, Math.max(0, Number(numericValue.toFixed(2))))
}

function appendCacheVersion(url, version) {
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

function createFallbackFavicon(label = 'T') {
  const safeLabel = String(label || 'T').trim().charAt(0).toUpperCase() || 'T'
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="18" fill="#0f172a" />
      <text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" font-size="28" font-family="Arial, sans-serif" fill="#ffffff">${safeLabel}</text>
    </svg>
  `.trim()

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

function updateFavicon(url, fallbackLabel) {
  const nextUrl = String(url || '').trim() || createFallbackFavicon(fallbackLabel)
  let link = document.querySelector("link[rel~='icon']")

  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }

  link.href = nextUrl
}

function resolveCurrentTenant() {
  return resolveTenant({
    searchParams: window.location.search,
    hostname: window.location.hostname,
    storage: window.localStorage,
    env: import.meta.env
  })
}

function persistResolvedTenant(tenantSlug) {
  const normalizedTenant = String(tenantSlug || '').trim().toLowerCase()
  if (!normalizedTenant) return

  try {
    window.localStorage.setItem('LMD_TENANT_SLUG', normalizedTenant)
  } catch {
    // O token continua funcional mesmo quando o navegador bloqueia o storage.
  }
}

export function resolveRequestedEventId() {
  return resolveRequestedEvent().token
}

function resolveRequestedEvent() {
  return resolvePublicResourceToken({
    pathname: window.location.pathname,
    searchParams: window.location.search,
    globalFallback: window.__TOTEM_EVENT_ID__ || ''
  })
}

function createTotemLoadError(message, { code, status, cause } = {}) {
  const error = new Error(message)
  error.code = code || 'TOTEM_CONFIG_LOAD_FAILED'
  error.status = status || 0
  error.cause = cause
  return error
}

function mapTotemConfigError({ status, code }) {
  if (status === 404 || ['TENANT_NOT_IDENTIFIED', 'EVENT_NOT_FOUND'].includes(code)) {
    return 'O link deste Totem e invalido ou expirou.'
  }

  return 'Nao foi possivel carregar a configuracao do Totem. Tente novamente.'
}

export async function loadTotemBootstrap() {
  const requestedEvent = resolveRequestedEvent()
  let tenant = ''

  try {
    if (requestedEvent.token && requestedEvent.source === 'pathname') {
      const totemData = await loadTotemConfig({
        tenantSlug: '',
        eventId: requestedEvent.token
      })
      const resolvedTenant = totemData?.tenant || null
      const resolvedEvent = totemData?.event || null

      if (!resolvedTenant || !resolvedEvent) {
        throw createTotemLoadError(
          'O link deste Totem e invalido ou expirou.',
          { code: 'TOTEM_TOKEN_RESOLUTION_INCOMPLETE' }
        )
      }

      persistResolvedTenant(resolvedTenant.slug)

      return {
        tenant: resolvedTenant,
        company: {
          name: resolvedTenant.displayName || resolvedTenant.name || null
        },
        events: [resolvedEvent],
        tenantSlug: resolvedTenant.slug || '',
        requestedEventId: resolvedEvent.id,
        totemData
      }
    }

    const tenantResolution = resolveCurrentTenant()
    tenant = tenantResolution.slug

    if (!tenant && !requestedEvent.token) {
      throw createTotemLoadError(
        'Nenhuma empresa foi identificada.',
        { code: 'TENANT_NOT_IDENTIFIED' }
      )
    }
    const requestedEventId = requestedEvent.token
    const params = new URLSearchParams()

    if (tenant && requestedEvent.source !== 'pathname') {
      params.set('tenant', tenant)
    }

    if (requestedEventId) {
      params.set('event', requestedEventId)
    }

    params.set('_', String(Date.now()))

    const response = await fetch(buildApiUrl(`/api/v1/public/init?${params.toString()}`), {
      cache: 'no-store'
    })
    const body = await response.json().catch(() => ({}))

    if (!response.ok) {
      throw createTotemLoadError(
        licenseBlockedMessage(response.status, body)
          || 'Nao foi possivel carregar a configuracao do Totem. Tente novamente.',
        { code: body?.code, status: response.status }
      )
    }

    if (import.meta.env.DEV) {
      console.log('[TOTEM INIT]', body?.data || body)
      console.log('[TENANT]', body?.data?.tenant || null)
      console.log('[EVENT]', requestedEventId ? (body?.data?.events || []).find((event) => event.id === requestedEventId) || null : null)
    }

    const data = body?.data || { tenant: null, events: [] }
    return {
      ...data,
      tenantSlug: data.tenant?.slug || tenant,
      requestedEventId
    }
  } catch (error) {
    console.error('Failed to load totem bootstrap', error)
    return {
      tenantSlug: tenant,
      requestedEventId: resolveRequestedEventId(),
      tenant: null,
      events: [],
      error: error.message || 'Nao foi possivel carregar a configuracao do Totem. Tente novamente.',
      errorCode: error.code || 'TOTEM_CONFIG_LOAD_FAILED'
    }
  }
}

// Licenca bloqueada (da empresa ou do sistema): o Totem mostra o motivo para a equipe.
function licenseBlockedMessage(status, body) {
  const blocked = status === 403 && (body?.error === 'LICENSE_BLOCKED' || String(body?.code || '').startsWith('TENANT_LICENSE'))
  return blocked ? `Totem indisponível: ${body?.message || 'a licença não permite o uso no momento.'}` : ''
}

export async function loadTotemConfig({ tenantSlug, eventId }) {
  const params = new URLSearchParams()
  if (tenantSlug) {
    params.set('tenant', tenantSlug)
  }

  params.set('_', String(Date.now()))

  const response = await fetch(buildApiUrl(`/api/v1/totem/config/${eventId}?${params.toString()}`), {
    cache: 'no-store'
  })
  const body = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw createTotemLoadError(
      licenseBlockedMessage(response.status, body)
        || mapTotemConfigError({ status: response.status, code: body?.code }),
      { code: body?.code, status: response.status }
    )
  }

  if (import.meta.env.DEV) {
    console.log('[TOTEM SETTINGS]', body?.data?.totemSettings || body?.data?.settings || body?.data || null)
    console.log('[TENANT]', body?.data?.tenant || null)
    console.log('[EVENT]', body?.data?.event || null)
  }

  const data = body?.data || null
  if (data?.configured === false) {
    throw createTotemLoadError(
      'O evento foi encontrado, mas o Totem ainda nao foi configurado.',
      { code: 'TOTEM_NOT_CONFIGURED', status: response.status }
    )
  }

  return data
}

export function applyTotemTheme(tenant, totemConfig) {
  const root = document.documentElement
  const settings = totemConfig?.settings || totemConfig?.totemSettings || totemConfig || {}
  const event = totemConfig?.event || null
  const normalized = normalizeTotemSettings({
    tenant,
    event,
    settings,
    payload: totemConfig
  })

  const primary = normalizeHex(normalized.colors.primary, '#1e6fff')
  const secondary = normalizeHex(normalized.colors.secondary, '#0f172a')
  const background = normalizeHex(normalized.colors.background, '#081120')
  const button = normalizeHex(normalized.colors.button, primary)
  const text = normalizeHex(normalized.colors.text, '#f8fafc')
  const header = normalizeHex(normalized.colors.header, secondary)
  const scannerFrame = normalizeHex(normalized.colors.scanner, '#93c5fd')
  const onlineStatus = normalizeHex(normalized.colors.onlineStatus, '#22c55e')
  const logoSurface = normalizeHex(normalized.colors.logoBackground, '#ffffff')
  const overlayOpacity = normalizeUnitInterval(normalized.colors.overlayOpacity, 0.82)

  root.style.setProperty('--totem-primary', primary)
  root.style.setProperty('--totem-secondary', secondary)
  root.style.setProperty('--totem-background', background)
  root.style.setProperty('--totem-button', button)
  root.style.setProperty('--totem-text', text)
  root.style.setProperty('--totem-header', header)
  root.style.setProperty('--totem-scanner-frame', scannerFrame)
  root.style.setProperty('--totem-surface', background)
  root.style.setProperty('--totem-muted', '#cbd5e1')
  root.style.setProperty('--totem-online-status', onlineStatus)
  root.style.setProperty('--totem-logo-surface', logoSurface)
  root.style.setProperty('--totem-overlay-opacity', String(overlayOpacity))
  root.style.setProperty('--totem-header-surface', `linear-gradient(135deg, ${header}, rgba(8, 15, 29, 0.86))`)
  root.style.setProperty('--totem-overlay-color', normalized.colors.overlayColor)

  const favicon = appendCacheVersion(
    sanitizeAssetUrl(normalized.faviconUrl),
    normalized.updatedAt
  )
  updateFavicon(favicon, normalized.companyDisplayName || 'T')
}
