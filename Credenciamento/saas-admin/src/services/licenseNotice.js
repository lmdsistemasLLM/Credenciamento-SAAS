import { buildApiUrl } from './apiUrl'

// Avisos de licenca no painel: bloqueio (da empresa ou do sistema) e carencia.
export const LICENSE_BLOCKED_EVENT = 'admin:license-blocked'

const BLOCK_CODES = new Set(['TENANT_LICENSE_BLOCKED', 'TENANT_LICENSE_MISSING'])

export function isLicenseBlockedBody(body) {
  return body?.error === 'LICENSE_BLOCKED' || BLOCK_CODES.has(body?.code)
}

export function emitLicenseBlocked(body) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(LICENSE_BLOCKED_EVENT, {
    detail: {
      scope: BLOCK_CODES.has(body?.code) ? 'tenant' : 'system',
      message: body?.message || 'A licença não permite o acesso no momento.'
    }
  }))
}

let cachedStatus = null
let cachedAt = 0

// Resumo publico da licenca do sistema (GET /api/license/status), guardado por 5 minutos.
export async function fetchLicenseStatus({ force = false } = {}) {
  if (!force && cachedStatus && Date.now() - cachedAt < 5 * 60 * 1000) {
    return cachedStatus
  }

  try {
    const response = await fetch(buildApiUrl('/api/license/status'), { credentials: 'include' })
    const body = await response.json().catch(() => ({}))
    cachedStatus = response.ok ? body?.data || null : null
  } catch {
    cachedStatus = null
  }

  cachedAt = Date.now()
  return cachedStatus
}
