import React, { useEffect, useState } from 'react'
import { useTheme } from '../design/ThemeProvider'
import { Button, Input, Card, useToast } from './ui'
import { sanitizeAssetUrl } from '../utils/assetUrl'
import { buildApiUrl, persistAdminSession } from '../services/adminSession'
import '../styles/login.css'

// Se o link trazia outra empresa (?tenant=) e o usuario entrou na dele, tira o parametro
// para o painel nao continuar usando a empresa errada
function forgetForeignTenantInUrl(loggedTenantSlug) {
  try {
    const url = new URL(window.location.href)
    const linkTenant = url.searchParams.get('tenant')
    if (linkTenant && linkTenant.trim().toLowerCase() !== String(loggedTenantSlug || '').toLowerCase()) {
      url.searchParams.delete('tenant')
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
    }
  } catch {
    // noop
  }
}

export default function Login({ onLogin, noticeMessage = '', onNoticeHandled }) {
  const { tenant, tenantSlug: resolvedTenantSlug, theme, selectTenant } = useTheme() || {}
  const { add } = useToast()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  // Empresas oferecidas quando o mesmo e-mail e senha valem em mais de uma
  const [tenantChoices, setTenantChoices] = useState([])

  useEffect(() => {
    if (!noticeMessage) return

    add({
      message: noticeMessage,
      type: 'error',
      duration: 5000
    })
    onNoticeHandled?.()
  }, [add, noticeMessage, onNoticeHandled])

  async function submitLogin(chosenTenantSlug = '') {
    setLoading(true)
    try {
      // A empresa do link (?tenant=, subdominio) e so uma dica: sem ela o backend
      // descobre a empresa pelo e-mail e senha
      const tenantSlug = tenant?.slug || resolvedTenantSlug || ''
      const url = buildApiUrl(
        tenantSlug ? `/api/v1/auth/login?tenant=${encodeURIComponent(tenantSlug)}` : '/api/v1/auth/login'
      )
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: username.trim(),
          senha: password,
          ...(chosenTenantSlug ? { tenantSlug: chosenTenantSlug } : {})
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (body?.code === 'TENANT_SELECTION_REQUIRED' && Array.isArray(body.errors) && body.errors.length) {
          setTenantChoices(body.errors)
          return
        }
        throw new Error(body.message || 'Falha no login')
      }
      const token = body?.data?.accessToken || body?.accessToken || ''
      const user = body?.data?.user || null
      const tenantResp = body?.data?.tenant || null
      if (token) {
        persistAdminSession({
          token,
          user,
          tenant: tenantResp
        })
        setTenantChoices([])
        forgetForeignTenantInUrl(tenantResp?.slug)
        selectTenant?.(tenantResp)
        add({ message: 'Login efetuado!', type: 'success' })
        if (typeof onLogin === 'function') {
          onLogin({ token, user, tenant: tenantResp })
        } else {
          window.location.href = '/'
        }
        return
      }
    } catch (err) {
      add({ message: err.message || 'Erro na autenticação', type: 'error' })
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!username || !password) {
      add({ message: 'Preencha e-mail e senha.', type: 'error' })
      return
    }
    setTenantChoices([])
    await submitLogin()
  }

  const logoSrc = sanitizeAssetUrl(tenant?.settings?.logoUrl || tenant?.logoUrl) || '/src/assets/vite.svg'

  return (
    <div className="login-root" style={{ background: theme?.backgroundGradient }}>
      <Card className="login-card" style={{ background: theme?.surface, color: theme?.text }}>
        <div className="login-brand">
          <img src={logoSrc} alt={tenant?.name || 'Credenciamento'} className="login-logo" onError={(e)=>{ e.currentTarget.onerror = null; e.currentTarget.src = '/src/assets/vite.svg' }} />
          <div className="brand-text">
            <h2>{tenant?.name || tenant?.settings?.companyName || 'Credenciamento'}</h2>
            {tenant?.currentEvent && <p className="muted">{tenant.currentEvent.name}</p>}
            <p className="desc">{tenant?.settings?.tagline || 'Faça login para acessar o painel administrativo'}</p>
          </div>
        </div>

        <form className="login-form" onSubmit={handleSubmit} noValidate aria-live="polite">
          <Input
            label="E-mail"
            type="email"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value)
              setFieldErrors((s) => ({ ...s, username: '' }))
            }}
            placeholder="email@empresa.com"
            aria-label="E-mail"
            autoComplete="username"
            error={fieldErrors.username}
          />

          <div style={{ position: 'relative' }}>
            <Input
              label="Senha"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setFieldErrors((s) => ({ ...s, password: '' }))
              }}
              placeholder="••••••••"
              aria-label="Senha"
              autoComplete="current-password"
              error={fieldErrors.password}
            />
            <button
              type="button"
              className="show-pass"
              onClick={() => setShowPassword((s) => !s)}
              aria-label="Mostrar senha"
              style={{ position: 'absolute', right: 12, top: 48, background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--primary)' }}
            >
              {showPassword ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>

          <Button type="submit" disabled={loading}>
            {loading ? 'Entrando...' : 'Entrar'}
          </Button>
        </form>

        {tenantChoices.length > 0 && (
          <div className="login-tenant-choice" role="group" aria-label="Escolha a empresa">
            <p className="desc">Seu e-mail tem acesso a mais de uma empresa. Escolha onde quer entrar:</p>
            {tenantChoices.map((choice) => (
              <Button
                key={choice.slug}
                type="button"
                variant="secondary"
                disabled={loading}
                onClick={() => submitLogin(choice.slug)}
              >
                {choice.name || choice.slug}
              </Button>
            ))}
          </div>
        )}

        <footer className="login-footer">
          <small className="muted">{tenant?.settings?.footerText || tenant?.settings?.footer || ''}</small>
        </footer>
      </Card>
    </div>
  )
}
