import React from 'react'
import './card.css'

export default function Card({ children, className = '', title }){
  return (
    <div className={`ds-card ${className}`}>
      {title && <div className="ds-card-title">{title}</div>}
      <div className="ds-card-body">{children}</div>
    </div>
  )
}
