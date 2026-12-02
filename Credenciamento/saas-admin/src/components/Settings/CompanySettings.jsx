import React, { useEffect, useState } from 'react'
import { Button, Upload } from '../ui'

export default function CompanySettings({ tenant, onSave, saving }) {
  const currentLogo = String(tenant?.settings?.customSettings?.admin?.branding?.logoUrl ?? '')
  const [logoUrl, setLogoUrl] = useState(currentLogo)
  useEffect(() => setLogoUrl(currentLogo), [currentLogo])
  return <section className="settings-card">
    <div className="settings-card__head"><span>Identidade visual do Admin</span><h2>Logo da empresa</h2><p>Usada no menu lateral e em cabecalhos internos. Nao altera a logo configurada para a pagina publica do evento.</p></div>
    <Upload label="Logo da empresa no SaaS Admin" description="PNG, JPEG, WebP ou SVG. Transparencia e proporcao sao preservadas." value={logoUrl ?? ''} onChange={(value) => setLogoUrl(String(value ?? ''))} accept="image/png,image/jpeg,image/webp,image/svg+xml" maxSizeMb={2} />
    <div className="settings-actions"><Button onClick={() => onSave(logoUrl)} disabled={saving}>{saving ? 'Salvando...' : 'Salvar identidade do Admin'}</Button></div>
  </section>
}
