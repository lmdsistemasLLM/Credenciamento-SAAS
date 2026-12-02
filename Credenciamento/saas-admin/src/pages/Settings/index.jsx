import React, { useEffect, useState } from 'react'
import Layout from '../../components/Layout'
import CompanySettings from '../../components/Settings/CompanySettings'
import DomainSettings from '../../components/Settings/DomainSettings'
import LicenseInformationCard from '../../components/Settings/LicenseInformationCard'
import { Button, EmptyState, Skeleton, Tabs, useToast } from '../../components/ui'
import { useTheme } from '../../design/ThemeProvider'
import { authorizedJsonFetch, buildApiUrl, getApiErrorMessage, isSessionExpiredResponse } from '../../services/adminSession'
import './settings-page.css'

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

function normalizeTenant(value) {
  const source = asObject(value)
  const settings = asObject(source.settings)
  const customSettings = asObject(settings.customSettings)
  const admin = asObject(customSettings.admin)
  const branding = asObject(admin.branding)
  const domain = asObject(admin.domain)
  return {
    ...source,
    subdomain: String(source.subdomain ?? ''),
    customDomain: String(source.customDomain ?? ''),
    settings: {
      ...settings,
      customSettings: {
        ...customSettings,
        admin: {
          ...admin,
          branding: { ...branding, logoUrl: String(branding.logoUrl ?? '') },
          domain: {
            ...domain,
            mode: domain.mode === 'custom' ? 'custom' : 'platform',
            pendingCustomDomain: String(domain.pendingCustomDomain ?? '')
          }
        }
      }
    }
  }
}

export default function SettingsPage({ route, activeKey, navigateTo, onLogout }) {
  const { tenant: themedTenant, updateTenantSettings } = useTheme() || {}
  const { add } = useToast()
  const [tab, setTab] = useState('company')
  const [tenant, setTenant] = useState(() => normalizeTenant(themedTenant))
  const [pageState, setPageState] = useState({ status: 'loading', message: '' })
  const [license, setLicense] = useState(null)
  const [loadingLicense, setLoadingLicense] = useState(true)
  const [saving, setSaving] = useState(false)
  const platformHost = import.meta.env.VITE_PUBLIC_PLATFORM_HOST || ''

  async function loadSettings() {
    setPageState({ status: 'loading', message: '' })
    try {
      const { response, body } = await authorizedJsonFetch('/api/v1/admin/settings')
      if (isSessionExpiredResponse(response, body)) return
      if (!response.ok) {
        setPageState({ status: 'error', message: getApiErrorMessage(body, 'Nao foi possivel carregar as configuracoes.') })
        return
      }
      setTenant(normalizeTenant(body?.data))
      setPageState({ status: 'loaded', message: '' })
    } catch {
      setPageState({ status: 'error', message: 'Nao foi possivel conectar ao servidor para carregar as configuracoes.' })
    }
  }

  useEffect(() => {
    loadSettings()
    fetch(buildApiUrl('/api/v1/license/status')).then((response) => response.json()).then((body) => setLicense(body?.data || null)).catch(() => setLicense(null)).finally(() => setLoadingLicense(false))
  }, [])

  async function saveSettings(path, bodyPayload) {
    setSaving(true)
    try {
      const { response, body } = await authorizedJsonFetch(path, { method: 'PUT', body: bodyPayload })
      if (!response.ok) {
        add({ type: 'error', message: getApiErrorMessage(body, 'Nao foi possivel salvar as configuracoes.') })
        return null
      }
      const nextSettings = asObject(body?.data?.settings)
      setTenant((current) => normalizeTenant({ ...current, settings: nextSettings }))
      updateTenantSettings?.(nextSettings)
      add({ type: 'success', message: body?.message || 'Configuracoes salvas.' })
      return nextSettings
    } catch {
      add({ type: 'error', message: 'Nao foi possivel conectar ao servidor para salvar as configuracoes.' })
      return null
    } finally {
      setSaving(false)
    }
  }

  function saveAdminLogo(logoUrl) {
    return saveSettings('/api/v1/admin/settings/admin-branding', { logoUrl: String(logoUrl ?? '') })
  }

  async function saveSubdomain(subdomain) {
    setSaving(true)
    try {
      const { response, body } = await authorizedJsonFetch('/api/v1/admin/settings/domain/subdomain', { method: 'PUT', body: { subdomain: String(subdomain ?? '') } })
      if (!response.ok) return add({ type: 'error', message: getApiErrorMessage(body, 'Nao foi possivel salvar o subdominio.') })
      setTenant(normalizeTenant(body?.data)); add({ type: 'success', message: body?.message || 'Subdominio atualizado.' })
    } catch {
      add({ type: 'error', message: 'Nao foi possivel conectar ao servidor para salvar o subdominio.' })
    } finally {
      setSaving(false)
    }
  }

  function savePendingDomain(hostname) {
    return saveSettings('/api/v1/admin/settings/domain/pending', { pendingCustomDomain: String(hostname ?? '') || null })
  }

  return <Layout title={route.title} breadcrumb={route.breadcrumb} activeKey={activeKey} onNavigate={navigateTo} onLogout={onLogout}>
    <section className="settings-page"><header className="settings-hero"><span>Empresa e plataforma</span><h1>Configuracoes</h1><p>Centralize a identidade interna da empresa e os enderecos de acesso sem misturar configuracoes especificas dos eventos.</p></header>
      {pageState.status === 'loading' ? <div className="settings-stack"><Skeleton height={140} /><Skeleton height={260} /></div> : null}
      {pageState.status === 'error' ? <EmptyState title="Configuracoes indisponiveis" description={pageState.message} action={<Button onClick={loadSettings}>Tentar novamente</Button>} /> : null}
      {pageState.status === 'loaded' ? <>
        <Tabs value={tab ?? 'company'} onChange={setTab} items={[{ value: 'company', label: 'Empresa' }, { value: 'domain', label: 'Dominio' }]} />
        {tab === 'company' ? <div className="settings-stack"><CompanySettings tenant={tenant} onSave={saveAdminLogo} saving={saving} /><LicenseInformationCard tenant={tenant} license={license} loading={loadingLicense} /></div> : <DomainSettings tenant={tenant} platformHost={platformHost} onSaveSubdomain={saveSubdomain} onSavePendingDomain={savePendingDomain} saving={saving} />}
      </> : null}
    </section>
  </Layout>
}
