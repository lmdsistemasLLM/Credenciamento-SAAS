import React, { useState } from 'react'
import { useTheme } from '../design/ThemeProvider'
import '../styles/login.css'

export default function Login({ onLogin }) {
  const { tenant, theme } = useTheme() || {}
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    if (!username || !password) {
      setError('Preencha usuário e senha.')
      return
    }
    setLoading(true)
    try {
      const tenantSlug = tenant?.slug || 'empresa-demo'
      const url = `/api/v1/auth/login?tenant=${tenantSlug}`
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: username, senha: password }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || 'Falha no login')
      }
      // success: store token if returned, redirect to app (simple reload)
      const body = await res.json().catch(() => ({}))
      const token = body?.data?.accessToken || body?.accessToken || ''
      const user = body?.data?.user || null
      const tenantResp = body?.data?.tenant || null
      if (token) {
        localStorage.setItem('ADMIN_TOKEN', token)
        if (user) localStorage.setItem('ADMIN_USER', JSON.stringify(user))
        if (tenantResp) localStorage.setItem('ADMIN_TENANT', JSON.stringify(tenantResp))
        if (typeof onLogin === 'function') {
          onLogin({ token, user, tenant: tenantResp })
        } else {
          window.location.href = '/'
        }
        return
      }
    } catch (err) {
      setError(err.message || 'Erro na autenticação')
    } finally {
      setLoading(false)
    }
  }

  const logoSrc = tenant?.settings?.logoUrl || tenant?.logoUrl || '/src/assets/vite.svg'

  return (
    <div className="login-root" style={{ background: theme?.backgroundGradient }}>
      <div className="login-card" style={{ background: theme?.surface, color: theme?.text }}>
        <div className="login-brand">
          <img src={logoSrc} alt={tenant?.name || 'logo'} className="login-logo" onError={(e)=>{ e.currentTarget.onerror = null; e.currentTarget.src = '/src/assets/vite.svg' }} />
          <div className="brand-text">
            <h2>{tenant?.name || tenant?.settings?.companyName || 'Bem-vindo'}</h2>
            {tenant?.currentEvent && <p className="muted">{tenant.currentEvent.name}</p>}
            <p className="desc">{tenant?.settings?.tagline || 'Faça login para acessar o painel administrativo'}</p>
          </div>
        </div>

        <form className="login-form" onSubmit={handleSubmit} noValidate aria-describedby="login-error" aria-live="polite">
          <label className="field">
            <span className="label">Usuário</span>
            <div className="input-with-icon">
              <svg className="icon" viewBox="0 0 24 24" width="18" height="18">
                <path fill="currentColor" d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.33 0-8 2.17-8 4v2h16v-2c0-1.83-3.67-4-8-4z" />
              </svg>
              <input
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value)
                  setFieldErrors((s) => ({ ...s, username: '' }))
                }}
                placeholder="email@empresa.com"
                aria-label="Usuário"
                aria-invalid={!!fieldErrors.username}
              />
            </div>
            {fieldErrors.username && <div className="field-error">{fieldErrors.username}</div>}
          </label>

          <label className="field">
            <span className="label">Senha</span>
            <div className="input-with-icon">
              <svg className="icon" viewBox="0 0 24 24" width="18" height="18">
                <path fill="currentColor" d="M12 17a2 2 0 1 0 2 2 2 2 0 0 0-2-2zm6-6v-3a6 6 0 0 0-12 0v3H4v10h16V11zM8 11V8a4 4 0 1 1 8 0v3z" />
              </svg>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setFieldErrors((s) => ({ ...s, password: '' }))
                }}
                placeholder="••••••••"
                aria-label="Senha"
                aria-invalid={!!fieldErrors.password}
              />
              <button
                type="button"
                className="show-pass"
                onClick={() => setShowPassword((s) => !s)}
                aria-label="Mostrar senha"
              >
                {showPassword ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          {fieldErrors.password && <div className="field-error">{fieldErrors.password}</div>}
          </label>

          {error && (
            <div className="error" id="login-error" role="alert">
              {error}
            </div>
          )}

          <button className="btn-primary" type="submit" disabled={loading} aria-busy={loading}>
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
        </form>

        <footer className="login-footer">
          <small className="muted">{tenant?.settings?.footerText || tenant?.settings?.footer || ''}</small>
        </footer>
      </div>
    </div>
  )
}
