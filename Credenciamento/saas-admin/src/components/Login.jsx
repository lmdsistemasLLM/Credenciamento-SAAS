import React, { useEffect, useState } from 'react'
import { useTheme } from '../design/ThemeProvider'
import { useToast } from './ui'
import { sanitizeAssetUrl } from '../utils/assetUrl'
import { buildApiUrl, persistAdminSession } from '../services/adminSession'
import LoginIllustration from './login/LoginIllustration'
import '../styles/login.css'
import '../styles/login-page.css'

// Nome do produto mostrado quando o link nao indica empresa (login unico)
const PRODUCT_NAME = 'Credenciamento'
const COMPANY_NAME = 'LMD Sistemas'
const LOGIN_MODE_KEY = 'LOGIN_COLOR_MODE'

const SLIDES = [
  { eyebrow: 'Experiências que conectam', title: 'Check-in em segundos.', text: 'QR Code, busca por CPF e etiqueta impressa na hora, direto no totem.' },
  { eyebrow: 'Tudo em um só lugar', title: 'Acompanhe em tempo real.', text: 'Inscritos, presenças e relatórios do evento atualizados a cada check-in.' },
  { eyebrow: 'Do seu jeito', title: 'Sua marca em cada tela.', text: 'Formulário, página pública e totem com as cores e o logo da sua empresa.' }
]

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

function readColorMode() {
  try {
    return window.localStorage.getItem(LOGIN_MODE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

function ProductMark() {
  return (
    <svg className="lg-mark" viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="lgMarkGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5eead4" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
      </defs>
      <rect x="6" y="3" width="20" height="26" rx="5" fill="url(#lgMarkGrad)" />
      <rect x="13" y="6" width="6" height="2.4" rx="1.2" fill="#0b1630" opacity="0.55" />
      <circle cx="16" cy="14" r="3.4" fill="#0b1630" opacity="0.75" />
      <path d="M10.5 23.5 Q16 17.5 21.5 23.5" stroke="#0b1630" strokeOpacity="0.75" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </svg>
  )
}

function IconMail() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 6.5 12 13l8.5-6.5" /></svg>
  )
}

function IconLock() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></svg>
  )
}

function IconEye({ open }) {
  return open ? (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18" /><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>
  )
}

function IconInfo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
  )
}

function IconArrow() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
  )
}

function IconMoon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></svg>
  )
}

function IconSun() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
  )
}

export default function Login({ onLogin, noticeMessage = '', onNoticeHandled }) {
  const { tenant, tenantSlug: resolvedTenantSlug, selectTenant } = useTheme() || {}
  const { add } = useToast()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [showForgotHelp, setShowForgotHelp] = useState(false)
  // Empresas oferecidas quando o mesmo e-mail e senha valem em mais de uma
  const [tenantChoices, setTenantChoices] = useState([])
  const [colorMode, setColorMode] = useState(readColorMode)
  const [slide, setSlide] = useState(0)

  useEffect(() => {
    if (!noticeMessage) return

    add({
      message: noticeMessage,
      type: 'error',
      duration: 5000
    })
    onNoticeHandled?.()
  }, [add, noticeMessage, onNoticeHandled])

  useEffect(() => {
    const timer = window.setInterval(() => setSlide((current) => (current + 1) % SLIDES.length), 6000)
    return () => window.clearInterval(timer)
  }, [])

  function toggleColorMode() {
    const next = colorMode === 'dark' ? 'light' : 'dark'
    setColorMode(next)
    try {
      window.localStorage.setItem(LOGIN_MODE_KEY, next)
    } catch {
      // noop
    }
  }

  async function submitLogin(chosenTenantSlug = '') {
    setLoading(true)
    setErrorMessage('')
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
        if (body?.code === 'INVALID_CREDENTIALS' || res.status === 401) {
          throw new Error('E-mail ou senha incorretos.')
        }
        throw new Error(body.message || 'Não foi possível entrar. Tente novamente.')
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
      setErrorMessage(err.message || 'Erro na autenticação.')
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!username.trim() || !password) {
      setErrorMessage('Preencha e-mail e senha.')
      return
    }
    setTenantChoices([])
    await submitLogin()
  }

  const tenantLogo = sanitizeAssetUrl(tenant?.settings?.logoUrl || tenant?.logoUrl)
  const brandName = tenant?.settings?.brandingSettings?.companyName || tenant?.name || PRODUCT_NAME
  const currentSlide = SLIDES[slide]
  const year = new Date().getFullYear()

  return (
    <div className={`lg-page lg-${colorMode}`}>
      <div className="lg-backdrop" aria-hidden="true" />

      <header className="lg-top">
        <div className="lg-brand">
          {tenantLogo
            ? <img src={tenantLogo} alt="" className="lg-brand-logo" onError={(e) => { e.currentTarget.style.display = 'none' }} />
            : <ProductMark />}
          <span>{brandName}</span>
        </div>
        <button type="button" className="lg-mode" onClick={toggleColorMode} aria-pressed={colorMode === 'dark'}>
          <span>{colorMode === 'dark' ? 'Modo escuro' : 'Modo claro'}</span>
          <span className="lg-mode-track">
            <span className="lg-mode-thumb">{colorMode === 'dark' ? <IconMoon /> : <IconSun />}</span>
          </span>
        </button>
      </header>

      <main className="lg-card">
        <section className="lg-visual" aria-hidden="true">
          <LoginIllustration />
          <div className="lg-visual-shade" />
          <div className="lg-visual-text" key={slide}>
            <p className="lg-visual-eyebrow">{currentSlide.eyebrow}</p>
            <h2>{currentSlide.title}</h2>
            <p>{currentSlide.text}</p>
          </div>
          <div className="lg-dots">
            {SLIDES.map((item, index) => (
              <span key={item.title} className={index === slide ? 'active' : ''} />
            ))}
          </div>
        </section>

        <section className="lg-form-side">
          <p className="lg-eyebrow"><span className="lg-pulse" />Acesso à plataforma</p>
          <h1>Entre com suas credenciais</h1>
          <p className="lg-sub">
            {tenant?.name
              ? `Que bom te ver por aqui. Informe seus dados para acessar o painel da ${tenant.name}.`
              : 'Que bom te ver por aqui. Informe seus dados para continuar.'}
          </p>

          <form className="lg-form" onSubmit={handleSubmit} noValidate>
            <label className="lg-field">
              <span className="lg-label">E-mail</span>
              <span className="lg-input">
                <IconMail />
                <input
                  type="email"
                  value={username}
                  onChange={(e) => { setUsername(e.target.value); setErrorMessage('') }}
                  placeholder="voce@empresa.com"
                  autoComplete="username"
                  autoFocus
                />
              </span>
            </label>

            <div className="lg-field">
              <div className="lg-label-row">
                <label className="lg-label" htmlFor="lg-password">Senha</label>
                <button type="button" className="lg-link" onClick={() => setShowForgotHelp((value) => !value)}>
                  Esqueci minha senha
                </button>
              </div>
              <span className="lg-input">
                <IconLock />
                <input
                  id="lg-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setErrorMessage('') }}
                  placeholder="Digite sua senha"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="lg-eye"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  <IconEye open={!showPassword} />
                </button>
              </span>
            </div>

            {showForgotHelp && (
              <p className="lg-help">
                Fale com o administrador da sua empresa para redefinir a sua senha.
              </p>
            )}

            {errorMessage
              ? <p className="lg-error" role="alert">{errorMessage}</p>
              : <p className="lg-note"><IconInfo />Suas credenciais são validadas com segurança no servidor.</p>}

            <button type="submit" className="lg-submit" disabled={loading}>
              {loading ? 'Entrando...' : 'Entrar na plataforma'}
              {!loading && <IconArrow />}
            </button>
          </form>

          {tenantChoices.length > 0 && (
            <div className="lg-choice" role="group" aria-label="Escolha a empresa">
              <p>Seu e-mail tem acesso a mais de uma empresa. Escolha onde quer entrar:</p>
              {tenantChoices.map((choice) => (
                <button
                  key={choice.slug}
                  type="button"
                  className="lg-choice-item"
                  disabled={loading}
                  onClick={() => submitLogin(choice.slug)}
                >
                  <span className="lg-choice-avatar">{String(choice.name || choice.slug).charAt(0).toUpperCase()}</span>
                  <span>{choice.name || choice.slug}</span>
                  <IconArrow />
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="lg-footer">© {year} {COMPANY_NAME}. Todos os direitos reservados.</footer>
    </div>
  )
}
