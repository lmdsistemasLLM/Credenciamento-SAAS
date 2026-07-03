import React, { createContext, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext(null)

export function useTheme() {
  return useContext(ThemeContext)
}

export default function ThemeProvider({ children }) {
  const [tenant, setTenant] = useState(null)
  const [theme, setTheme] = useState({
    primary: '#1e6fff',
    backgroundGradient: 'linear-gradient(135deg, #0f172a 0%, #0b3a6f 100%)',
    surface: '#ffffff',
    text: '#0f172a',
    muted: '#6b7280',
  })

  useEffect(() => {
    let mounted = true

    async function loadTenant() {
      try {
        const res = await fetch('/api/v1/public/init')
        if (!res.ok) throw new Error('no tenant')
        const body = await res.json()
        if (!mounted) return
        const t = body?.data?.tenant || {}
        setTenant(t)
        // derive theme from tenant if present
        const colors = (t.settings && t.settings.colors) || {}
        setTheme((prev) => ({
          ...prev,
          primary: colors.primary || prev.primary,
          backgroundGradient: colors.backgroundGradient || prev.backgroundGradient,
          surface: colors.surface || prev.surface,
          text: colors.text || prev.text,
          muted: colors.muted || prev.muted,
        }))
      } catch (err) {
        // fallback: keep defaults
      }
    }

    loadTenant()
    return () => (mounted = false)
  }, [])

  // apply theme as CSS variables so styles react immediately
  useEffect(() => {
    const root = document.documentElement
    if (!root) return
    try {
      root.style.setProperty('--primary', theme.primary)
      root.style.setProperty('--surface', theme.surface)
      root.style.setProperty('--text', theme.text)
      root.style.setProperty('--muted', theme.muted)
      root.style.setProperty('--background-gradient', theme.backgroundGradient)
    } catch (e) {}
  }, [theme])

  // apply favicon if provided by tenant
  useEffect(() => {
    try {
      const fav = tenant?.settings?.faviconUrl || tenant?.settings?.favicon || null
      if (!fav) return
      let link = document.querySelector("link[rel*='icon']")
      if (!link) {
        link = document.createElement('link')
        link.rel = 'icon'
        document.head.appendChild(link)
      }
      link.href = fav
    } catch (e) {
      // noop
    }
  }, [tenant])

  // persist tenant branding in localStorage for quick access
  useEffect(() => {
    try {
      if (tenant) {
        window.localStorage.setItem('ADMIN_TENANT', JSON.stringify(tenant))
      }
    } catch (e) {}
  }, [tenant])

  const value = { tenant, theme }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
