import React, { useEffect, useMemo, useState } from 'react'
import { Button, Input } from '../ui'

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
  const subdomainError = subdomain && (subdomain.length < 3 || subdomain.length > 63 || !SUBDOMAIN_PATTERN.test(subdomain)) ? 'Use 3 a 63 caracteres: letras minusculas, numeros e hifen.' : ''
  const domainError = normalizedHost && !HOST_PATTERN.test(normalizedHost) ? 'Informe somente um hostname valido, sem protocolo, porta ou caminho.' : ''
  const platformAddress = useMemo(() => platformHost ? `${subdomain || 'empresa'}.${platformHost}` : '', [platformHost, subdomain])
  return <section className="settings-card"><div className="settings-card__head"><span>Publicacao</span><h2>Dominio</h2><p>Escolha como os participantes encontrarao os eventos da empresa.</p></div>
    <div className="domain-options">
      <label className={mode === 'platform' ? 'is-selected' : ''}><input type="radio" checked={mode === 'platform'} onChange={() => setMode('platform')} /><span><strong>Subdominio da plataforma</strong><small>Utiliza o roteamento multi-tenant ja existente.</small></span></label>
      <label className={mode === 'custom' ? 'is-selected' : ''}><input type="radio" checked={mode === 'custom'} onChange={() => setMode('custom')} /><span><strong>Dominio proprio</strong><small>Requer DNS e HTTPS antes de poder ser ativado.</small></span></label>
    </div>
    {mode === 'platform' ? <div className="settings-domain-form"><Input label="Subdominio" value={subdomain} onChange={(event) => setSubdomain(event.target.value.trim().toLowerCase())} error={subdomainError} />
      <div className="domain-address"><span>Endereco</span><code>{platformAddress || 'Dominio base da plataforma nao configurado no backend.'}</code></div>
      <Button onClick={() => onSaveSubdomain(subdomain)} disabled={saving || !subdomain || Boolean(subdomainError)}>Salvar subdominio</Button></div> :
      <div className="settings-domain-form"><Input label="Dominio personalizado" value={customDomain} onChange={(event) => setCustomDomain(event.target.value)} error={domainError} placeholder="eventos.minhaempresa.com.br" />
        <div className="domain-status"><strong>Aguardando infraestrutura de DNS</strong><p>O projeto ainda nao possui destino CNAME/A nem provisionador de certificado configurado. O hostname pode ser salvo como pendente, mas nao sera ativado.</p></div>
        <Button onClick={() => onSavePendingDomain(normalizedHost)} disabled={saving || Boolean(domainError)}>{normalizedHost ? 'Salvar dominio pendente' : 'Remover dominio pendente'}</Button>
        <Button variant="secondary" disabled>Verificar dominio</Button>
      </div>}
  </section>
}
