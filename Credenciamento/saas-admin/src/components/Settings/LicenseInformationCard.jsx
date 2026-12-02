import React from 'react'

function formatDate(value) { return value ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : 'Nao disponivel' }

export default function LicenseInformationCard({ tenant, license, loading }) {
  const rows = [
    ['Plano do tenant', tenant?.planCode], ['Status do plano', tenant?.planStatus], ['Validade do plano', formatDate(tenant?.planExpiresAt)],
    ['Status da licenca', license?.status], ['Operacao permitida', license ? (license.isAllowed ? 'Sim' : 'Nao') : null],
    ['Validade da licenca', formatDate(license?.data?.expiresAt)], ['Ultima validacao online', formatDate(license?.data?.lastOnlineValidation)],
    ['Origem da validacao', license?.source]
  ].filter(([, value]) => value !== undefined && value !== null && value !== '')
  return <section className="settings-card"><div className="settings-card__head"><span>Dados oficiais</span><h2>Licenciamento</h2><p>Estas informacoes sao sincronizadas pelo sistema de licenciamento e ficam somente para leitura.</p></div>
    {loading ? <p>Carregando licenca...</p> : <dl className="settings-readonly-grid">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{String(value)}</dd></div>)}</dl>}
    {license?.lastError ? <div className="settings-warning">Ultimo erro: {license.lastError}</div> : null}
  </section>
}
