import React from 'react'

function formatDate(value) { return value ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : 'Não informado' }

const STATUS_TEXT = { active: 'Ativo', valid: 'Válida', trial: 'Teste', suspended: 'Suspenso', blocked: 'Bloqueado', expired: 'Vencido', cancelled: 'Cancelado', inactive: 'Inativo', grace: 'Em carência', homologacao: 'Dispensada na homologação' }
const SOURCE_TEXT = { online: 'Online', cache: 'Cópia local', offline: 'Offline', remote: 'Online', local: 'Local' }
const tr = (map, value) => (value == null || value === '' ? value : map[String(value).toLowerCase()] || value)

export default function LicenseInformationCard({ tenant, license, loading }) {
  const allowed = license ? Boolean(license.isAllowed) : null
  const rows = [
    ['Plano', tenant?.planCode], ['Situação do plano', tr(STATUS_TEXT, tenant?.planStatus)], ['Plano válido até', tenant?.planExpiresAt ? formatDate(tenant.planExpiresAt) : null],
    ['Situação da licença', tr(STATUS_TEXT, license?.status)], ['Licença válida até', license?.data?.expiresAt ? formatDate(license.data.expiresAt) : null],
    ['Última verificação online', license?.data?.lastOnlineValidation ? formatDate(license.data.lastOnlineValidation) : null], ['Origem da verificação', tr(SOURCE_TEXT, license?.source)]
  ].filter(([, value]) => value !== undefined && value !== null && value !== '')
  return <section className="ap-card">
    <div className="ap-card__head">
      <div><span className="ap-eyebrow">Licença</span><h2>Plano e validade</h2><p>Dados sincronizados com o sistema de licenças. Somente leitura.</p></div>
      {allowed !== null ? <span className={`settings-pill ${allowed ? 'is-ok' : 'is-blocked'}`}>{allowed ? 'Sistema liberado' : 'Sistema bloqueado'}</span> : null}
    </div>
    {loading ? <div className="ap-empty">Carregando licença...</div> : rows.length ? <dl className="ap-readonly">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{String(value)}</dd></div>)}</dl> : <div className="ap-empty"><strong>Sem dados de licença</strong>As informações aparecem depois da primeira sincronização.</div>}
    {license?.lastError ? <div className="ap-note is-danger"><strong>Último erro na verificação</strong><p>{license.lastError}</p></div> : null}
  </section>
}
