import React, { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { buildFormSteps, isNumericFormField, isStructuralField } from './formLibrary'

function renderInputByType(item) {
  if (item.hidden || item.visible === false) return null

  if (item.type === 'textarea') {
    return <textarea className="cred-form-preview__control" rows={4} placeholder={item.placeholder || ''} readOnly />
  }

  if (item.type === 'select' || item.type === 'multiselect') {
    return (
      <select className="cred-form-preview__control" multiple={item.type === 'multiselect'} disabled>
        <option>{item.placeholder || 'Selecione'}</option>
        {(item.options || []).map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    )
  }

  if (item.type === 'radio') {
    return (
      <div className="cred-form-preview__options">
        {(item.options || []).map((option) => (
          <label key={option} className="cred-form-preview__choice">
            <input type="radio" disabled />
            <span>{option}</span>
          </label>
        ))}
      </div>
    )
  }

  if (item.type === 'checkbox') {
    if (Array.isArray(item.options) && item.options.length) {
      return (
        <div className="cred-form-preview__options">
          {item.options.map((option) => (
            <label key={option} className="cred-form-preview__choice">
              <input type="checkbox" disabled />
              <span>{option}</span>
            </label>
          ))}
        </div>
      )
    }

    return (
      <label className="cred-form-preview__choice">
        <input type="checkbox" disabled />
        <span>Selecionar opcao</span>
      </label>
    )
  }

  if (item.type === 'switch') {
    return (
      <div className="cred-form-preview__switch">
        <span>Ativar opcao</span>
        <span className="cred-form-preview__switch-ui" />
      </div>
    )
  }

  if (item.type === 'file' || item.type === 'photo' || item.type === 'signature') {
    return <div className="cred-form-preview__upload">{item.type === 'signature' ? 'Area de assinatura' : 'Selecionar arquivo'}</div>
  }

  const numericOnly = isNumericFormField(item)

  return (
    <input
      className="cred-form-preview__control"
      type="text"
      inputMode={numericOnly ? 'numeric' : undefined}
      pattern={numericOnly ? '[0-9]*' : undefined}
      placeholder={item.placeholder || ''}
      readOnly
    />
  )
}

function Stepper({ steps, activeIndex, onStepChange }) {
  return (
    <div className="cred-form-stepper" role="tablist" aria-label="Etapas do formulario">
      {steps.map((step, index) => {
        const isActive = index === activeIndex
        const isCompleted = index < activeIndex

        return (
          <button
            key={step.id}
            type="button"
            className={`cred-form-stepper__item ${isActive ? 'is-active' : ''} ${isCompleted ? 'is-complete' : ''}`}
            onClick={() => onStepChange(index)}
          >
            <span className="cred-form-stepper__number">{index + 1}</span>
            <span className="cred-form-stepper__copy">
              <strong>{step.title || `Etapa ${index + 1}`}</strong>
              {step.description ? <small>{step.description}</small> : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export default function Preview({ items = [], title, description, compact = false }) {
  const deferredItems = useDeferredValue(items)
  const steps = useMemo(() => buildFormSteps(deferredItems), [deferredItems])
  const hasStepper = steps.length > 1
  const [activeStepIndex, setActiveStepIndex] = useState(0)

  useEffect(() => {
    setActiveStepIndex((current) => Math.min(current, Math.max(steps.length - 1, 0)))
  }, [steps.length])

  const activeItems = hasStepper
    ? (steps[activeStepIndex]?.items || []).filter((item) => item.type !== 'section')
    : deferredItems

  return (
    <div className={`cred-form-preview ${compact ? 'compact' : ''}`}>
      {title ? <strong className="cred-form-preview__title">{title}</strong> : null}
      {description ? <p className="cred-form-preview__description">{description}</p> : null}

      {hasStepper ? (
        <Stepper steps={steps} activeIndex={activeStepIndex} onStepChange={setActiveStepIndex} />
      ) : null}

      <div className="cred-form-preview__grid">
        {activeItems.map((item) => {
          if (isStructuralField(item.type)) {
            if (item.type === 'separator') {
              return <div key={item.id} className="cred-form-preview__separator" />
            }

            if (item.type === 'subtitle') {
              return <p key={item.id} className="cred-form-preview__subtitle">{item.content || item.title}</p>
            }

            return (
              <div key={item.id} className="cred-form-preview__section">
                <strong>{item.content || item.title}</strong>
                {item.subtitle ? <span>{item.subtitle}</span> : null}
              </div>
            )
          }

          return (
            <label key={item.id} className={`cred-form-preview__field cred-form-preview__field--${item.size || 'full'}`}>
              <span className="cred-form-preview__label">
                {item.label}
                {item.required ? <em>*</em> : null}
              </span>
              {renderInputByType(item)}
              {item.helpText ? <small className="cred-form-preview__help">{item.helpText}</small> : null}
            </label>
          )
        })}
      </div>

      {hasStepper ? (
        <div className="cred-form-preview__actions">
          <button
            type="button"
            className="cred-form-preview__action cred-form-preview__action--ghost"
            onClick={() => setActiveStepIndex((current) => Math.max(current - 1, 0))}
            disabled={activeStepIndex === 0}
          >
            Voltar
          </button>
          <button
            type="button"
            className="cred-form-preview__action"
            onClick={() => setActiveStepIndex((current) => Math.min(current + 1, steps.length - 1))}
            disabled={activeStepIndex === steps.length - 1}
          >
            {activeStepIndex === steps.length - 1 ? 'Ultima etapa' : 'Proximo'}
          </button>
        </div>
      ) : null}
    </div>
  )
}
