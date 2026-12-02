import { buildApiUrl } from '../services/apiUrl'

const TEMPORARY_ASSET_HOSTS = new Set([
  'via.placeholder.com',
  'placehold.co',
  'dummyimage.com',
  'dummyimage.net',
])

export function sanitizeAssetUrl(value) {
  if (typeof value !== 'string') return ''

  const trimmed = value.trim()
  if (!trimmed) return ''

  if (
    trimmed.startsWith('data:')
    || trimmed.startsWith('blob:')
    || trimmed.startsWith('http://')
    || trimmed.startsWith('https://')
  ) {
    try {
      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        const parsed = new URL(trimmed)
        if (TEMPORARY_ASSET_HOSTS.has(parsed.hostname.toLowerCase())) {
          return ''
        }
      }

      return trimmed
    } catch {
      return trimmed.startsWith('data:') || trimmed.startsWith('blob:') ? trimmed : ''
    }
  }

  if (trimmed.startsWith('/')) {
    return buildApiUrl(trimmed)
  }

  if (/^\.?\//.test(trimmed)) {
    return buildApiUrl(`/${trimmed.replace(/^\.?\//, '')}`)
  }
  return ''
}
