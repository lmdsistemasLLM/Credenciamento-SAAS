import React from 'react'
import './card.css'

export default function Card({ children, className = '', title, ...rest }){
  return (
    <div className={`ds-card ${className}`} {...rest}>
      {title && <div className="ds-card-title">{title}</div>}
      <div className="ds-card-body">{children}</div>
    </div>
  )
}
