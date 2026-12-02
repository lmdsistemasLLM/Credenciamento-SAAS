const TECHNICAL_HOSTS = Object.freeze({
  admin: 'admincredenciamento.lmdsistemasdev.qzz.io',
  event: 'credenciamento.lmdsistemasdev.qzz.io',
  totem: 'totemcredenciamento.lmdsistemasdev.qzz.io'
})

const LOCAL_PORTS = Object.freeze({
  admin: 5173,
  event: 5174,
  totem: 5175
})

const ENV_NAMES = Object.freeze({
  admin: 'VITE_ADMIN_PUBLIC_URL',
  event: 'VITE_EVENT_PUBLIC_URL',
  totem: 'VITE_TOTEM_PUBLIC_URL'
})

function trimTrailingSlash(value) {
  return String(value || '').trim().replace(/\/+$/, '')
}

function isLocalHostname(hostname) {
  const normalized = String(hostname || '').trim().toLowerCase()
  if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(normalized)) return true
  if (/^10\./.test(normalized) || /^192\.168\./.test(normalized)) return true

  const match = normalized.match(/^172\.(\d{1,3})\./)
  return Boolean(match && Number(match[1]) >= 16 && Number(match[1]) <= 31)
}

function isLocalUrl(value) {
  try {
    return isLocalHostname(new URL(value).hostname)
  } catch {
    return false
  }
}

function isRuntimePublic() {
  return typeof window !== 'undefined' && !isLocalHostname(window.location.hostname)
}

function buildLocalBaseUrl(type) {
  const localUrl = new URL('http://localhost')
  localUrl.port = String(LOCAL_PORTS[type])
  return trimTrailingSlash(localUrl.toString())
}

export function resolvePublicBaseUrl(type) {
  const envName = ENV_NAMES[type]
  if (!envName) {
    throw new Error(`Tipo de URL publica desconhecido: ${type}.`)
  }

  const configuredUrl = trimTrailingSlash(import.meta.env[envName])
  const publicRuntime = isRuntimePublic()

  if (configuredUrl && !(publicRuntime && isLocalUrl(configuredUrl))) {
    return configuredUrl
  }

  return publicRuntime
    ? `https://${TECHNICAL_HOSTS[type]}`
    : buildLocalBaseUrl(type)
}

function buildTokenUrl(baseUrl, token, missingTokenMessage) {
  const normalizedToken = String(token || '').trim()
  if (!normalizedToken) {
    throw new Error(missingTokenMessage)
  }

  const generatedUrl = `${trimTrailingSlash(baseUrl)}/${encodeURIComponent(normalizedToken)}`

  if (isRuntimePublic() && isLocalUrl(generatedUrl)) {
    throw new Error('A URL publica foi resolvida incorretamente para localhost.')
  }

  return generatedUrl
}

export function getAdminPublicUrl() {
  return resolvePublicBaseUrl('admin')
}

export function buildEventPublicUrl(eventToken) {
  return buildTokenUrl(
    resolvePublicBaseUrl('event'),
    eventToken,
    'Token publico do evento nao informado.'
  )
}

export function buildTotemPublicUrl(totemToken) {
  return buildTokenUrl(
    resolvePublicBaseUrl('totem'),
    totemToken,
    'Token publico do Totem nao informado.'
  )
}
