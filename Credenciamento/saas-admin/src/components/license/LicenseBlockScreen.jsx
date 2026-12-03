import React, { useState } from 'react'
import { fetchLicenseStatus } from '../../services/licenseNotice'
import './license.css'

// Tela mostrada quando a licenca da empresa (ou do sistema) nao permite o acesso.
export default function LicenseBlockScreen({ scope = 'tenant', message, onRetry, onLogout }) {
  const [checking, setChecking] = useState(false)

  async function retry() {
    setChecking(true)
    await fetchLicenseStatus({ force: true })
    setChecking(false)
    onRetry?.()
  }

  return (
    <div className="lic-block">
      <div className="lic-block-card">
        <span className="lic-block-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /><path d="M12 14.5v2.5" /></svg>
        </span>
        <h1>{scope === 'tenant' ? 'Acesso da empresa bloqueado' : 'Licença do sistema bloqueada'}</h1>
        <p>{message || 'A licença não permite o acesso no momento.'}</p>
        <p className="lic-block-help">
          Assim que a licença for regularizada no License Control, o acesso volta sozinho. Depois é só tentar de novo.
        </p>
        <div className="lic-block-actions">
          <button type="button" className="lic-btn lic-btn-primary" onClick={retry} disabled={checking}>
            {checking ? 'Verificando...' : 'Tentar de novo'}
          </button>
          <button type="button" className="lic-btn" onClick={onLogout}>Sair da conta</button>
        </div>
      </div>
    </div>
  )
}
