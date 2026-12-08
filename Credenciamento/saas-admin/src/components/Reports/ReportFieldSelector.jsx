import React from 'react'

export default function ReportFieldSelector({ fields, selected, onChange, onApply }) {
  const safeFields = Array.isArray(fields) ? fields : []
  const safeSelected = Array.isArray(selected) ? selected : []
  const byKey = Object.fromEntries(safeFields.map((field) => [field.key, field]))
  function toggle(key) { onChange?.(safeSelected.includes(key) ? safeSelected.filter((item) => item !== key) : [...safeSelected, key]) }
  function move(key, direction) {
    const index = safeSelected.indexOf(key); const target = index + direction
    if (index < 0 || target < 0 || target >= safeSelected.length) return
    const next = [...safeSelected]; [next[index], next[target]] = [next[target], next[index]]; onChange?.(next)
  }
  return <section className="ap-card">
    <div className="ap-card__head">
      <div><span className="ap-eyebrow">Colunas</span><h2>O que entra no relatório</h2><p>Marque os campos. A ordem abaixo é a ordem das colunas.</p></div>
    </div>
    <div className="report-chips">{safeFields.map((field) => {
      const active = safeSelected.includes(field.key)
      return <button type="button" key={field.key} className={`report-chip ${active ? 'is-active' : ''}`} onClick={() => toggle(field.key)} aria-pressed={active} title={field.kind === 'custom' ? 'Campo do formulário' : 'Campo padrão'}>
        {field.label}
      </button>
    })}</div>
    {safeSelected.length ? <ol className="report-order">{safeSelected.map((key, position) => <li key={key}>
      <span className="report-order__num">{position + 1}</span>
      <span className="report-order__label">{byKey[key]?.label || key}</span>
      <button type="button" onClick={() => move(key, -1)} disabled={position === 0} aria-label={`Subir ${byKey[key]?.label || key}`}>↑</button>
      <button type="button" onClick={() => move(key, 1)} disabled={position === safeSelected.length - 1} aria-label={`Descer ${byKey[key]?.label || key}`}>↓</button>
      <button type="button" onClick={() => toggle(key)} aria-label={`Remover ${byKey[key]?.label || key}`}>×</button>
    </li>)}</ol> : <div className="ap-empty"><strong>Nenhuma coluna escolhida</strong>Marque pelo menos um campo acima.</div>}
    <div className="ap-actions report-actions">
      <button type="button" className="cp-btn cp-btn--quiet" onClick={() => onChange?.(safeFields.map((field) => field.key))}>Todas</button>
      <button type="button" className="cp-btn cp-btn--quiet" onClick={() => onChange?.([])}>Limpar</button>
      <button type="button" className="cp-btn cp-btn--ghost" onClick={onApply} disabled={!safeSelected.length}>Atualizar prévia</button>
    </div>
  </section>
}
