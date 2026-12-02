import React, { useState } from 'react'

function readDragPayload(event) {
  try {
    const rawValue = event.dataTransfer.getData('application/x-cred-builder')
    return rawValue ? JSON.parse(rawValue) : null
  } catch {
    return null
  }
}

export default function DragDropArea({ onDrop, label = 'Solte aqui', variant = 'default' }) {
  const [isActive, setIsActive] = useState(false)

  return (
    <div
      className={`cred-builder-drop-area cred-builder-drop-area--${variant} ${isActive ? 'is-active' : ''}`}
      onDragOver={(event) => {
        event.preventDefault()
        if (!isActive) setIsActive(true)
      }}
      onDragLeave={() => setIsActive(false)}
      onDrop={(event) => {
        event.preventDefault()
        setIsActive(false)
        const payload = readDragPayload(event)
        if (payload) onDrop?.(payload)
      }}
    >
      {variant !== 'minimal' ? <span className="cred-builder-drop-area__icon">+</span> : null}
      {label ? <span>{label}</span> : null}
    </div>
  )
}
