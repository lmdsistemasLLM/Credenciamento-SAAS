import React, { useEffect, useState } from 'react'
import { Upload } from '../ui'

export default function CompanySettings({ tenant, onSave, saving }) {
  const currentLogo = String(tenant?.settings?.customSettings?.admin?.branding?.logoUrl ?? '')
  const [logoUrl, setLogoUrl] = useState(currentLogo)
  useEffect(() => setLogoUrl(currentLogo), [currentLogo])
  const changed = logoUrl !== currentLogo
  return <section className="ap-card">
    <div className="ap-card__head"><div><span className="ap-eyebrow">Identidade do painel</span><h2>Logo da empresa</h2><p>Aparece no menu lateral do painel. A logo dos eventos é configurada em cada evento.</p></div></div>
    <Upload label="Logo" description="PNG, JPEG, WebP ou SVG, até 2 MB. Fundo transparente fica melhor." value={logoUrl ?? ''} onChange={(value) => setLogoUrl(String(value ?? ''))} accept="image/png,image/jpeg,image/webp,image/svg+xml" maxSizeMb={2} />
    <div className="ap-actions settings-actions">
      <button type="button" className="cp-btn cp-btn--primary" onClick={() => onSave(logoUrl)} disabled={saving || !changed}>{saving ? 'Salvando...' : 'Salvar logo'}</button>
    </div>
  </section>
}
