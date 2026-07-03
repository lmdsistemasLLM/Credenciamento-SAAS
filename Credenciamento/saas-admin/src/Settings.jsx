import React, { useEffect, useState } from 'react'
import Layout from './components/Layout'

const DEFAULTS = {
  brandingSettings: { companyName: '', primaryColor: '#1E90FF', secondaryColor: '#FF8C00' },
  logoUrl: '',
  faviconUrl: '',
  footerText: '',
  showWhiteLabel: true
}

const tenantSlug = window.__TENANT_SLUG__ || 'empresa-demo'

export default function Settings({ onLogout }) {
  const [loading, setLoading] = useState(true)
  const [settings, setSettings] = useState(DEFAULTS)
  const [preview, setPreview] = useState(DEFAULTS)
  const [errors, setErrors] = useState({})
  const [alert, setAlert] = useState(null)
  const [token, setToken] = useState(getStoredToken())
  const [loginEmail, setLoginEmail] = useState('admin@empresa-demo.com')
  const [loginSenha, setLoginSenha] = useState('admin123')
  const [authError, setAuthError] = useState(null)

  function getStoredToken() {
    if (window.__ADMIN_TOKEN__) {
      window.localStorage.setItem('ADMIN_TOKEN', window.__ADMIN_TOKEN__)
      return window.__ADMIN_TOKEN__
    }
    const stored = window.localStorage.getItem('ADMIN_TOKEN')
    if (stored) {
      window.__ADMIN_TOKEN__ = stored
      return stored
    }
    return null
  }

  function storeToken(value) {
    window.__ADMIN_TOKEN__ = value
    window.localStorage.setItem('ADMIN_TOKEN', value)
    setToken(value)
  }

  async function loadSettings(accessToken) {
    setLoading(true)
    setAlert(null)
    try {
      const res = await fetch('/api/v1/admin/settings', {
        headers: { Authorization: `Bearer ${accessToken}` }
      })
      const json = await res.json()
      if (res.ok && json?.data?.settings) {
        setSettings(json.data.settings)
        setPreview(json.data.settings)
      } else {
        throw new Error(json?.message || 'Erro ao carregar as configurações.')
      }
    } catch (e) {
      console.error(e)
      setAlert({ type: 'error', text: 'Erro ao carregar as configurações.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (token) {
      loadSettings(token)
    } else {
      setLoading(false)
    }
  }, [token])

  function validate(values) {
    const e = {}
    if (values.logoUrl && !/^https?:\/\//i.test(values.logoUrl)) e.logoUrl = 'Logo deve ser uma URL válida.'
    if (values.faviconUrl && !/^https?:\/\//i.test(values.faviconUrl)) e.faviconUrl = 'Favicon deve ser uma URL válida.'
    return e
  }

  function onChange(field, value) {
    const next = { ...settings, [field]: value }
    setSettings(next)
    setPreview(next)
  }

  function onBrandingChange(key, value) {
    const nextBrand = { ...(settings.brandingSettings || {}), [key]: value }
    const next = { ...settings, brandingSettings: nextBrand }
    setSettings(next)
    setPreview(next)
  }

  async function save() {
    if (!token) {
      setAlert({ type: 'error', text: 'Token não encontrado. Faça login para continuar.' })
      return
    }

    const e = validate(settings)
    setErrors(e)
    if (Object.keys(e).length) return

    try {
      const headers = { 'content-type': 'application/json', Authorization: `Bearer ${token}` }

      // send only allowed fields to avoid passing DB/internal keys
      const payload = {
        brandingSettings: settings.brandingSettings || undefined,
        logoUrl: settings.logoUrl || null,
        faviconUrl: settings.faviconUrl || null,
        footerText: settings.footerText || null,
        showWhiteLabel: typeof settings.showWhiteLabel === 'boolean' ? settings.showWhiteLabel : undefined,
        senderEmail: settings.senderEmail || null,
        whatsapp: settings.whatsapp || null,
        socialLinks: settings.socialLinks || undefined,
        timezone: settings.timezone || null,
        locale: settings.locale || null,
        currency: settings.currency || null,
        dateFormat: settings.dateFormat || null,
        timeFormat: settings.timeFormat || null,
        nameFormat: settings.nameFormat || null,
        theme: settings.theme || null,
        customSettings: settings.customSettings || undefined
      }

      const res = await fetch('/api/v1/admin/settings', {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      })
      const json = await res.json()
      if (res.ok && json && json.data) {
        setSettings(json.data.settings)
        setPreview(json.data.settings)
        setAlert({ type: 'success', text: 'Configurações salvas.' })
      } else {
        setAlert({ type: 'error', text: json.message || 'Erro ao salvar.' })
      }
    } catch (err) {
      console.error(err)
      setAlert({ type: 'error', text: 'Erro ao salvar: ' + err.message })
    }
  }

  async function login() {
    setLoading(true)
    setAlert(null)
    setAuthError(null)

    try {
      const res = await fetch(`/api/v1/auth/login?tenant=${tenantSlug}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, senha: loginSenha })
      })
      const json = await res.json()
      if (res.ok && json?.data?.accessToken) {
        storeToken(json.data.accessToken)
        setAlert({ type: 'success', text: 'Login efetuado. Carregando configurações...' })
        await loadSettings(json.data.accessToken)
      } else {
        setAuthError(json.message || 'Falha ao autenticar.')
        setLoading(false)
      }
    } catch (err) {
      console.error(err)
      setAuthError('Erro ao efetuar login: ' + err.message)
      setLoading(false)
    }
  }

  if (loading) return <div>Carregando...</div>

  if (!token) {
    return (
      <div className="settings-root">
        <div className="form">
          {alert && <div className={`alert ${alert.type}`}>{alert.text}</div>}
          {authError && <div className="alert error">{authError}</div>}

          <label>Email</label>
          <input value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} />

          <label>Senha</label>
          <input type="password" value={loginSenha} onChange={(e) => setLoginSenha(e.target.value)} />

          <div className="actions">
            <button onClick={login}>Entrar</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <Layout title="Configurações">
      <div className="settings-root">
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <button onClick={() => {
          window.localStorage.removeItem('ADMIN_TOKEN')
          window.localStorage.removeItem('ADMIN_USER')
          window.localStorage.removeItem('ADMIN_TENANT')
          if (typeof onLogout === 'function') onLogout()
          else window.location.reload()
        }}>Sair</button>
      </div>
      <div className="form">
        {alert && <div className={`alert ${alert.type}`}>{alert.text}</div>}
        <label>Nome da empresa</label>
        <input value={settings.brandingSettings?.companyName || ''} onChange={(e) => onBrandingChange('companyName', e.target.value)} />

        <label>Logo URL</label>
        <input value={settings.logoUrl || ''} onChange={(e) => onChange('logoUrl', e.target.value)} />
        {errors.logoUrl && <div className="error">{errors.logoUrl}</div>}

        <label>Favicon URL</label>
        <input value={settings.faviconUrl || ''} onChange={(e) => onChange('faviconUrl', e.target.value)} />
        {errors.faviconUrl && <div className="error">{errors.faviconUrl}</div>}

        <label>Cor primária</label>
        <input type="color" value={settings.brandingSettings?.primaryColor || '#1E90FF'} onChange={(e) => onBrandingChange('primaryColor', e.target.value)} />

        <label>Cor secundária</label>
        <input type="color" value={settings.brandingSettings?.secondaryColor || '#FF8C00'} onChange={(e) => onBrandingChange('secondaryColor', e.target.value)} />

        <label>Texto do rodapé</label>
        <input value={settings.footerText || ''} onChange={(e) => onChange('footerText', e.target.value)} />

        <label>
          <input type="checkbox" checked={!settings.showWhiteLabel ? false : true} onChange={(e) => onChange('showWhiteLabel', e.target.checked)} /> Mostrar White Label
        </label>

        <div className="actions">
          <button onClick={save}>Salvar</button>
        </div>
      </div>

      <div className="preview">
        <h3>Preview</h3>
        <div className="preview-header" style={{ background: preview.brandingSettings?.primaryColor }}>
          {preview.logoUrl ? <img src={preview.logoUrl} alt="logo" style={{ height: 48 }} onError={(e)=>{ e.currentTarget.onerror = null; e.currentTarget.src='/src/assets/vite.svg' }} /> : <div className="logo-placeholder">Logo</div>}
          <div className="title">{preview.brandingSettings?.companyName || 'Nome da Empresa'}</div>
        </div>
        <div className="preview-body">
          <p>Conteúdo da página principal...</p>
        </div>
        <footer style={{ background: preview.brandingSettings?.secondaryColor }}>{preview.footerText || 'Rodapé'}</footer>
      </div>
      </div>
    </Layout>
  )
}
