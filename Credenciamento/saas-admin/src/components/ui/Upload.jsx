import React, { useEffect, useRef, useState } from 'react'
import Button from './Button'
import Input from './Input'
import { sanitizeAssetUrl } from '../../utils/assetUrl'
import './upload.css'

function isRemoteUrl(value) {
  return /^https?:\/\//i.test(value || '')
}

function isUrlLike(value) {
  if (!value) return false
  try {
    new URL(value)
    return true
  } catch {
    return false
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Nao foi possivel ler o arquivo.'))
    reader.readAsDataURL(file)
  })
}

export default function Upload({
  label,
  description,
  value,
  onChange,
  accept = 'image/png,image/svg+xml',
  helperText,
  buttonText = 'Selecionar arquivo',
  emptyTitle = 'Arraste e solte uma imagem aqui',
  emptyDescription = 'Ou clique para escolher um arquivo do computador.',
  urlLabel = 'URL da imagem',
  maxSizeMb = 2,
  className = '',
  disabled = false,
}) {
  const inputRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)
  const [showUrlField, setShowUrlField] = useState(() => isRemoteUrl(value))
  const [urlValue, setUrlValue] = useState(() => (isRemoteUrl(value) ? value : ''))
  const [error, setError] = useState('')

  useEffect(() => {
    setShowUrlField(isRemoteUrl(value))
    setUrlValue(isRemoteUrl(value) ? value : '')
  }, [value])

  async function handleFile(file) {
    if (!file) return

    const maxSize = maxSizeMb * 1024 * 1024
    if (file.size > maxSize) {
      setError(`O arquivo excede ${maxSizeMb} MB.`)
      return
    }

    try {
      const nextValue = await readFileAsDataUrl(file)
      setError('')
      setShowUrlField(false)
      setUrlValue('')
      onChange?.(nextValue)
    } catch (uploadError) {
      setError(uploadError.message)
    }
  }

  function handleDrop(event) {
    event.preventDefault()
    setIsDragging(false)
    if (disabled) return
    const file = event.dataTransfer.files?.[0]
    handleFile(file)
  }

  function applyUrl() {
    if (!urlValue.trim()) {
      onChange?.('')
      setError('')
      return
    }

    if (!isUrlLike(urlValue.trim())) {
      setError('Informe uma URL valida para a imagem.')
      return
    }

    setError('')
    onChange?.(urlValue.trim())
  }

  const previewValue = sanitizeAssetUrl(value)
  const hasPreview = Boolean(previewValue)
  const sourceLabel = previewValue?.startsWith('data:') ? 'Imagem local carregada no rascunho' : previewValue ? 'Imagem carregada por URL' : ''

  return (
    <div className={['ds-upload', className].filter(Boolean).join(' ')}>
      <div className="ds-upload__header">
        {label ? <span className="ds-upload__label">{label}</span> : null}
        {description ? <span className="ds-upload__description">{description}</span> : null}
      </div>

      <div className="ds-upload__content">
        <button
          type="button"
          className={`ds-upload__dropzone ${isDragging ? 'dragging' : ''} ${hasPreview ? 'has-preview' : ''}`}
          onDragOver={(event) => {
            event.preventDefault()
            if (!disabled) setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => !disabled && inputRef.current?.click()}
          disabled={disabled}
        >
          {hasPreview ? (
            <div className="ds-upload__preview-shell">
              <img src={previewValue} alt={label || 'Preview'} className="ds-upload__preview" />
            </div>
          ) : (
            <div className="ds-upload__placeholder">
              <strong>{emptyTitle}</strong>
              <span>{emptyDescription}</span>
            </div>
          )}
        </button>

        <div className="ds-upload__actions">
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            onChange={(event) => handleFile(event.target.files?.[0])}
            className="ds-upload__native-input"
            disabled={disabled}
          />

          <div className="ds-upload__buttons">
            <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()} disabled={disabled}>
              {buttonText}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setShowUrlField((current) => !current)
                setError('')
              }}
              disabled={disabled}
            >
              {showUrlField ? 'Ocultar URL' : 'Usar URL'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onChange?.('')
                setUrlValue('')
                setError('')
              }}
              disabled={disabled || !value}
            >
              Remover
            </Button>
          </div>

          {sourceLabel ? <span className="ds-upload__source">{sourceLabel}</span> : null}
          {helperText ? <span className="ds-upload__helper">{helperText}</span> : null}
          {error ? <span className="ds-upload__error">{error}</span> : null}
        </div>
      </div>

      {showUrlField ? (
        <div className="ds-upload__url">
          <Input
            label={urlLabel}
            value={urlValue}
            onChange={(event) => setUrlValue(event.target.value)}
            placeholder="https://suaempresa.com/logo.png"
          />
          <Button variant="secondary" onClick={applyUrl} disabled={disabled}>
            Aplicar URL
          </Button>
        </div>
      ) : null}
    </div>
  )
}
