import React, { useEffect, useMemo, useState } from 'react'
import { Input } from '../ui'

const SUBDOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/
const HOST_PATTERN = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

export default function DomainSettings({ tenant, platformHost, onSaveSubdomain, onSavePendingDomain, saving }) {
  const domainConfig = tenant?.settings?.customSettings?.admin?.domain || {}
  const sourceMode = domainConfig.mode === 'custom' ? 'custom' : 'platform'
  const sourceSubdomain = String(tenant?.subdomain ?? '')
  const sourceCustomDomain = String(domainConfig.pendingCustomDomain ?? tenant?.customDomain ?? '')
  const [mode, setMode] = useState(sourceMode)
  const [subdomain, setSubdomain] = useState(sourceSubdomain)
  const [customDomain, setCustomDomain] = useState(sourceCustomDomain)
  useEffect(() => setMode(sourceMode), [sourceMode])
  useEffect(() => setSubdomain(sourceSubdomain), [sourceSubdomain])
  useEffect(() => setCustomDomain(sourceCustomDomain), [sourceCustomDomain])
  const normalizedHost = customDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '')
  const subdomainError = subdomain && (subdomain.length < 3 || subdomain.length > 63 || !SUBDOMAIN_PATTERN.test(subdomain)) ? 'Use de 3 a 63 caracteres: letras minúsculas, números e hífen.' : ''
  const domainError = normalizedHost && !HOST_PATTERN.test(normalizedHost) ? 'Informe só o endereço, sem http://, porta ou caminho.' : ''
  const platformAddress = useMemo(() => platformHost ? `${subdomain || 'empresa'}.${platformHost}` : '', [platformHost, subdomain])
  return <section className="ap-card">
    <div className="ap-card__head"><div><span className="ap-eyebrow">Endereço</span><h2>Onde os participantes acessam</h2><p>Escolha o endereço usado nas páginas de inscrição e no Totem.</p></div></div>
    <div className="ap-options" role="radiogroup">
      <label className={`ap-option ${mode === 'platform' ? 'is-selected' : ''}`}><input type="radio" checked={mode === 'platform'} onChange={() => setMode('platform')} /><span><strong>Subdomínio da plataforma</strong><small>Pronto para usar, sem configurar nada.</small></span></label>
      <label className={`ap-option ${mode === 'custom' ? 'is-selected' : ''}`}><input type="radio" checked={mode === 'custom'} onChange={() => setMode('custom')} /><span><strong>Domínio próprio</strong><small>Ex.: eventos.suaempresa.com.br. Precisa de configuração de DNS.</small></span></label>
    </div>
    {mode === 'platform' ? <div className="settings-domain-form">
      <Input label="Subdomínio" value={subdomain} onChange={(event) => setSubdomain(event.target.value.trim().toLowerCase())} error={subdomainError} />
      <div className="ap-note"><span>Endereço final</span><strong className="settings-address">{platformAddress || 'O domínio base da plataforma ainda não foi configurado no servidor.'}</strong></div>
      <div className="ap-actions"><button type="button" className="cp-btn cp-btn--primary" onClick={() => onSaveSubdomain(subdomain)} disabled={saving || !subdomain || Boolean(subdomainError) || subdomain === sourceSubdomain}>Salvar subdomínio</button></div>
    </div> :
      <div className="settings-domain-form">
        <Input label="Domínio próprio" value={customDomain} onChange={(event) => setCustomDomain(event.target.value)} error={domainError} placeholder="eventos.suaempresa.com.br" />
        <div className="ap-note is-warning"><strong>Ativação ainda manual</strong><p>Você pode salvar o domínio agora. Ele passa a funcionar depois que nossa equipe configurar o DNS e o certificado.</p></div>
        <div className="ap-actions">
          <button type="button" className="cp-btn cp-btn--primary" onClick={() => onSavePendingDomain(normalizedHost)} disabled={saving || Boolean(domainError)}>{normalizedHost ? 'Salvar domínio' : 'Remover domínio'}</button>
        </div>
      </div>}
  </section>
}
