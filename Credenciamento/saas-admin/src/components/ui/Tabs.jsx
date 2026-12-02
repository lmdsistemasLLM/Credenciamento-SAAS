import React from 'react'
import './tabs.css'

export default function Tabs({ items = [], value, onChange, className = '', stretch = false }) {
  const cls = ['ds-tabs', stretch ? 'ds-tabs--stretch' : '', className].filter(Boolean).join(' ')

  return (
    <div className={cls} role="tablist">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          className={`ds-tab ${value === item.value ? 'is-active' : ''}`}
          onClick={() => onChange?.(item.value)}
        >
          <span className="ds-tab__label">{item.label}</span>
          {item.badge !== undefined && item.badge !== null ? <span className="ds-tab__badge">{item.badge}</span> : null}
        </button>
      ))}
    </div>
  )
}
