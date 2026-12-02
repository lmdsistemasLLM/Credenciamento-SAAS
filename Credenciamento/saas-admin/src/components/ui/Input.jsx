import React from 'react'
import './input.css'

export default function Input({ label, error, className='', ...props }){
  const inputProps = { ...props }
  if (Object.prototype.hasOwnProperty.call(inputProps, 'value')) {
    inputProps.value = inputProps.value ?? ''
  }
  if (Object.prototype.hasOwnProperty.call(inputProps, 'checked')) {
    inputProps.checked = Boolean(inputProps.checked)
  }

  return (
    <label className={`ds-field ${className}`}>
      {label && <span className="ds-label">{label}</span>}
      <input className={`ds-input ${error? 'error':''}`} {...inputProps} />
      {error && <div className="ds-error">{error}</div>}
    </label>
  )
}
