import { buildApiUrl } from './apiUrl'
import { emitLicenseBlocked, isLicenseBlockedBody } from './licenseNotice'
import { resolveTenant } from '../../../shared/tenant/resolveTenant'

export const ADMIN_SESSION_EXPIRED_EVENT = 'admin:session-expired'

export { buildApiUrl }

function getStoredJson(key) {
  try {
    const rawValue = window.localStorage.getItem(key)
    return rawValue ? JSON.parse(rawValue) : null
  } catch {
    return null
  }
}

export function getAdminToken() {
  return window.localStorage.getItem('ADMIN_TOKEN') || ''
}

export function getAdminTenant() {
  return getStoredJson('ADMIN_TENANT')
}

export function persistAdminSession({ token, user, tenant }) {
  sessionRequestsBlocked = false
  sessionExpiredEmitted = false
  if (token) {
    window.localStorage.setItem('ADMIN_TOKEN', token)
  }

  if (user) {
    window.localStorage.setItem('ADMIN_USER', JSON.stringify(user))
  }

  if (tenant) {
    window.localStorage.setItem('ADMIN_TENANT', JSON.stringify(tenant))
  }
}

export function clearAdminSession() {
  window.localStorage.removeItem('ADMIN_TOKEN')
  window.localStorage.removeItem('ADMIN_USER')
  window.localStorage.removeItem('ADMIN_TENANT')
}

export function getAdminUser() {
  return getStoredJson('ADMIN_USER')
}

function buildSessionExpiredMessage(body, fallbackMessage = '') {
  return fallbackMessage
    || body?.message
    || 'Sua sessao expirou. Faca login novamente.'
}

const SESSION_INVALID_CODES = new Set([
  'ACCESS_TOKEN_MISSING',
  'ACCESS_TOKEN_USER_INACTIVE',
  'AUTHENTICATION_REQUIRED',
  'INVALID_ACCESS_TOKEN',
  'INVALID_REFRESH_TOKEN',
  'REFRESH_TOKEN_MISSING',
  'SESSION_EXPIRED',
  'SESSION_NOT_FOUND',
  'SESSION_REVOKED',
  'SESSION_TENANT_MISMATCH',
  'SESSION_USER_INACTIVE',
  'SESSION_USER_MISMATCH',
  'TOKEN_EXPIRED'
])

export function isSessionExpiredResponse(response, body) {
  if (!response) return false

  const code = String(body?.code || '').trim().toUpperCase()
  if (SESSION_INVALID_CODES.has(code)) {
    return true
  }

  if (response.status === 401) {
    return true
  }

  const joinedText = [
    body?.message,
    body?.code,
    ...(Array.isArray(body?.errors)
      ? body.errors.flatMap((item) => [item?.message, item?.code])
      : [])
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  if (joinedText.includes('jwt expired')) {
    return true
  }

  return response.status === 403 && joinedText.includes('sessao')
}

export function getApiErrorMessage(body, fallbackMessage = 'Nao foi possivel concluir a operacao.') {
  const fieldMessages = Array.isArray(body?.errors)
    ? body.errors.map((item) => item?.message).filter(Boolean)
    : []
  return fieldMessages.length
    ? [body?.message, ...fieldMessages].filter(Boolean).join(' ')
    : body?.message || fallbackMessage
}

let lastSessionExpiredDispatchAt = 0
let refreshSessionPromise = null
let sessionRequestsBlocked = false
let sessionExpiredEmitted = false

function safeEndpoint(path) {
  try {
    return new URL(buildApiUrl(path), window.location.origin).pathname
  } catch {
    return String(path || '').split('?')[0]
  }
}

function logHttpDiagnostic(path, response, body) {
  if (!import.meta.env.DEV || response?.ok) return
  console.warn('[Admin HTTP]', {
    endpoint: safeEndpoint(path),
    status: Number(response?.status || 0),
    code: String(body?.code || ''),
    message: String(body?.message || 'Falha sem mensagem retornada.'),
    requestId: String(body?.meta?.requestId || response?.headers?.get?.('x-request-id') || '')
  })
}

function emitSessionExpired(body, fallbackMessage = '') {
  sessionRequestsBlocked = true
  clearAdminSession()

  if (typeof window === 'undefined' || sessionExpiredEmitted) return
  sessionExpiredEmitted = true

  const now = Date.now()
  if (now - lastSessionExpiredDispatchAt < 1200) return

  lastSessionExpiredDispatchAt = now
  window.dispatchEvent(new CustomEvent(ADMIN_SESSION_EXPIRED_EVENT, {
    detail: {
      message: buildSessionExpiredMessage(body, fallbackMessage)
    }
  }))
}

function shouldAttemptRefresh(path, response, body) {
  const safePath = String(path || '').trim()

  if (!safePath || safePath.includes('/api/v1/auth/login') || safePath.includes('/api/v1/auth/refresh')) {
    return false
  }

  return isSessionExpiredResponse(response, body)
}

function resolveTenantSlugForSession() {
  return resolveTenant({
    searchParams: window.location.search,
    hostname: window.location.hostname,
    storage: window.localStorage,
    env: import.meta.env
  }).slug
}

function normalizeRequestBody(body, headers) {
  if (body === undefined || typeof body === 'string' || body instanceof FormData) {
    return body
  }

  const hasJsonHeader = headers['content-type'] || headers['Content-Type']
  return hasJsonHeader ? JSON.stringify(body) : body
}

async function requestAdminSessionRefresh() {
  if (refreshSessionPromise) {
    return refreshSessionPromise
  }

  refreshSessionPromise = (async () => {
    try {
      const tenantSlug = resolveTenantSlugForSession()
      const refreshPath = tenantSlug
        ? `/api/v1/auth/refresh?tenant=${encodeURIComponent(tenantSlug)}`
        : '/api/v1/auth/refresh'

      const response = await fetch(buildApiUrl(refreshPath), {
        method: 'POST',
        headers: {
          'content-type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({})
      })

      const body = await response.json().catch(() => ({}))
      logHttpDiagnostic(refreshPath, response, body)

      if (!response.ok) {
        const error = new Error(body?.message || 'Nao foi possivel renovar a sessao atual.')
        error.isSessionInvalid = isSessionExpiredResponse(response, body)
        throw error
      }

      const nextToken = body?.data?.accessToken || ''
      if (!nextToken) {
        const error = new Error('Nao foi possivel renovar a sessao atual.')
        error.isSessionInvalid = false
        throw error
      }

      persistAdminSession({
        token: nextToken,
        user: body?.data?.user || getAdminUser(),
        tenant: body?.data?.tenant || getAdminTenant()
      })

      return body?.data || null
    } catch (error) {
      if (typeof error.isSessionInvalid !== 'boolean') {
        error.isSessionInvalid = false
      }

      throw error
    }
  })().finally(() => {
    refreshSessionPromise = null
  })

  return refreshSessionPromise
}

async function performAuthorizedJsonFetch(path, options = {}, hasRetried = false) {
  if (sessionRequestsBlocked) {
    return {
      response: { ok: false, status: 401 },
      body: {
        success: false,
        code: 'SESSION_REQUESTS_BLOCKED',
        message: 'Sua sessao expirou. Faca login novamente.'
      }
    }
  }

  const token = options.token !== undefined ? options.token : getAdminToken()
  const headers = {
    ...(options.headers || {})
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  if (
    options.body !== undefined
    && !(options.body instanceof FormData)
    && !headers['content-type']
    && !headers['Content-Type']
  ) {
    headers['content-type'] = 'application/json'
  }

  const response = await fetch(buildApiUrl(path), {
    ...options,
    headers,
    credentials: options.credentials || 'include',
    body: normalizeRequestBody(options.body, headers)
  })

  const body = await response.json().catch(() => ({}))
  logHttpDiagnostic(path, response, body)

  if (response.status === 403 && isLicenseBlockedBody(body)) {
    emitLicenseBlocked(body)
  }

  if (!hasRetried && shouldAttemptRefresh(path, response, body)) {
    try {
      const refreshedSession = await requestAdminSessionRefresh()
      return performAuthorizedJsonFetch(path, {
        ...options,
        token: refreshedSession?.accessToken || getAdminToken()
      }, true)
    } catch (refreshError) {
      if (import.meta.env.DEV) {
        console.warn('[Admin HTTP]', {
          endpoint: safeEndpoint('/api/v1/auth/refresh'),
          status: 401,
          code: 'SESSION_REFRESH_FAILED',
          message: refreshError?.message || 'Nao foi possivel renovar a sessao.',
          requestId: ''
        })
      }
      emitSessionExpired(body, 'Sua sessao expirou. Faca login novamente.')
      return {
        response: { ok: false, status: 401 },
        body: {
          success: false,
          code: 'SESSION_REFRESH_FAILED',
          message: 'Sua sessao expirou. Faca login novamente.'
        }
      }
    }
  }

  return {
    response,
    body
  }
}

export async function authorizedJsonFetch(path, options = {}) {
  return performAuthorizedJsonFetch(path, options, false)
}

export async function logoutAdminSession({ remote = true } = {}) {
  const token = getAdminToken()
  sessionRequestsBlocked = true

  if (remote && token) {
    const tenantSlug = resolveTenantSlugForSession()
    const logoutPath = tenantSlug
      ? `/api/v1/auth/logout?tenant=${encodeURIComponent(tenantSlug)}`
      : '/api/v1/auth/logout'

    try {
      const response = await fetch(buildApiUrl(logoutPath), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        credentials: 'include'
      })
      const body = await response.json().catch(() => ({}))
      logHttpDiagnostic(logoutPath, response, body)
    } catch {
      // Ignora falhas remotas: o estado local precisa ser encerrado de qualquer forma.
    }
  }

  clearAdminSession()
}
