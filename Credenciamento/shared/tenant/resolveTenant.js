export const TECHNICAL_TENANT_NAMES = new Set([
  'admincredenciamento',
  'credenciamento',
  'totemcredenciamento',
  // Ambiente de homologacao (testes antes de lancar)
  'admincredenciamento-homolog',
  'credenciamento-homolog',
  'totemcredenciamento-homolog',
  'admin',
  'publico',
  'totem',
  'www',
  'localhost',
  '127',
  '51'
])

const TENANT_STORAGE_KEYS = [
  'LMD_TENANT_SLUG',
  'ADMIN_TENANT',
  'TENANT_SLUG',
  'TENANT'
]

export function normalizeTenantSlug(value) {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')

  if (
    !normalized
    || TECHNICAL_TENANT_NAMES.has(normalized)
    || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)
  ) {
    return ''
  }

  return normalized
}

function readTenantFromStorage(storage) {
  if (!storage?.getItem) return ''

  for (const key of TENANT_STORAGE_KEYS) {
    try {
      const rawValue = storage.getItem(key)
      if (!rawValue) continue

      if (key === 'ADMIN_TENANT' || key === 'TENANT') {
        const parsed = JSON.parse(rawValue)
        const slug = normalizeTenantSlug(parsed?.slug || parsed?.tenantSlug)
        if (slug) return slug
        continue
      }

      const slug = normalizeTenantSlug(rawValue)
      if (slug) return slug
    } catch {
      // Ignora entradas antigas ou corrompidas.
    }
  }

  return ''
}

function extractTenantFromHostname(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/\.$/, '')
  if (
    !host
    || host === '::1'
    || host.includes(':')
    || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)
  ) {
    return ''
  }

  const labels = host.split('.').filter(Boolean)
  if (labels.length < 2) return ''

  return normalizeTenantSlug(labels[0])
}

export function resolveTenant({ searchParams, hostname, storage, env } = {}) {
  const params = searchParams instanceof URLSearchParams
    ? searchParams
    : new URLSearchParams(String(searchParams || ''))

  const explicitTenant = normalizeTenantSlug(params.get('tenant'))
  if (explicitTenant) return { slug: explicitTenant, source: 'query' }

  const storedTenant = readTenantFromStorage(storage)
  if (storedTenant) return { slug: storedTenant, source: 'storage' }

  const environmentTenant = normalizeTenantSlug(env?.VITE_DEFAULT_TENANT)
  if (environmentTenant) return { slug: environmentTenant, source: 'environment' }

  const hostnameTenant = extractTenantFromHostname(hostname)
  if (hostnameTenant) return { slug: hostnameTenant, source: 'hostname' }

  return {
    slug: '',
    source: 'missing',
    error: 'Nenhuma empresa foi identificada. Acesse novamente usando ?tenant=nome-da-empresa.'
  }
}

