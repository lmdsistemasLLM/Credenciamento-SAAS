import React, { useEffect, useState } from 'react'
import { useTheme } from '../design/ThemeProvider'
import { Button, Input, Card, useToast } from './ui'
import { sanitizeAssetUrl } from '../utils/assetUrl'
import { buildApiUrl, persistAdminSession } from '../services/adminSession'
import '../styles/login.css'

export default function Login({ onLogin, noticeMessage = '', onNoticeHandled }) {
  const { tenant, tenantSlug: resolvedTenantSlug, tenantError, theme } = useTheme() || {}
  const { add } = useToast()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})

  useEffect(() => {
    if (!noticeMessage) return

    add({
      message: noticeMessage,
      type: 'error',
      duration: 5000
    })
    onNoticeHandled?.()
  }, [add, noticeMessage, onNoticeHandled])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!username || !password) {
      add({ message: 'Preencha usuário e senha.', type: 'error' })
      return
    }
    setLoading(true)
    try {
      const tenantSlug = tenant?.slug || resolvedTenantSlug
      if (!tenantSlug) {
        throw new Error(tenantError || 'Nenhuma empresa foi identificada. Use o parametro ?tenant=nome-da-empresa.')
      }
      const url = buildApiUrl(`/api/v1/auth/login?tenant=${tenantSlug}`)
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: username, senha: password }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || 'Falha no login')
      }
      const body = await res.json().catch(() => ({}))
      const token = body?.data?.accessToken || body?.accessToken || ''
      const user = body?.data?.user || null
      const tenantResp = body?.data?.tenant || null
      if (token) {
        persistAdminSession({
          token,
          user,
          tenant: tenantResp
        })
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

  const logoSrc = sanitizeAssetUrl(tenant?.settings?.logoUrl || tenant?.logoUrl) || '/src/assets/vite.svg'

  return (
    <div className="login-root" style={{ background: theme?.backgroundGradient }}>
      <Card className="login-card" style={{ background: theme?.surface, color: theme?.text }}>
        <div className="login-brand">
          <img src={logoSrc} alt={tenant?.name || 'Empresa Teste'} className="login-logo" onError={(e)=>{ e.currentTarget.onerror = null; e.currentTarget.src = '/src/assets/vite.svg' }} />
          <div className="brand-text">
            <h2>{tenant?.name || tenant?.settings?.companyName || 'Empresa Teste'}</h2>
            {tenant?.currentEvent && <p className="muted">{tenant.currentEvent.name}</p>}
            <p className="desc">{tenant?.settings?.tagline || 'Faça login para acessar o painel administrativo'}</p>
          </div>
        </div>

        <form className="login-form" onSubmit={handleSubmit} noValidate aria-live="polite">
          <Input
            label="Usuário"
            type="text"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value)
              setFieldErrors((s) => ({ ...s, username: '' }))
            }}
            placeholder="email@empresa.com"
            aria-label="Usuário"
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

        <footer className="login-footer">
          <small className="muted">{tenant?.settings?.footerText || tenant?.settings?.footer || ''}</small>
        </footer>
      </Card>
    </div>
  )
}
