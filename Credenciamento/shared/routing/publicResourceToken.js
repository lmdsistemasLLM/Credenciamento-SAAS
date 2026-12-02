export function normalizePublicResourceToken(value) {
  const normalized = String(value || '').trim()
  if (!normalized) return ''

  try {
    return decodeURIComponent(normalized)
  } catch {
    return normalized
  }
}

export function resolvePublicResourceToken({
  pathname,
  searchParams,
  legacyQueryKey = 'event',
  globalFallback = ''
} = {}) {
  const pathToken = normalizePublicResourceToken(
    String(pathname || '').split('/').filter(Boolean)[0]
  )

  if (pathToken && pathToken.toLowerCase() !== 'api') {
    return { token: pathToken, source: 'pathname' }
  }

  const params = searchParams instanceof URLSearchParams
    ? searchParams
    : new URLSearchParams(String(searchParams || ''))
  const legacyToken = normalizePublicResourceToken(params.get(legacyQueryKey))

  if (legacyToken) {
    return { token: legacyToken, source: 'legacy-query' }
  }

  return {
    token: normalizePublicResourceToken(globalFallback),
    source: globalFallback ? 'global-fallback' : null
  }
}
