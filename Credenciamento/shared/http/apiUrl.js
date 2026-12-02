const DEFAULT_API_BASE_URL = '/api'

function normalizeBaseUrl(value) {
  return String(value || '').trim().replace(/\/+$/, '')
}

function isAbsoluteUrl(value) {
  return /^https?:\/\//i.test(value)
}

export function getApiBaseUrl() {
  return normalizeBaseUrl(import.meta.env?.VITE_API_URL || DEFAULT_API_BASE_URL)
}

export function buildApiUrl(path) {
  const safePath = String(path || '').trim()
  const apiBaseUrl = getApiBaseUrl()

  if (!safePath) {
    return apiBaseUrl
  }

  if (isAbsoluteUrl(safePath)) {
    return safePath
  }

  const normalizedPath = safePath.startsWith('/') ? safePath : `/${safePath}`

  // O contrato atual dos três frontends já utiliza caminhos /api/v1.
  // Evita /api/api quando VITE_API_URL também está configurada como /api.
  if (apiBaseUrl === '/api' && (normalizedPath === '/api' || normalizedPath.startsWith('/api/'))) {
    return normalizedPath
  }

  if (apiBaseUrl.endsWith('/api') && (normalizedPath === '/api' || normalizedPath.startsWith('/api/'))) {
    return `${apiBaseUrl.slice(0, -4)}${normalizedPath}`
  }

  return apiBaseUrl ? `${apiBaseUrl}${normalizedPath}` : normalizedPath
}

