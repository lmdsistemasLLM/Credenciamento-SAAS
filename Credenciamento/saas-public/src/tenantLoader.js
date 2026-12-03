import { sanitizeAssetUrl } from './assetUrl'
import { buildApiUrl } from './api'
import { resolveTenant } from '../../shared/tenant/resolveTenant'
import { resolvePublicResourceToken } from '../../shared/routing/publicResourceToken'

function normalizeHex(value, fallback) {
  if (!value) return fallback
  const prefixed = value.startsWith('#') ? value : `#${value}`
  return /^#[0-9a-f]{6}$/i.test(prefixed) ? prefixed.toLowerCase() : fallback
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
    // O link publico continua funcional quando o storage estiver bloqueado.
  }
}

export function resolveRequestedEventId() {
  return resolveRequestedEvent().token
}

function resolveRequestedEvent() {
  return resolvePublicResourceToken({
    pathname: window.location.pathname,
    searchParams: window.location.search,
    globalFallback: window.__PUBLIC_EVENT_ID__ || ''
  })
}

function createPublicLoadError(message, { code, status } = {}) {
  const error = new Error(message)
  error.code = code || 'PUBLIC_BOOTSTRAP_FAILED'
  error.status = status || 0
  return error
}

function isLicenseBlocked({ status, code, error }) {
  return status === 403 && (error === 'LICENSE_BLOCKED' || String(code || '').startsWith('TENANT_LICENSE'))
}

function mapPublicLoadError({ status, code, error }) {
  // Licenca bloqueada: o participante ve um aviso neutro, sem detalhes da licenca.
  if (isLicenseBlocked({ status, code, error })) {
    return 'Este credenciamento está temporariamente indisponível. Procure a organização do evento.'
  }

  if (status === 404 || ['TENANT_NOT_IDENTIFIED', 'PUBLIC_EVENT_NOT_FOUND'].includes(code)) {
    return 'O link deste evento e invalido ou nao esta mais disponivel.'
  }

  return 'Nao foi possivel carregar o credenciamento. Tente novamente.'
}

async function loadPublicEventByToken(publicToken) {
  const params = new URLSearchParams({
    event: publicToken,
    _: String(Date.now())
  })
  const response = await fetch(buildApiUrl(`/api/v1/public/init?${params.toString()}`), {
    cache: 'no-store'
  })
  const body = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw createPublicLoadError(
      mapPublicLoadError({ status: response.status, code: body?.code, error: body?.error }),
      { code: body?.code, status: response.status }
    )
  }

  const data = body?.data || null
  const event = (data?.events || []).find((item) => item.id === publicToken) || null
  const tenant = data?.tenant || null

  if (!tenant || !event) {
    throw createPublicLoadError(
      'O link deste evento e invalido ou nao esta mais disponivel.',
      { code: 'PUBLIC_TOKEN_RESOLUTION_INCOMPLETE', status: response.status }
    )
  }

  persistResolvedTenant(tenant.slug)

  return {
    ...data,
    tenantSlug: tenant.slug || '',
    requestedEventId: event.id,
    publicToken
  }
}

export async function loadPublicData() {
  const requestedEvent = resolveRequestedEvent()
  let tenant = ''

  try {
    if (requestedEvent.token && requestedEvent.source === 'pathname') {
      return await loadPublicEventByToken(requestedEvent.token)
    }

    const tenantResolution = resolveCurrentTenant()
    tenant = tenantResolution.slug

    if (!tenant && !requestedEvent.token) {
      throw createPublicLoadError(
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

    const search = params.toString() ? `?${params.toString()}` : ''
    const response = await fetch(buildApiUrl(`/api/v1/public/init${search}`), {
      cache: 'no-store'
    })
    const body = await response.json().catch(() => ({}))

    if (!response.ok) {
      throw createPublicLoadError(
        mapPublicLoadError({ status: response.status, code: body?.code, error: body?.error }),
        { code: body?.code, status: response.status }
      )
    }

    const data = body?.data || { tenant: null, events: [] }
    return {
      ...data,
      tenantSlug: data.tenant?.slug || tenant,
      requestedEventId
    }
  } catch (error) {
    console.error('Failed to load public data', error)
    return {
      tenant: null,
      tenantSlug: tenant,
      events: [],
      error: error.message || 'Nao foi possivel carregar o credenciamento. Tente novamente.',
      errorCode: error.code || 'PUBLIC_BOOTSTRAP_FAILED'
    }
  }
}

export function applyTenantTheme(tenant) {
  const root = document.documentElement
  const branding = tenant?.settings?.brandingSettings || {}

  const primary = normalizeHex(branding.primaryColor, '#1e6fff')
  const secondary = normalizeHex(branding.secondaryColor, '#f59e0b')
  const accent = normalizeHex(branding.accentColor, '#0ea5e9')
  const menu = normalizeHex(branding.menuColor, '#0f172a')
  const button = normalizeHex(branding.buttonColor || branding.primaryColor, primary)

  root.style.setProperty('--public-primary', primary)
  root.style.setProperty('--public-secondary', secondary)
  root.style.setProperty('--public-accent', accent)
  root.style.setProperty('--public-menu', menu)
  root.style.setProperty('--public-button', button)

  const favicon = sanitizeAssetUrl(tenant?.settings?.faviconUrl)
  if (favicon) {
    const link = document.querySelector("link[rel*='icon']") || document.createElement('link')
    link.rel = 'icon'
    link.href = favicon
    document.head.appendChild(link)
  }
}
