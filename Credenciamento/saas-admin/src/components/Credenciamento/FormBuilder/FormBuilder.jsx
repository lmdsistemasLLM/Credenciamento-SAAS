import React, { startTransition, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, Input, Modal, Textarea, useToast } from '../../ui'
import Canvas from './Canvas'
import FieldEditor from './FieldEditor'
import Preview from './Preview'
import Toolbox from './Toolbox'
import {
  buildFormSections,
  cloneFormItem,
  createFormItem,
  createSectionItem,
  findFieldTemplate,
  flattenFormSections
} from './formLibrary'

function cloneSection(section) {
  const clonedSectionItem = cloneFormItem(section.sectionItem, {
    title: section.sectionItem.title ? `${section.sectionItem.title} copia` : 'Nova secao',
    content: section.sectionItem.title ? `${section.sectionItem.title} copia` : 'Nova secao'
  })

  return {
    ...section,
    id: clonedSectionItem.id,
    sectionItem: clonedSectionItem,
    items: (section.items || []).map((item) => cloneFormItem(item))
  }
}

function findItemById(sections, itemId) {
  for (const section of sections) {
    const matchedItem = section.items.find((item) => item.id === itemId)
    if (matchedItem) {
      return {
        sectionId: section.id,
        item: matchedItem
      }
    }
  }

  return null
}

export default function FormBuilder({
  items,
  onChangeItems,
  previewTitle,
  previewDescription
}) {
  const { add } = useToast()
  const sections = useMemo(() => buildFormSections(items), [items])
  const [activeSectionId, setActiveSectionId] = useState(() => sections[0]?.id || null)
  const [selectedId, setSelectedId] = useState(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [fieldPickerOpen, setFieldPickerOpen] = useState(false)
  const [fieldModalOpen, setFieldModalOpen] = useState(false)
  const [fieldDraft, setFieldDraft] = useState(null)
  const [fieldInitialDraft, setFieldInitialDraft] = useState(null)
  const [sectionModalState, setSectionModalState] = useState({
    open: false,
    mode: 'create',
    sectionId: null,
    draft: { title: '', subtitle: '' }
  })
  const fieldTypeLabel = useMemo(() => {
    if (!fieldDraft) return ''
    return findFieldTemplate(fieldDraft.type)?.label || fieldDraft.label || fieldDraft.title || ''
  }, [fieldDraft])
  const hasUnsavedFieldChanges = useMemo(() => {
    if (!fieldDraft || !fieldInitialDraft) return false
    return JSON.stringify(fieldDraft) !== JSON.stringify(fieldInitialDraft)
  }, [fieldDraft, fieldInitialDraft])

  useEffect(() => {
    if (!sections.length) {
      setActiveSectionId(null)
      return
    }

    const hasActiveSection = sections.some((section) => section.id === activeSectionId)
    if (!hasActiveSection) {
      setActiveSectionId(sections[0].id)
    }
  }, [activeSectionId, sections])

  function commitSections(nextSections, options = {}) {
    const nextItems = flattenFormSections(nextSections)

    startTransition(() => {
      onChangeItems?.(nextItems)
      if (options.activeSectionId) {
        setActiveSectionId(options.activeSectionId)
      }
      if (options.selectedId !== undefined) {
        setSelectedId(options.selectedId)
      }
    })
  }

  function openCreateSectionModal() {
    setSectionModalState({
      open: true,
      mode: 'create',
      sectionId: null,
      draft: {
        title: `Etapa ${sections.length + 1}`,
        subtitle: ''
      }
    })
  }

  function openEditSectionModal(sectionId) {
    const section = sections.find((entry) => entry.id === sectionId)
    if (!section) return

    setSectionModalState({
      open: true,
      mode: 'edit',
      sectionId,
      draft: {
        title: section.sectionItem.title || section.sectionItem.content || '',
        subtitle: section.sectionItem.subtitle || ''
      }
    })
  }

  function handleSaveSectionModal() {
    const trimmedTitle = sectionModalState.draft.title.trim() || `Etapa ${sections.length + 1}`

    if (sectionModalState.mode === 'create') {
      const nextSectionItem = createSectionItem(trimmedTitle)
      const nextSection = {
        id: nextSectionItem.id,
        order: sections.length,
        sectionItem: {
          ...nextSectionItem,
          title: trimmedTitle,
          content: trimmedTitle,
          subtitle: sectionModalState.draft.subtitle.trim()
        },
        items: []
      }

      const nextSections = [...sections, nextSection]
      commitSections(nextSections, { activeSectionId: nextSection.id, selectedId: null })
      setSectionModalState({ open: false, mode: 'create', sectionId: null, draft: { title: '', subtitle: '' } })
      return
    }

    const nextSections = sections.map((section) => {
      if (section.id !== sectionModalState.sectionId) return section

      return {
        ...section,
        sectionItem: {
          ...section.sectionItem,
          title: trimmedTitle,
          content: trimmedTitle,
          subtitle: sectionModalState.draft.subtitle.trim()
        }
      }
    })

    commitSections(nextSections, { activeSectionId: sectionModalState.sectionId, selectedId })
    setSectionModalState({ open: false, mode: 'create', sectionId: null, draft: { title: '', subtitle: '' } })
  }

  function handleAdd(type, sectionId = activeSectionId, insertIndex) {
    if (type === 'section') {
      openCreateSectionModal()
      return
    }

    const nextItem = createFormItem(type)
    if (!nextItem) return

    const targetSectionId = sectionId || sections[0]?.id
    const nextSections = sections.map((section) => {
      if (section.id !== targetSectionId) return section

      const nextItems = [...section.items]
      const safeIndex = typeof insertIndex === 'number' ? insertIndex : nextItems.length
      nextItems.splice(safeIndex, 0, nextItem)

      return {
        ...section,
        items: nextItems
      }
    })

    commitSections(nextSections, { activeSectionId: targetSectionId, selectedId: nextItem.id })

  }

  function handleDuplicateSection(sectionId) {
    const sectionIndex = sections.findIndex((section) => section.id === sectionId)
    if (sectionIndex < 0) return

    const nextSections = [...sections]
    const duplicatedSection = cloneSection(nextSections[sectionIndex])
    nextSections.splice(sectionIndex + 1, 0, duplicatedSection)
    commitSections(nextSections, { activeSectionId: duplicatedSection.id, selectedId: null })
  }

  function handleRemoveSection(sectionId) {
    if (sections.length <= 1) return

    const sectionIndex = sections.findIndex((section) => section.id === sectionId)
    if (sectionIndex < 0) return

    const nextSections = sections.filter((section) => section.id !== sectionId)
    const fallbackSection = nextSections[Math.max(sectionIndex - 1, 0)] || nextSections[0]
    commitSections(nextSections, { activeSectionId: fallbackSection?.id || null, selectedId: null })
  }

  function handleMoveSection(sectionId, direction) {
    const sectionIndex = sections.findIndex((section) => section.id === sectionId)
    const nextIndex = sectionIndex + direction
    if (sectionIndex < 0 || nextIndex < 0 || nextIndex >= sections.length) return

    const nextSections = [...sections]
    const [movedSection] = nextSections.splice(sectionIndex, 1)
    nextSections.splice(nextIndex, 0, movedSection)
    commitSections(nextSections, { activeSectionId: sectionId, selectedId })
  }

  function handleEditField(itemId) {
    const matched = findItemById(sections, itemId)
    if (!matched) return

    const nextDraft = {
      ...matched.item,
      options: Array.isArray(matched.item.options) ? [...matched.item.options] : []
    }

    setSelectedId(itemId)
    setFieldDraft(nextDraft)
    setFieldInitialDraft(nextDraft)
    setFieldModalOpen(true)
  }

  function buildFieldName(label, currentName) {
    const slug = String(label || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')

    return currentName || slug || `campo_${Date.now()}`
  }

  function closeFieldModal({ force = false } = {}) {
    if (!force && hasUnsavedFieldChanges) {
      const shouldDiscard = window.confirm('Existem alteracoes nao salvas. Deseja descartar e fechar o editor?')
      if (!shouldDiscard) return
    }

    setFieldModalOpen(false)
    setFieldDraft(null)
    setFieldInitialDraft(null)
  }

  function handleSaveField() {
    if (!fieldDraft) return
    const sanitizedField = fieldDraft.kind === 'field'
      ? {
          ...fieldDraft,
          name: buildFieldName(fieldDraft.label, fieldDraft.name)
        }
      : fieldDraft

    const nextSections = sections.map((section) => {
      if (!section.items.some((item) => item.id === sanitizedField.id)) return section

      return {
        ...section,
        items: section.items.map((item) => (item.id === sanitizedField.id ? { ...sanitizedField } : item))
      }
    })

    commitSections(nextSections, { activeSectionId, selectedId: sanitizedField.id })
    add({ message: 'Campo atualizado com sucesso.', type: 'success' })
    closeFieldModal({ force: true })
  }

  function handleDuplicateField(sectionId, itemId) {
    let duplicatedId = null

    const nextSections = sections.map((section) => {
      if (section.id !== sectionId) return section

      const itemIndex = section.items.findIndex((item) => item.id === itemId)
      if (itemIndex < 0) return section

      const duplicatedItem = cloneFormItem(section.items[itemIndex])
      duplicatedId = duplicatedItem.id
      const nextItems = [...section.items]
      nextItems.splice(itemIndex + 1, 0, duplicatedItem)

      return {
        ...section,
        items: nextItems
      }
    })

    commitSections(nextSections, { activeSectionId: sectionId, selectedId: duplicatedId || itemId })
  }

  function handleRemoveField(sectionId, itemId) {
    const nextSections = sections.map((section) => (
      section.id === sectionId
        ? {
            ...section,
            items: section.items.filter((item) => item.id !== itemId)
          }
        : section
    ))

    commitSections(nextSections, { activeSectionId: sectionId, selectedId: selectedId === itemId ? null : selectedId })
  }

  function handleDropAt(payload, targetSectionId, targetIndex) {
    if (payload.source === 'toolbox') {
      handleAdd(payload.type, targetSectionId, targetIndex)
      return
    }

    if (payload.source !== 'canvas') return

    const nextSections = sections.map((section) => ({
      ...section,
      items: [...section.items]
    }))

    let movedItem = null
    let sourceSectionId = null

    nextSections.forEach((section) => {
      const itemIndex = section.items.findIndex((item) => item.id === payload.id)
      if (itemIndex >= 0) {
        sourceSectionId = section.id
        ;[movedItem] = section.items.splice(itemIndex, 1)
      }
    })

    if (!movedItem) return

    const targetSection = nextSections.find((section) => section.id === targetSectionId)
    if (!targetSection) return

    const safeIndex = Math.min(Math.max(targetIndex, 0), targetSection.items.length)
    targetSection.items.splice(safeIndex, 0, movedItem)
    commitSections(nextSections, {
      activeSectionId: targetSectionId,
      selectedId: payload.id || selectedId
    })

    if (sourceSectionId !== targetSectionId) {
      setActiveSectionId(targetSectionId)
    }
  }

  function handleAddFromPicker(type) {
    if (type === 'section') {
      setFieldPickerOpen(false)
      openCreateSectionModal()
      return
    }

    handleAdd(type)
    setFieldPickerOpen(false)
  }

  const totalFields = sections.reduce((total, section) => total + section.items.length, 0)

  return (
    <>
      <Card className="cred-section-card cred-builder-shell cred-builder-shell--simple">
        <div className="cred-builder-simple-head">
          <div>
            <span className="cred-section-kicker">Formulário</span>
            <h2>Formulário de inscrição</h2>
            <p>Escolha os campos, organize as etapas e edite somente o que realmente precisa.</p>
          </div>

          <div className="cred-builder-simple-head__actions">
            <div className="cred-builder-simple-head__summary">
              <Badge tone="primary">{totalFields} campos</Badge>
              <Badge>{sections.length} {sections.length === 1 ? 'etapa' : 'etapas'}</Badge>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setPreviewOpen(true)}>
              Ver formulário
            </Button>
            <Button size="sm" onClick={() => setFieldPickerOpen(true)}>
              + Adicionar campo
            </Button>
          </div>
        </div>

        <Canvas
          sections={sections}
          activeSectionId={activeSectionId}
          selectedId={selectedId}
          onSelectSection={setActiveSectionId}
          onCreateSection={openCreateSectionModal}
          onEditSection={openEditSectionModal}
          onDuplicateSection={handleDuplicateSection}
          onRemoveSection={handleRemoveSection}
          onMoveSection={handleMoveSection}
          onEditField={handleEditField}
          onDuplicateField={handleDuplicateField}
          onRemoveField={handleRemoveField}
          onDropAt={handleDropAt}
          onPreview={() => setPreviewOpen(true)}
          onAddField={() => setFieldPickerOpen(true)}
        />
      </Card>

      <Modal
        open={fieldPickerOpen}
        onClose={() => setFieldPickerOpen(false)}
        title="Adicionar campo"
        description="Escolha o que o participante deverá preencher nesta etapa."
        className="ds-modal--field-picker"
        bodyClassName="ds-modal-body--field-picker"
      >
        <Toolbox onAdd={handleAddFromPicker} />
      </Modal>

      <Modal
        open={fieldModalOpen}
        onClose={() => closeFieldModal()}
        title="Editar campo"
        description={fieldTypeLabel ? `Campo ${fieldTypeLabel.toLowerCase()}` : 'Ajuste o campo selecionado'}
        className="ds-modal--field-editor"
        bodyClassName="ds-modal-body--field-editor"
      >
        <FieldEditor
          draft={fieldDraft}
          onChange={setFieldDraft}
          onCancel={() => closeFieldModal()}
          onSave={handleSaveField}
        />
      </Modal>

      <Modal
        open={sectionModalState.open}
        onClose={() => setSectionModalState({ open: false, mode: 'create', sectionId: null, draft: { title: '', subtitle: '' } })}
        title={sectionModalState.mode === 'create' ? 'Nova etapa' : 'Editar etapa'}
        className="ds-modal--compact-builder"
        bodyClassName="ds-modal-body--builder"
      >
        <div className="cred-section-modal">
          <Input
            label="Nome da etapa"
            value={sectionModalState.draft.title}
            onChange={(event) => setSectionModalState((current) => ({
              ...current,
              draft: {
                ...current.draft,
                title: event.target.value
              }
            }))}
            placeholder="Dados pessoais"
          />
          <Textarea
            label="Descricao curta"
            value={sectionModalState.draft.subtitle}
            onChange={(event) => setSectionModalState((current) => ({
              ...current,
              draft: {
                ...current.draft,
                subtitle: event.target.value
              }
            }))}
            rows={3}
            placeholder="Explique rapidamente o objetivo desta etapa"
          />
          <div className="cred-field-modal__actions">
            <Button variant="secondary" onClick={() => setSectionModalState({ open: false, mode: 'create', sectionId: null, draft: { title: '', subtitle: '' } })}>Cancelar</Button>
            <Button onClick={handleSaveSectionModal}>Salvar</Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Visualizar formulario"
        className="ds-modal--preview"
        bodyClassName="ds-modal-body--preview"
      >
        <div className="cred-builder-preview-modal">
          <Preview items={items} title={previewTitle} description={previewDescription} />
        </div>
      </Modal>
    </>
  )
}
