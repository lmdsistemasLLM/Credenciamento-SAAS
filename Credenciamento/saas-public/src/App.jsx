import './App.css'

function Header() {
  const s = window.__TENANT_SETTINGS__
  return (
    <header className="site-header" style={{ background: 'var(--color-primary, #1E90FF)' }}>
      <div className="logo-area">
        {s?.logoUrl ? <img src={s.logoUrl} alt="logo" style={{ height: 40 }} /> : <div className="logo-placeholder">Logo</div>}
        <div className="site-title">{s?.brandingSettings?.companyName || 'Credenciamento'}</div>
      </div>
    </header>
  )
}

function Footer() {
  const s = window.__TENANT_SETTINGS__
  if (!s) return null
  if (s.showWhiteLabel === false) return <footer className="site-footer">{s.footerText || ''}</footer>
  return <footer className="site-footer">{s.footerText || 'Powered by Plataforma'}</footer>
}

export default function App() {
  return (
    <div className="site-root">
      <Header />
      <main style={{ padding: 20 }}>
        <h1>Bem-vindo ao Credenciamento</h1>
        <p>Conteúdo público do totem/painel.</p>
      </main>
      <Footer />
    </div>
  )
}
