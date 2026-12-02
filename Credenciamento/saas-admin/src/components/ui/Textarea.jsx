import React from 'react'
import './textarea.css'

export default function Textarea({ label, error, className = '', rows = 4, ...props }) {
  return (
    <label className={`ds-field ${className}`}>
      {label ? <span className="ds-label">{label}</span> : null}
      <textarea className={`ds-textarea ${error ? 'error' : ''}`} rows={rows} {...props} />
      {error ? <div className="ds-error">{error}</div> : null}
    </label>
  )
}
