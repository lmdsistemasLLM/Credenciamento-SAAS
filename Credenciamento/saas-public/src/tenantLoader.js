export async function loadTenantSettings() {
  try {
    // try public init endpoint first; allow providing tenant slug via global
    const slug = window.__TENANT_SLUG__ || 'empresa-demo'
    const res = await fetch(`/api/v1/public/init?tenant=${encodeURIComponent(slug)}`)
    const json = await res.json()
    return json.data?.tenant?.settings || null
  } catch (e) {
    console.error('Failed to load tenant settings', e)
    return null
  }
}
