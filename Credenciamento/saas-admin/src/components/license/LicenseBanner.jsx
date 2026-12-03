import React, { useEffect, useState } from 'react'
import { emitLicenseBlocked, fetchLicenseStatus } from '../../services/licenseNotice'
import './license.css'

// Faixa no topo do conteudo quando a licenca do sistema esta em carencia.
// Se a licenca do sistema estiver bloqueada, abre a tela de bloqueio.
export default function LicenseBanner() {
  const [status, setStatus] = useState(null)

  useEffect(() => {
    let active = true
    fetchLicenseStatus().then((data) => {
      if (!active || !data) return
      setStatus(data)
      if (data.allowed === false) {
        emitLicenseBlocked({ error: 'LICENSE_BLOCKED', message: data.message })
      }
    })
    return () => { active = false }
  }, [])

  if (!status?.grace) return null

  return (
    <div className="lic-banner" role="status">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 2.8 19.5h18.4z" /><path d="M12 10v4.2M12 17.2v.1" /></svg>
      <span>{status.message || 'Licença vencida. Regularize para não ter o acesso bloqueado.'}</span>
    </div>
  )
}
