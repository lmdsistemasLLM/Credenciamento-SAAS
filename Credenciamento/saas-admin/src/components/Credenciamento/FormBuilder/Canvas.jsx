import React from 'react'
import { Badge, Button, EmptyState } from '../../ui'
import DragDropArea from './DragDropArea'
import { fieldSupportsOptions, findFieldTemplate, isNumericFormField, isStructuralField } from './formLibrary'

function renderFieldPreview(item) {
  if (item.hidden || item.visible === false) {
    return <div className="cred-builder-field-card__hidden">Campo oculto para o participante.</div>
  }

  if (item.type === 'textarea') {
    return <textarea className="cred-builder-field-card__control" rows={3} placeholder={item.placeholder || ''} readOnly />
  }

  if (item.type === 'select' || item.type === 'multiselect') {
    return (
      <select className="cred-builder-field-card__control" multiple={item.type === 'multiselect'} disabled>
        <option>{item.placeholder || 'Selecione'}</option>
        {(item.options || []).map((option) => <option key={option}>{option}</option>)}
      </select>
    )
  }

  if (item.type === 'radio') {
    return (
      <div className="cred-builder-field-card__options">
        {(item.options || ['Opcao 1', 'Opcao 2']).map((option) => (
          <label key={option} className="cred-builder-field-card__choice">
            <input type="radio" disabled />
            <span>{option}</span>
          </label>
        ))}
      </div>
    )
  }

  if (item.type === 'checkbox' && fieldSupportsOptions(item.type) && item.options?.length) {
    return (
      <div className="cred-builder-field-card__options">
        {item.options.map((option) => (
          <label key={option} className="cred-builder-field-card__choice">
            <input type="checkbox" disabled />
            <span>{option}</span>
          </label>
        ))}
      </div>
    )
  }

  if (item.type === 'checkbox') {
    return (
      <label className="cred-builder-field-card__choice">
        <input type="checkbox" disabled />
        <span>{item.placeholder || 'Marcar esta opcao'}</span>
      </label>
    )
  }

  if (item.type === 'switch') {
    return (
      <div className="cred-builder-field-card__switch">
        <span>Ativar opcao</span>
        <span className="cred-builder-field-card__switch-ui" />
      </div>
    )
  }

  if (item.type === 'file' || item.type === 'photo' || item.type === 'signature') {
    return (
      <div className="cred-builder-field-card__upload">
        {item.type === 'signature' ? 'Area de assinatura' : item.type === 'photo' ? 'Selecionar foto' : 'Selecionar arquivo'}
      </div>
    )
  }

  return <input className="cred-builder-field-card__control" type="text" placeholder={item.placeholder || ''} readOnly />
}

function SectionTabs({
  sections,
  activeSectionId,
  onSelectSection,
  onCreateSection
}) {
  return (
    <div className="cred-builder-sections" role="tablist" aria-label="Etapas do formulario">
      {sections.map((section, index) => {
        const isActive = section.id === activeSectionId
        const title = section.sectionItem.content || section.sectionItem.title || `Etapa ${index + 1}`

        return (
          <button
            key={section.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`cred-builder-section-tab ${isActive ? 'is-active' : ''}`}
            onClick={() => onSelectSection?.(section.id)}
          >
            <span className="cred-builder-section-tab__index">{index + 1}</span>
            <span className="cred-builder-section-tab__copy">
              <strong>{title}</strong>
              <small>{section.items.length} campos</small>
            </span>
          </button>
        )
      })}

      <button type="button" className="cred-builder-section-tab cred-builder-section-tab--ghost" onClick={onCreateSection}>
        <span className="cred-builder-section-tab__index">+</span>
        <span className="cred-builder-section-tab__copy">
          <strong>Adicionar etapa</strong>
          <small>Nova etapa</small>
        </span>
      </button>
    </div>
  )
}

export default function Canvas({
  sections,
  activeSectionId,
  selectedId,
  onSelectSection,
  onCreateSection,
  onEditSection,
  onDuplicateSection,
  onRemoveSection,
  onMoveSection,
  onEditField,
  onDuplicateField,
  onRemoveField,
  onDropAt,
  onPreview,
  onAddField
}) {
  const activeSection = sections.find((section) => section.id === activeSectionId) || sections[0] || null
  const activeFields = activeSection?.items || []

  return (
    <div className="cred-builder-panel cred-builder-panel--canvas">
      <div className="cred-builder-panel__header cred-builder-panel__header--split cred-builder-panel__header--simple">
        <div>
          <strong>Etapas</strong>
          <span>Separe o formulário em partes simples quando houver muitos campos.</span>
        </div>
        <div className="cred-builder-panel__header-actions">
          <Button variant="secondary" size="sm" onClick={onCreateSection}>+ Nova etapa</Button>
        </div>
      </div>

      <SectionTabs
        sections={sections}
        activeSectionId={activeSection?.id}
        onSelectSection={onSelectSection}
        onCreateSection={onCreateSection}
      />

      {activeSection ? (
        <div className="cred-canvas-surface">
          <div className="cred-canvas-surface__head">
            <div className="cred-canvas-surface__copy">
              <h3>{activeSection.sectionItem.content || activeSection.sectionItem.title}</h3>
              <p>{activeSection.sectionItem.subtitle || 'Aqui ficam os campos que o participante preencherá nesta etapa.'}</p>
            </div>
            <div className="cred-canvas-surface__meta">
              <Badge tone="primary">{activeFields.length} campos</Badge>
              <Badge>{sections.length} etapas</Badge>
            </div>
          </div>

          <div className="cred-canvas-section-actions cred-canvas-section-actions--simple">
            <Button variant="secondary" size="sm" onClick={() => onEditSection?.(activeSection.id)}>Editar etapa</Button>
            <Button variant="secondary" size="sm" onClick={() => onMoveSection?.(activeSection.id, -1)} disabled={activeSection.order === 0}>← Mover</Button>
            <Button variant="secondary" size="sm" onClick={() => onMoveSection?.(activeSection.id, 1)} disabled={activeSection.order === sections.length - 1}>Mover →</Button>
            <Button variant="secondary" size="sm" onClick={() => onDuplicateSection?.(activeSection.id)}>Duplicar</Button>
            <Button variant="secondary" size="sm" onClick={() => onRemoveSection?.(activeSection.id)} disabled={sections.length <= 1}>Excluir</Button>
          </div>

          {activeFields.length ? (
            <div className="cred-canvas-list">
              {activeFields.map((item, index) => {
                const template = findFieldTemplate(item.type)
                const isActive = selectedId === item.id
                const showHelpText = Boolean(
                  item.helpText &&
                  item.helpText.trim() &&
                  item.helpText.trim() !== (item.placeholder || '').trim() &&
                  item.helpText.trim() !== (item.label || '').trim()
                )
                const actions = (
                  <div className="cred-builder-field-card__actions">
                    <Button variant="secondary" size="sm" onClick={(event) => { event.stopPropagation(); onEditField?.(item.id) }}>Editar</Button>
                    <Button variant="secondary" size="sm" onClick={(event) => { event.stopPropagation(); onDuplicateField?.(activeSection.id, item.id) }}>Duplicar</Button>
                    <Button variant="secondary" size="sm" onClick={(event) => { event.stopPropagation(); onRemoveField?.(activeSection.id, item.id) }}>Remover</Button>
                  </div>
                )

                return (
                  <React.Fragment key={item.id}>
                    <DragDropArea
                      onDrop={(payload) => onDropAt?.(payload, activeSection.id, index)}
                      variant="minimal"
                    />

                    <div
                      draggable
                      data-id={item.id}
                      className={`cred-simple-field-row ${isActive ? 'is-active' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => onEditField?.(item.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          onEditField?.(item.id)
                        }
                      }}
                      onDragStart={(event) => {
                        event.dataTransfer.setData(
                          'application/x-cred-builder',
                          JSON.stringify({ source: 'canvas', id: item.id })
                        )
                      }}
                    >
                      <span className="cred-simple-field-row__handle" aria-hidden="true">⋮⋮</span>

                      <span className="cred-simple-field-row__icon">
                        {template?.icon || (item.label || 'C').slice(0, 2).toUpperCase()}
                      </span>

                      <span className="cred-simple-field-row__copy">
                        <strong>{item.label || item.title || template?.label || 'Campo sem nome'}</strong>
                        <small>
                          {isStructuralField(item.type)
                            ? 'Elemento de organização'
                            : template?.label && template.label !== item.label
                              ? template.label
                              : item.placeholder || 'Campo de preenchimento'}
                        </small>
                      </span>

                      <span className="cred-simple-field-row__status">
                        {!isStructuralField(item.type) && item.required ? <Badge tone="danger">Obrigatório</Badge> : null}
                        {!isStructuralField(item.type) && isNumericFormField(item) ? <Badge tone="success">Busca no Totem</Badge> : null}
                        {!isStructuralField(item.type) && (item.hidden || item.visible === false) ? <Badge>Oculto</Badge> : null}
                      </span>

                      <span className="cred-simple-field-row__actions">
                        <Button variant="secondary" size="sm" onClick={(event) => { event.stopPropagation(); onEditField?.(item.id) }}>
                          Editar
                        </Button>
                        <Button variant="secondary" size="sm" onClick={(event) => { event.stopPropagation(); onDuplicateField?.(activeSection.id, item.id) }}>
                          Duplicar
                        </Button>
                        <Button variant="secondary" size="sm" onClick={(event) => { event.stopPropagation(); onRemoveField?.(activeSection.id, item.id) }}>
                          Remover
                        </Button>
                      </span>
                    </div>
                  </React.Fragment>
                )
              })}

              <div className="cred-simple-add-field">
                <Button variant="secondary" size="sm" onClick={onAddField}>+ Adicionar campo</Button>
                <span>Você também pode arrastar os campos para mudar a ordem.</span>
              </div>

              <DragDropArea
                onDrop={(payload) => onDropAt?.(payload, activeSection.id, activeFields.length)}
                label=""
                variant="minimal"
              />
            </div>
          ) : (
            <div className="cred-canvas-empty">
              <EmptyState
                icon="ETAPA"
                title="Esta etapa ainda está vazia"
                description="Adicione o primeiro campo que o participante deverá preencher."
                action={<Button size="sm" onClick={onAddField}>+ Adicionar campo</Button>}
              />
              <DragDropArea
                onDrop={(payload) => onDropAt?.(payload, activeSection.id, 0)}
                label=""
                variant="minimal"
              />
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}
