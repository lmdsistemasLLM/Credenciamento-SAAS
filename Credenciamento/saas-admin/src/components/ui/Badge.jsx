import React from 'react'
import './badge.css'

export default function Badge({ children, tone = 'neutral', className = '' }) {
  const cls = ['ds-badge', `ds-badge--${tone}`, className].filter(Boolean).join(' ')
  return <span className={cls}>{children}</span>
}
