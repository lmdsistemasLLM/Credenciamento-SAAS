import React from 'react'
import '../../design/system.css'
import './button.css'

export default function Button({ children, variant = 'primary', onClick, disabled, className, ...rest }){
  const cls = `ui-btn ui-btn-${variant} ${className||''}`
  return (
    <button className={cls} onClick={onClick} disabled={disabled} {...rest}>
      {children}
    </button>
  )
}
