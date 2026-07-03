import React from 'react'
import './select.css'

export default function Select({ options = [], value, onChange, placeholder = 'Selecione...', className = '', disabled=false, name }){
  return (
    <div className={`ds-select ${className}`}>
      <select name={name} value={value||''} onChange={(e)=>onChange && onChange(e.target.value)} disabled={disabled}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map(opt=> (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      <span className="ds-select-icon">▾</span>
    </div>
  )
}
