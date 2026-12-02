import React, { useState } from 'react'
import './accordion.css'

export default function Accordion({ items = [], className = '' }) {
  const [openItems, setOpenItems] = useState(() => {
    const defaults = items.filter((item) => item.defaultOpen).map((item) => item.id)
    return new Set(defaults)
  })

  function toggleItem(itemId) {
    setOpenItems((current) => {
      const next = new Set(current)
      if (next.has(itemId)) next.delete(itemId)
      else next.add(itemId)
      return next
    })
  }

  return (
    <div className={['ds-accordion', className].filter(Boolean).join(' ')}>
      {items.map((item) => {
        const isOpen = openItems.has(item.id)

        return (
          <section key={item.id} className={`ds-accordion-item ${isOpen ? 'open' : ''}`}>
            <button
              type="button"
              className="ds-accordion-trigger"
              aria-expanded={isOpen}
              onClick={() => toggleItem(item.id)}
            >
              <div className="ds-accordion-copy">
                <span className="ds-accordion-title">{item.title}</span>
                {item.description ? <span className="ds-accordion-description">{item.description}</span> : null}
              </div>
              <span className="ds-accordion-icon">{isOpen ? '−' : '+'}</span>
            </button>

            {isOpen ? <div className="ds-accordion-content">{item.content}</div> : null}
          </section>
        )
      })}
    </div>
  )
}
