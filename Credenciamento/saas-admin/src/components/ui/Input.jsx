import React from 'react'
import './input.css'

export default function Input({ label, error, className='', ...props }){
  return (
    <label className={`ds-field ${className}`}>
      {label && <span className="ds-label">{label}</span>}
      <input className={`ds-input ${error? 'error':''}`} {...props} />
      {error && <div className="ds-error">{error}</div>}
    </label>
  )
}
