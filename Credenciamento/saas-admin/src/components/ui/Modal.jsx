import React, { useEffect } from 'react'
import './modal.css'

export default function Modal({
  open,
  onClose,
  children,
  title,
  description,
  className = '',
  bodyClassName = '',
  closeOnOverlayClick = true,
  closeOnEscape = true,
}) {
  useEffect(() => {
    function onKey(event) {
      if (closeOnEscape && event.key === 'Escape') onClose?.()
    }

    if (open) window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeOnEscape, open, onClose])

  useEffect(() => {
    if (!open) return undefined

    const previousHtmlOverflow = document.documentElement.style.overflow
    const previousBodyOverflow = document.body.style.overflow

    document.documentElement.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'

    return () => {
      document.documentElement.style.overflow = previousHtmlOverflow
      document.body.style.overflow = previousBodyOverflow
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="ds-modal-overlay"
      onMouseDown={(event) => {
        if (closeOnOverlayClick && event.target.classList.contains('ds-modal-overlay')) onClose?.()
      }}
    >
      <div className={['ds-modal', className].filter(Boolean).join(' ')}>
        {title ? (
          <div className="ds-modal-header">
            <div className="ds-modal-header__copy">
              <h3>{title}</h3>
              {description ? <p>{description}</p> : null}
            </div>
            <button className="ds-modal-close" onClick={() => onClose?.()} aria-label="Fechar modal">×</button>
          </div>
        ) : null}
        <div className={['ds-modal-body', bodyClassName].filter(Boolean).join(' ')}>{children}</div>
      </div>
    </div>
  )
}
