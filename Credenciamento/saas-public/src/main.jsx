import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { loadTenantSettings } from './tenantLoader'

(async () => {
  const settings = await loadTenantSettings()
  if (settings) {
    // apply CSS variables
    if (settings.brandingSettings?.primaryColor) {
      document.documentElement.style.setProperty('--color-primary', settings.brandingSettings.primaryColor)
    }
    if (settings.brandingSettings?.secondaryColor) {
      document.documentElement.style.setProperty('--color-secondary', settings.brandingSettings.secondaryColor)
    }
    if (settings.faviconUrl) {
      const link = document.querySelector("link[rel='icon']") || document.createElement('link')
      link.rel = 'icon'
      link.href = settings.faviconUrl
      document.head.appendChild(link)
    }
    window.__TENANT_SETTINGS__ = settings
  }

  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})()
