import React from 'react'
import { Button } from '../ui'

export default function ReportFieldSelector({ fields, selected, onChange }) {
  const safeFields = Array.isArray(fields) ? fields : []
  const safeSelected = Array.isArray(selected) ? selected : []
  function toggle(key) { onChange?.(safeSelected.includes(key) ? safeSelected.filter((item) => item !== key) : [...safeSelected, key]) }
  function move(key, direction) {
    const index = safeSelected.indexOf(key); const target = index + direction
    if (index < 0 || target < 0 || target >= safeSelected.length) return
    const next = [...safeSelected]; [next[index], next[target]] = [next[target], next[index]]; onChange?.(next)
  }
  return <section className="reports-card">
    <div className="reports-card__head"><div><span>Construtor</span><h2>Campos do relatorio</h2></div><div className="reports-inline-actions">
      <Button variant="secondary" size="sm" onClick={() => onChange?.(safeFields.map((field) => field.key))}>Selecionar todos</Button>
      <Button variant="secondary" size="sm" onClick={() => onChange?.([])}>Limpar</Button>
    </div></div>
    <div className="report-fields">{safeFields.map((field) => {
      const position = safeSelected.indexOf(field.key)
      return <div className={`report-field ${position >= 0 ? 'is-selected' : ''}`} key={field.key}>
        <label><input type="checkbox" checked={Boolean(position >= 0)} onChange={() => toggle(field.key)} /><span><strong>{field.label}</strong><small>{field.section} · {field.kind === 'custom' ? 'Personalizado' : 'Padrao'}</small></span></label>
        {position >= 0 ? <div className="report-field__order"><button type="button" onClick={() => move(field.key, -1)} disabled={position === 0} aria-label={`Subir ${field.label}`}>↑</button><button type="button" onClick={() => move(field.key, 1)} disabled={position === safeSelected.length - 1} aria-label={`Descer ${field.label}`}>↓</button></div> : null}
      </div>
    })}</div>
  </section>
}
