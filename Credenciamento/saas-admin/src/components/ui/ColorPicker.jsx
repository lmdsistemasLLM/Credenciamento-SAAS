import React, { useEffect, useState } from 'react'
import './color-picker.css'

function isValidHex(value) {
  return /^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(value || '')
}

function normalizeHex(value, fallback = '#1e6fff') {
  if (!value) return fallback
  const prefixed = value.startsWith('#') ? value : `#${value}`

  if (!isValidHex(prefixed)) return fallback

  if (prefixed.length === 4) {
    return `#${prefixed[1]}${prefixed[1]}${prefixed[2]}${prefixed[2]}${prefixed[3]}${prefixed[3]}`.toLowerCase()
  }

  return prefixed.toLowerCase()
}

export default function ColorPicker({ label, description, value = '#1e6fff', onChange, className = '' }) {
  const normalizedValue = normalizeHex(value)
  const [textValue, setTextValue] = useState(normalizedValue)
  const [hasError, setHasError] = useState(false)

  useEffect(() => {
    setTextValue(normalizedValue)
    setHasError(false)
  }, [normalizedValue])

  function handleTextChange(nextValue) {
    setTextValue(nextValue)

    if (!nextValue.trim()) {
      setHasError(false)
      return
    }

    if (isValidHex(nextValue)) {
      setHasError(false)
      onChange?.(normalizeHex(nextValue))
      return
    }

    setHasError(true)
  }

  function handleBlur() {
    const nextValue = isValidHex(textValue) ? normalizeHex(textValue) : normalizedValue
    setTextValue(nextValue)
    setHasError(false)
    onChange?.(nextValue)
  }

  function handlePaletteChange(nextValue) {
    const safeValue = normalizeHex(nextValue, normalizedValue)
    setTextValue(safeValue)
    setHasError(false)
    onChange?.(safeValue)
  }

  return (
    <div className={['ds-color-picker', className].filter(Boolean).join(' ')}>
      <div className="ds-color-picker__meta">
        {label ? <span className="ds-color-picker__label">{label}</span> : null}
        {description ? <span className="ds-color-picker__description">{description}</span> : null}
      </div>

      <div className="ds-color-picker__controls">
        <label className="ds-color-picker__swatch" style={{ background: normalizedValue }}>
          <input type="color" value={normalizedValue} onChange={(event) => handlePaletteChange(event.target.value)} />
        </label>

        <input
          type="text"
          value={textValue}
          className={`ds-color-picker__input ${hasError ? 'is-invalid' : ''}`}
          onChange={(event) => handleTextChange(event.target.value)}
          onBlur={handleBlur}
          spellCheck="false"
          aria-label={label || 'Cor'}
        />
      </div>

      <div className="ds-color-picker__status">
        <div className="ds-color-picker__preview">
          <span className="ds-color-picker__preview-swatch" style={{ background: normalizedValue }} />
          <strong>{normalizedValue.toUpperCase()}</strong>
        </div>
        <span className={`ds-color-picker__status-message ${hasError ? 'ds-color-picker__status-message--error' : ''}`}>
          {hasError
            ? 'HEX invalido. Use #RGB ou #RRGGBB. Ao sair do campo, o valor volta para a ultima cor valida.'
            : 'Use o seletor nativo ou informe o valor hexadecimal da cor.'}
        </span>
      </div>
    </div>
  )
}
