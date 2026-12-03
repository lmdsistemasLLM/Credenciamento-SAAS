import React, { createContext, useContext, useEffect, useState } from 'react'
import { sanitizeAssetUrl } from '../utils/assetUrl'
import { buildApiUrl } from '../services/apiUrl'
import { resolveTenant } from '../../../shared/tenant/resolveTenant'

const ThemeContext = createContext(null)
const DEFAULT_COMPANY_NAME = 'Credenciamento'

const DEFAULT_THEME = {
  primary: '#1e6fff',
  primaryStrong: '#155fe0',
  backgroundGradient: 'linear-gradient(135deg, #0f172a 0%, #0b3a6f 100%)',
  surface: '#ffffff',
  text: '#0f172a',
  muted: '#6b7280',
}

function normalizeHex(value, fallback) {
  if (!value) return fallback
  const prefixed = value.startsWith('#') ? value : `#${value}`

  if (!/^#[0-9a-f]{6}$/i.test(prefixed)) return fallback
  return prefixed.toLowerCase()
}

function darkenHex(value, amount = 22) {
  const hex = normalizeHex(value, DEFAULT_THEME.primary).replace('#', '')
  const channels = [0, 2, 4].map((index) => Math.max(0, parseInt(hex.slice(index, index + 2), 16) - amount))
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

function resolveThemeFromTenant(tenant) {
  const branding = tenant?.settings?.brandingSettings || {}
  const colors = tenant?.settings?.customSettings?.colors || {}
  const primary = normalizeHex(branding.primaryColor || colors.primary, DEFAULT_THEME.primary)

  return {
    primary,
    primaryStrong: darkenHex(branding.buttonColor || primary),
    backgroundGradient: colors.backgroundGradient || DEFAULT_THEME.backgroundGradient,
    surface: colors.surface || DEFAULT_THEME.surface,
    text: colors.text || DEFAULT_THEME.text,
    muted: colors.muted || DEFAULT_THEME.muted,
  }
}

function resolveTenantSlugCandidate() {
  return resolveTenant({
    searchParams: window.location.search,
    hostname: window.location.hostname,
    storage: window.localStorage,
    env: import.meta.env
  })
}

export function useTheme() {
  return useContext(ThemeContext)
}

export default function ThemeProvider({ children }) {
  const [tenant, setTenant] = useState(null)
  const [theme, setTheme] = useState(DEFAULT_THEME)
  const [tenantResolution] = useState(() => resolveTenantSlugCandidate())
  // Com o login unico a empresa so e conhecida depois de entrar: selectTenant troca a marca
  const [activeTenantSlug, setActiveTenantSlug] = useState(() => tenantResolution.slug)

  useEffect(() => {
    let mounted = true

    async function loadTenant() {
      try {
        const tenantSlug = activeTenantSlug
        if (!tenantSlug) {
          setTenant(null)
          setTheme(DEFAULT_THEME)
          return
        }

        const res = await fetch(buildApiUrl(`/api/v1/public/init?tenant=${encodeURIComponent(tenantSlug)}`))
        if (!res.ok) throw new Error('no tenant')
        const body = await res.json()
        if (!mounted) return
        const nextTenant = body?.data?.tenant || {}
        setTenant(nextTenant)
        setTheme(resolveThemeFromTenant(nextTenant))
      } catch {
        // fallback: keep defaults
      }
    }

    loadTenant()
    return () => {
      mounted = false
    }
  }, [activeTenantSlug])

  useEffect(() => {
    const root = document.documentElement
    if (!root) return

    try {
      root.style.setProperty('--primary', theme.primary)
      root.style.setProperty('--primary-600', theme.primaryStrong)
      root.style.setProperty('--surface', theme.surface)
      root.style.setProperty('--text', theme.text)
      root.style.setProperty('--muted', theme.muted)
      root.style.setProperty('--background-gradient', theme.backgroundGradient)
    } catch {
      // noop
    }
  }, [theme])

  useEffect(() => {
    try {
      const companyName = tenant?.settings?.brandingSettings?.companyName || tenant?.name || DEFAULT_COMPANY_NAME
      document.title = `${companyName} • Painel Administrativo`
    } catch {
      // noop
    }
  }, [tenant])

  useEffect(() => {
    try {
      const favicon = sanitizeAssetUrl(tenant?.settings?.faviconUrl || tenant?.settings?.favicon || null)
      if (!favicon) return

      let link = document.querySelector("link[rel*='icon']")
      if (!link) {
        link = document.createElement('link')
        link.rel = 'icon'
        document.head.appendChild(link)
      }

      link.href = favicon
    } catch {
      // noop
    }
  }, [tenant])

  useEffect(() => {
    try {
      if (tenant && window.localStorage.getItem('ADMIN_TOKEN')) {
        window.localStorage.setItem('ADMIN_TENANT', JSON.stringify(tenant))
      }
    } catch {
      // noop
    }
  }, [tenant])

  function updateTenantSettings(nextSettings) {
    setTenant((currentTenant) => {
      const mergedTenant = {
        ...(currentTenant || {}),
        settings: {
          ...(currentTenant?.settings || {}),
          ...(nextSettings || {}),
        },
      }

      setTheme(resolveThemeFromTenant(mergedTenant))
      return mergedTenant
    })
  }

  function selectTenant(nextTenant) {
    const slug = typeof nextTenant === 'string' ? nextTenant : nextTenant?.slug
    setActiveTenantSlug(slug || '')
  }

  const value = {
    tenant,
    tenantSlug: tenant?.slug || activeTenantSlug,
    tenantResolution,
    tenantError: tenantResolution.error || '',
    theme,
    updateTenantSettings,
    selectTenant
  }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
