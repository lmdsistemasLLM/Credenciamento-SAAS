import React, { useEffect, useMemo, useState } from 'react'
import Layout from '../../components/Layout'
import { Button, Input, Modal, Skeleton, Textarea, useToast } from '../../components/ui'
import EventEditor, { firstStepWithError } from './EventEditor'
import { EventCard, EventRow, EvIcon, STATUS_META } from './eventVisuals'
import { authorizedJsonFetch, isSessionExpiredResponse } from '../../services/adminSession'
import { buildEventPublicUrl } from '../../services/publicUrlBuilder'
import './events-page.css'

const STATUS_LABELS = {
  draft: 'Rascunho',
  active: 'Ativo',
  closed: 'Encerrado',
  cancelled: 'Cancelado'
}

const STATUS_TONES = {
  draft: 'amber',
  active: 'green',
  closed: 'slate',
  cancelled: 'red'
}

const CREATE_STATUS_OPTIONS = [
  { value: 'draft', label: 'Rascunho' },
  { value: 'active', label: 'Ativo' },
  { value: 'closed', label: 'Encerrado' }
]

const EDIT_STATUS_OPTIONS = [
  { value: 'draft', label: 'Rascunho' },
  { value: 'active', label: 'Ativo' },
  { value: 'closed', label: 'Encerrado' }
]

const DEFAULT_EVENT_EDITOR_TAB = 'dados'

const SORT_OPTIONS = [
  { value: 'createdAt:desc', label: 'Criados por último' },
  { value: 'startsAt:asc', label: 'Data do evento (mais cedo)' },
  { value: 'startsAt:desc', label: 'Data do evento (mais tarde)' },
  { value: 'name:asc', label: 'Nome (A a Z)' }
]

const STATUS_FILTERS = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Ativos' },
  { value: 'draft', label: 'Rascunhos' },
  { value: 'closed', label: 'Encerrados' },
  { value: 'cancelled', label: 'Cancelados' }
]

const VIEW_KEY = 'ADMIN_EVENTS_VIEW'

function readView() {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'
  } catch {
    return 'grid'
  }
}

function EventsSkeleton() {
  return (
    <div className="ev-grid">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="ev-card ev-card--skeleton">
          <Skeleton height={150} />
          <div className="ev-card__body">
            <Skeleton width="70%" height={18} />
            <Skeleton width="90%" height={12} />
            <Skeleton width="60%" height={12} />
          </div>
        </div>
      ))}
    </div>
  )
}

const EVENT_TYPE_OPTIONS = [
  { value: 'in_person', label: 'Presencial' },
  { value: 'online', label: 'Online' }
]

const BOOLEAN_SELECT_OPTIONS = {
  registrations: [
    { value: 'true', label: 'Aberta' },
    { value: 'false', label: 'Fechada' }
  ],
  approval: [
    { value: 'true', label: 'Automática' },
    { value: 'false', label: 'Manual' }
  ]
}

const EVENT_EDITOR_TABS = [
  { value: 'dados', label: 'Dados principais' },
  { value: 'agenda', label: 'Agenda' },
  { value: 'local', label: 'Local' },
  { value: 'inscricoes', label: 'Inscrições' }
]

const CANCELLED_DELETE_BLOCKED_MESSAGE = 'Eventos cancelados não podem ser excluídos. Eles permanecem no histórico para auditoria.'
const EVENT_LOCAL_FIELDS = new Set([
  'linkEvento',
  'cep',
  'rua',
  'numero',
  'bairro',
  'cidade',
  'estado',
  'complemento',
  'referencia',
  'responsavelEvento',
  'telefoneEvento',
  'emailEvento'
])

function pickFirst(...values) {
  return values.find((value) => value !== undefined && value !== null)
}

function hasLocalTabError(errors) {
  return Object.keys(errors || {}).some((field) => EVENT_LOCAL_FIELDS.has(field))
}

function isAssetLike(value) {
  if (!value) return true
  if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(String(value).trim())) return true

  try {
    new URL(value)
    return true
  } catch {
    return false
  }
}

function formatDate(value) {
  if (!value) return 'Sem agenda'

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'Sem agenda'

  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(parsed)
}

function getEventPublicToken(event) {
  return event?.publicToken || event?.id || ''
}

function combineDateTime(dateValue, timeValue) {
  if (!dateValue) return null
  const normalizedTime = timeValue || '00:00'
  return new Date(`${dateValue}T${normalizedTime}:00`).toISOString()
}

function toDateTimeParts(value) {
  if (!value) {
    return { date: '', time: '' }
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return { date: '', time: '' }
  }

  const pad = (entry) => String(entry).padStart(2, '0')

  return {
    date: `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`,
    time: `${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`
  }
}

function getEventLocationLabel(eventOrLocation) {
  const location = eventOrLocation?.location ?? eventOrLocation ?? null
  const address = location?.address ?? location?.addressJson ?? location

  if (!location) {
    return 'Local nao informado'
  }

  const locationType = pickFirst(location.type, location.eventMode, location.modalidade)
  const onlineUrl = pickFirst(location.onlineUrl, location.linkEvento)

  if (locationType === 'online') {
    return onlineUrl || 'Evento online'
  }

  const parts = [
    pickFirst(address.street, location.street, location.addressLine, location.endereco, location.rua),
    pickFirst(address.number, location.addressNumber, location.number, location.numero),
    pickFirst(address.district, location.district, location.neighborhood, location.bairro),
    pickFirst(address.city, location.city),
    pickFirst(address.state, location.state)
  ].filter(Boolean)

  if (parts.length) {
    return parts.join(', ')
  }

  return onlineUrl || 'Local nao informado'
}

function toEditFormState(event) {
  const safeEvent = event ?? {}
  const location = safeEvent.location ?? safeEvent
  const address = safeEvent.address ?? safeEvent.addressJson ?? location.address ?? location.addressJson ?? {}
  const contact = safeEvent.contact ?? safeEvent.contactJson ?? {}
  const registration = safeEvent.registration ?? safeEvent
  const startsAt = toDateTimeParts(pickFirst(safeEvent.startsAt, safeEvent.startAt))
  const endsAt = toDateTimeParts(pickFirst(safeEvent.endsAt, safeEvent.endAt))
  const registrationStartsAt = toDateTimeParts(
    pickFirst(registration.registrationStartsAt, registration.registrationStartAt)
  )
  const registrationEndsAt = toDateTimeParts(
    pickFirst(registration.registrationEndsAt, registration.registrationEndAt)
  )

  return {
    nome: safeEvent.name || '',
    descricao: safeEvent.description || '',
    imagemEvento: safeEvent.eventImageUrl || safeEvent.imageUrl || '',
    dataInicio: startsAt.date,
    horaInicio: startsAt.time,
    dataFim: endsAt.date,
    horaFim: endsAt.time,
    status: safeEvent.status || 'draft',
    tipoEvento: safeEvent.eventMode || 'in_person',
    linkEvento: pickFirst(safeEvent.onlineUrl, location.onlineUrl, safeEvent.linkEvento) || '',
    cep: pickFirst(address.zipcode, safeEvent.zipcode, location.postalCode, safeEvent.postalCode) || '',
    rua: pickFirst(address.street, safeEvent.street, location.addressLine, safeEvent.addressLine) || '',
    numero: pickFirst(address.number, safeEvent.number, location.addressNumber, safeEvent.addressNumber) || '',
    bairro: pickFirst(address.district, safeEvent.district, location.district) || '',
    cidade: pickFirst(address.city, safeEvent.city, location.city) || '',
    estado: pickFirst(address.state, safeEvent.state, location.state) || '',
    complemento: pickFirst(address.complement, safeEvent.complement) || '',
    referencia: pickFirst(address.reference, safeEvent.reference) || '',
    responsavelEvento: pickFirst(contact.responsible, safeEvent.contactResponsible) || '',
    telefoneEvento: pickFirst(contact.phone, safeEvent.contactPhone) || '',
    emailEvento: pickFirst(contact.email, safeEvent.contactEmail) || '',
    limiteParticipantes: safeEvent.participantLimit ? String(safeEvent.participantLimit) : '',
    permitirInscricoes: registration.registrationsEnabled ?? registration.enabled ?? true,
    dataInicioInscricoes: registrationStartsAt.date,
    horaInicioInscricoes: registrationStartsAt.time,
    dataFimInscricoes: registrationEndsAt.date,
    horaFimInscricoes: registrationEndsAt.time,
    aprovacaoAutomatica: safeEvent.autoApproveRegistrations ?? false
  }
}

function validateEventForm(form) {
  const nextErrors = {}

  if (!form.nome.trim()) {
    nextErrors.nome = 'Informe o nome do evento.'
  }

  if (form.imagemEvento && !isAssetLike(form.imagemEvento)) {
    nextErrors.imagemEvento = 'Informe uma URL válida ou faça upload de uma imagem do evento.'
  }

  if (form.dataFim && !form.dataInicio) {
    nextErrors.dataInicio = 'Defina a data inicial antes da data final.'
  }

  const startsAt = combineDateTime(form.dataInicio, form.horaInicio)
  const endsAt = combineDateTime(form.dataFim, form.horaFim)

  if (startsAt && endsAt && new Date(endsAt) < new Date(startsAt)) {
    nextErrors.dataFim = 'A data final não pode ser anterior ao início.'
  }

  const registrationStartsAt = combineDateTime(form.dataInicioInscricoes, form.horaInicioInscricoes)
  const registrationEndsAt = combineDateTime(form.dataFimInscricoes, form.horaFimInscricoes)
  if (registrationStartsAt && registrationEndsAt && new Date(registrationEndsAt) < new Date(registrationStartsAt)) {
    nextErrors.dataFimInscricoes = 'A data final das inscrições não pode ser anterior ao início.'
  }

  if (form.limiteParticipantes && Number(form.limiteParticipantes) <= 0) {
    nextErrors.limiteParticipantes = 'Informe um limite válido de participantes.'
  }

  if (form.tipoEvento === 'online' && !form.linkEvento.trim()) {
    nextErrors.linkEvento = 'Informe o link da sala para o evento online.'
  }

  if (form.emailEvento.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.emailEvento.trim())) {
    nextErrors.emailEvento = 'Informe um e-mail válido para o contato do evento.'
  }

  return nextErrors
}

function buildCreatePayload(form) {
  return {
    nome: form.nome.trim(),
    descricao: form.descricao.trim() || null,
    imagemEvento: form.imagemEvento?.trim() || null,
    status: form.status,
    dataInicio: combineDateTime(form.dataInicio, form.horaInicio),
    dataFim: combineDateTime(form.dataFim, form.horaFim),
    modalidade: form.tipoEvento,
    cep: form.tipoEvento === 'online' ? null : form.cep.trim() || null,
    rua: form.tipoEvento === 'online' ? null : form.rua.trim() || null,
    numero: form.tipoEvento === 'online' ? null : form.numero.trim() || null,
    bairro: form.tipoEvento === 'online' ? null : form.bairro.trim() || null,
    cidade: form.tipoEvento === 'online' ? null : form.cidade.trim() || null,
    estado: form.tipoEvento === 'online' ? null : form.estado.trim() || null,
    complemento: form.tipoEvento === 'online' ? null : form.complemento.trim() || null,
    referencia: form.tipoEvento === 'online' ? null : form.referencia.trim() || null,
    linkEvento: form.tipoEvento === 'online' ? form.linkEvento.trim() || null : null,
    responsavelEvento: form.responsavelEvento.trim() || null,
    telefoneEvento: form.telefoneEvento.trim() || null,
    emailEvento: form.emailEvento.trim() || null,
    permitirInscricoes: Boolean(form.permitirInscricoes),
    dataInicioInscricoes: combineDateTime(form.dataInicioInscricoes, form.horaInicioInscricoes),
    dataFimInscricoes: combineDateTime(form.dataFimInscricoes, form.horaFimInscricoes),
    limiteParticipantes: form.limiteParticipantes ? Number(form.limiteParticipantes) : null,
    aprovacaoAutomatica: Boolean(form.aprovacaoAutomatica)
  }
}

function buildEditPayload(form) {
  return {
    nome: form.nome.trim(),
    descricao: form.descricao.trim() || null,
    imagemEvento: form.imagemEvento?.trim() || null,
    status: form.status,
    dataInicio: combineDateTime(form.dataInicio, form.horaInicio),
    dataFim: combineDateTime(form.dataFim, form.horaFim),
    modalidade: form.tipoEvento,
    cep: form.tipoEvento === 'online' ? null : form.cep.trim() || null,
    rua: form.tipoEvento === 'online' ? null : form.rua.trim() || null,
    numero: form.tipoEvento === 'online' ? null : form.numero.trim() || null,
    bairro: form.tipoEvento === 'online' ? null : form.bairro.trim() || null,
    cidade: form.tipoEvento === 'online' ? null : form.cidade.trim() || null,
    estado: form.tipoEvento === 'online' ? null : form.estado.trim() || null,
    complemento: form.tipoEvento === 'online' ? null : form.complemento.trim() || null,
    referencia: form.tipoEvento === 'online' ? null : form.referencia.trim() || null,
    linkEvento: form.tipoEvento === 'online' ? form.linkEvento.trim() || null : null,
    responsavelEvento: form.responsavelEvento.trim() || null,
    telefoneEvento: form.telefoneEvento.trim() || null,
    emailEvento: form.emailEvento.trim() || null,
    permitirInscricoes: Boolean(form.permitirInscricoes),
    dataInicioInscricoes: combineDateTime(form.dataInicioInscricoes, form.horaInicioInscricoes),
    dataFimInscricoes: combineDateTime(form.dataFimInscricoes, form.horaFimInscricoes),
    limiteParticipantes: form.limiteParticipantes ? Number(form.limiteParticipantes) : null,
    aprovacaoAutomatica: Boolean(form.aprovacaoAutomatica)
  }
}

function getEditStatusOptions(event) {
  if (event?.status === 'cancelled') {
    return [{ value: 'cancelled', label: 'Cancelado' }]
  }

  return EDIT_STATUS_OPTIONS
}

const initialCreateForm = {
  nome: '',
  descricao: '',
  imagemEvento: '',
  dataInicio: '',
  horaInicio: '',
  dataFim: '',
  horaFim: '',
  status: 'active',
  tipoEvento: 'in_person',
  linkEvento: '',
  cep: '',
  rua: '',
  numero: '',
  bairro: '',
  cidade: '',
  estado: '',
  complemento: '',
  referencia: '',
  responsavelEvento: '',
  telefoneEvento: '',
  emailEvento: '',
  limiteParticipantes: '',
  permitirInscricoes: true,
  dataInicioInscricoes: '',
  horaInicioInscricoes: '',
  dataFimInscricoes: '',
  horaFimInscricoes: '',
  aprovacaoAutomatica: false
}

const initialCancelForm = {
  motivo: '',
  observacaoInterna: '',
  confirmarCancelamento: false
}

export default function EventsPage({ route, activeKey, navigateTo, onLogout }) {
  const { add } = useToast()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [view, setView] = useState(readView)
  const [orderBy, setOrderBy] = useState('createdAt')
  const [order, setOrder] = useState('desc')
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [publicEvent, setPublicEvent] = useState(null)
  const [editingEvent, setEditingEvent] = useState(null)
  const [cancelEvent, setCancelEvent] = useState(null)
  const [deleteEvent, setDeleteEvent] = useState(null)
  const [duplicateEvent, setDuplicateEvent] = useState(null)
  const [createTab, setCreateTab] = useState(DEFAULT_EVENT_EDITOR_TAB)
  const [editTab, setEditTab] = useState(DEFAULT_EVENT_EDITOR_TAB)
  const [creating, setCreating] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [cancellingEvent, setCancellingEvent] = useState(false)
  const [deletingEvent, setDeletingEvent] = useState(false)
  const [duplicatingEvent, setDuplicatingEvent] = useState(false)
  const [createErrors, setCreateErrors] = useState({})
  const [editErrors, setEditErrors] = useState({})
  const [cancelErrors, setCancelErrors] = useState({})
  const [createForm, setCreateForm] = useState(initialCreateForm)
  const [editForm, setEditForm] = useState(() => toEditFormState(null))
  const [cancelForm, setCancelForm] = useState(initialCancelForm)

  useEffect(() => {
    let active = true

    async function loadEvents() {
      setLoading(true)
      setLoadError('')

      try {
        const params = new URLSearchParams({
          page: '1',
          limit: '100',
          orderBy,
          order
        })

        if (search.trim()) params.set('search', search.trim())

        const { response, body } = await authorizedJsonFetch(`/api/v1/admin/eventos?${params.toString()}`)

        if (isSessionExpiredResponse(response, body)) {
          return
        }

        if (!response.ok) {
          throw new Error(body?.message || 'Nao foi possivel carregar os eventos.')
        }

        if (!active) return
        setItems(body.data || [])
        setMeta(body.meta || null)
        setLoadError('')
      } catch (error) {
        if (!active) return
        setLoadError(error.message || 'Nao foi possivel carregar os eventos.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadEvents()

    return () => {
      active = false
    }
  }, [add, onLogout, order, orderBy, refreshKey, search])

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  function changeView(nextView) {
    setView(nextView)
    try { window.localStorage.setItem(VIEW_KEY, nextView) } catch { /* sem armazenamento */ }
  }

  const statusCounts = useMemo(() => {
    const counts = { all: items.length }
    items.forEach((item) => { counts[item.status] = (counts[item.status] || 0) + 1 })
    return counts
  }, [items])

  const visibleItems = useMemo(
    () => (statusFilter === 'all' ? items : items.filter((item) => item.status === statusFilter)),
    [items, statusFilter]
  )

  const editStatusOptions = useMemo(
    () => getEditStatusOptions(editingEvent),
    [editingEvent]
  )

  function refreshList() {
    setRefreshKey((current) => current + 1)
  }

  function updateCreateForm(field, value) {
    setCreateForm((current) => ({
      ...current,
      [field]: value
    }))

    setCreateErrors((current) => {
      if (!current[field] && !(field === 'dataFim' && current.dataRange)) return current
      const nextErrors = { ...current }
      delete nextErrors[field]
      delete nextErrors.dataRange
      return nextErrors
    })
  }

  function updateEditForm(field, value) {
    setEditForm((current) => ({
      ...current,
      [field]: value
    }))

    setEditErrors((current) => {
      if (!current[field]) return current
      const nextErrors = { ...current }
      delete nextErrors[field]
      return nextErrors
    })
  }

  function updateCancelForm(field, value) {
    setCancelForm((current) => ({
      ...current,
      [field]: value
    }))

    setCancelErrors((current) => {
      if (!current[field]) return current
      const nextErrors = { ...current }
      delete nextErrors[field]
      return nextErrors
    })
  }

  function resetCreateForm() {
    setCreateForm(initialCreateForm)
    setCreateErrors({})
    setCreateTab(DEFAULT_EVENT_EDITOR_TAB)
  }

  function resetEditForm() {
    setEditForm(toEditFormState(null))
    setEditErrors({})
    setEditTab(DEFAULT_EVENT_EDITOR_TAB)
  }

  function resetCancelForm() {
    setCancelForm(initialCancelForm)
    setCancelErrors({})
  }

  function openEditModal(event) {
    setEditingEvent(event)
    setEditForm(toEditFormState(event))
    setEditErrors({})
    setEditTab(DEFAULT_EVENT_EDITOR_TAB)
  }

  function openCancelModal(event) {
    setCancelEvent(event)
    resetCancelForm()
  }

  async function handleCreateEvent() {
    const validationErrors = validateEventForm(createForm)
    setCreateErrors(validationErrors)

    if (Object.keys(validationErrors).length) {
      const errorStep = firstStepWithError(validationErrors)
      if (errorStep) setCreateTab(errorStep)
      return
    }

    setCreating(true)

    try {
      const { response, body } = await authorizedJsonFetch('/api/v1/admin/eventos', {
        method: 'POST',
        body: buildCreatePayload(createForm)
      })

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        const nextErrors = {}

        if (Array.isArray(body?.errors)) {
          body.errors.forEach((item) => {
            if (item.field === 'imagemEvento') {
              nextErrors.imagemEvento = item.message
              return
            }

            if (item.field === 'linkEvento') {
              nextErrors.linkEvento = item.message
              return
            }

            if (item.field) {
              nextErrors[item.field] = item.message
            }
          })
        }

        if (Object.keys(nextErrors).length) {
          setCreateErrors((current) => ({ ...current, ...nextErrors }))

          const errorStep = firstStepWithError(nextErrors)
          if (errorStep) setCreateTab(errorStep)
        }

        throw new Error(body?.message || 'Nao foi possivel criar o evento.')
      }

      setShowCreateModal(false)
      resetCreateForm()
      refreshList()
      add({ message: 'Evento criado com sucesso.', type: 'success' })
    } catch (error) {
      add({ message: error.message || 'Erro ao criar evento.', type: 'error' })
    } finally {
      setCreating(false)
    }
  }

  async function handleSaveEdit() {
    if (!editingEvent) return

    const validationErrors = validateEventForm(editForm)
    setEditErrors(validationErrors)

    if (Object.keys(validationErrors).length) {
      const errorStep = firstStepWithError(validationErrors)
      if (errorStep) setEditTab(errorStep)
      add({ message: 'Revise os campos destacados antes de salvar.', type: 'error' })
      return
    }

    setSavingEdit(true)

    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/eventos/${editingEvent.id}`, {
        method: 'PUT',
        body: buildEditPayload(editForm)
      })

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        const nextErrors = {}

        if (Array.isArray(body?.errors)) {
          body.errors.forEach((item) => {
            if (item.field === 'imagemEvento') {
              nextErrors.imagemEvento = item.message
              return
            }

            if (item.field === 'linkEvento') {
              nextErrors.linkEvento = item.message
              return
            }

            if (item.field) {
              nextErrors[item.field] = item.message
            }
          })
        }

        if (Object.keys(nextErrors).length) {
          setEditErrors((current) => ({ ...current, ...nextErrors }))

          const errorStep = firstStepWithError(nextErrors)
          if (errorStep) setEditTab(errorStep)
        }

        throw new Error(body?.message || 'Nao foi possivel atualizar o evento.')
      }

      setEditingEvent(null)
      resetEditForm()
      refreshList()
      add({ message: 'Evento atualizado com sucesso.', type: 'success' })
    } catch (error) {
      add({ message: error.message || 'Erro ao atualizar evento.', type: 'error' })
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleCancelEvent() {
    if (!cancelEvent) return

    const nextErrors = {}

    if (!cancelForm.motivo.trim()) {
      nextErrors.motivo = 'Informe o motivo do cancelamento.'
    }

    if (!cancelForm.confirmarCancelamento) {
      nextErrors.confirmarCancelamento = 'Confirme que voce esta ciente do cancelamento.'
    }

    setCancelErrors(nextErrors)

    if (Object.keys(nextErrors).length) {
      return
    }

    setCancellingEvent(true)

    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/eventos/${cancelEvent.id}/cancelar`, {
        method: 'POST',
        body: {
          motivo: cancelForm.motivo.trim(),
          observacaoInterna: cancelForm.observacaoInterna.trim() || null,
          confirmarCancelamento: true
        }
      })

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        const mappedErrors = {}

        if (Array.isArray(body?.errors)) {
          body.errors.forEach((item) => {
            if (item.field) {
              mappedErrors[item.field] = item.message
            }
          })
        }

        if (Object.keys(mappedErrors).length) {
          setCancelErrors((current) => ({ ...current, ...mappedErrors }))
        }

        throw new Error(body?.message || 'Nao foi possivel cancelar o evento.')
      }

      setCancelEvent(null)
      resetCancelForm()
      refreshList()
      add({ message: 'Evento cancelado com sucesso.', type: 'success' })
    } catch (error) {
      add({ message: error.message || 'Erro ao cancelar evento.', type: 'error' })
    } finally {
      setCancellingEvent(false)
    }
  }

  async function handleDeleteEvent() {
    if (!deleteEvent) return

    if (deleteEvent.status === 'cancelled') {
      setDeleteEvent(null)
      add({ message: CANCELLED_DELETE_BLOCKED_MESSAGE, type: 'info' })
      return
    }

    setDeletingEvent(true)

    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/eventos/${deleteEvent.id}`, {
        method: 'DELETE'
      })

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        throw new Error(body?.message || 'Nao foi possivel excluir o evento.')
      }

      setDeleteEvent(null)
      refreshList()
      add({ message: body?.message || 'Evento removido com sucesso.', type: 'success' })
    } catch (error) {
      add({ message: error.message || 'Erro ao excluir evento.', type: 'error' })
    } finally {
      setDeletingEvent(false)
    }
  }

  async function handleDuplicateEvent() {
    if (!duplicateEvent) return

    setDuplicatingEvent(true)

    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/eventos/${duplicateEvent.id}/duplicar`, {
        method: 'POST'
      })

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        throw new Error(body?.message || 'Nao foi possivel duplicar o evento.')
      }

      setDuplicateEvent(null)
      refreshList()
      add({
        message: body?.message || 'Evento duplicado com Credenciamento e Totem.',
        type: 'success'
      })
    } catch (error) {
      add({ message: error.message || 'Erro ao duplicar evento.', type: 'error' })
    } finally {
      setDuplicatingEvent(false)
    }
  }

  function openPublicPage(event) {
    try {
      const url = buildEventPublicUrl(getEventPublicToken(event))
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (error) {
      add({ message: error.message, type: 'error' })
    }
  }

  async function handleCopyPublicLink() {
    if (!publicEvent) return

    try {
      const url = buildEventPublicUrl(getEventPublicToken(publicEvent))
      await navigator.clipboard.writeText(url)
      add({ message: 'Link público copiado com sucesso.', type: 'success' })
    } catch {
      add({ message: 'Não foi possível copiar o link público.', type: 'error' })
    }
  }

  const cardActions = {
    onEdit: openEditModal,
    onDuplicate: setDuplicateEvent,
    onCancel: openCancelModal,
    onPublic: setPublicEvent,
    onOpenPublic: openPublicPage,
    onDelete: (row) => {
      if (row.status === 'cancelled') {
        add({ message: CANCELLED_DELETE_BLOCKED_MESSAGE, type: 'info' })
        return
      }
      setDeleteEvent(row)
    }
  }

  function openCreateModal() {
    resetCreateForm()
    setShowCreateModal(true)
  }

  const hasFilters = Boolean(search.trim()) || statusFilter !== 'all'

  return (
    <Layout
      title={route.title}
      breadcrumb={route.breadcrumb}
      activeKey={activeKey}
      onNavigate={navigateTo}
      onLogout={onLogout}
    >
      <section className="ev-page">
        <header className="ev-head">
          <div>
            <p className="ev-eyebrow">Eventos</p>
            <h1>Seus eventos</h1>
            <p className="ev-head__sub">Crie, acompanhe e configure cada evento: datas, local, inscrições e página pública.</p>
          </div>
          <div className="ev-head__actions">
            <button type="button" className="ev-btn ev-btn--ghost" onClick={() => navigateTo('/credenciamento')}>
              <EvIcon name="spark" />Página de inscrição
            </button>
            <button type="button" className="ev-btn ev-btn--primary" onClick={openCreateModal}>
              <EvIcon name="plus" />Novo evento
            </button>
          </div>
        </header>

        <div className="ev-toolbar">
          <div className="ev-filters" role="tablist" aria-label="Filtrar por status">
            {STATUS_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                role="tab"
                aria-selected={statusFilter === filter.value}
                className={`ev-filter ${statusFilter === filter.value ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(filter.value)}
              >
                {filter.value !== 'all' ? <i className={`ev-dot ev-dot--${STATUS_META[filter.value].tone}`} /> : null}
                {filter.label}
                <span>{statusCounts[filter.value] || 0}</span>
              </button>
            ))}
          </div>

          <div className="ev-toolbar__right">
            <label className="ev-search">
              <EvIcon name="search" />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Buscar evento"
                aria-label="Buscar evento"
              />
            </label>
            <label className="ev-sort">
              <span className="sr-only">Ordenar</span>
              <select
                value={`${orderBy}:${order}`}
                onChange={(event) => {
                  const [nextOrderBy, nextOrder] = event.target.value.split(':')
                  setOrderBy(nextOrderBy)
                  setOrder(nextOrder)
                }}
              >
                {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <div className="ev-view" role="group" aria-label="Modo de exibição">
              <button type="button" className={view === 'grid' ? 'is-active' : ''} onClick={() => changeView('grid')} aria-label="Cartões" title="Cartões"><EvIcon name="grid" /></button>
              <button type="button" className={view === 'list' ? 'is-active' : ''} onClick={() => changeView('list')} aria-label="Lista" title="Lista"><EvIcon name="list" /></button>
            </div>
          </div>
        </div>

        {loading && !items.length ? (
          <EventsSkeleton />
        ) : loadError ? (
          <div className="ev-empty">
            <span className="ev-empty__icon"><EvIcon name="ban" /></span>
            <h2>Não foi possível carregar os eventos</h2>
            <p>{loadError}</p>
            <button type="button" className="ev-btn ev-btn--ghost" onClick={refreshList}>Tentar novamente</button>
          </div>
        ) : visibleItems.length ? (
          view === 'grid' ? (
            <div className={`ev-grid ${loading ? 'is-loading' : ''}`}>
              {visibleItems.map((item) => <EventCard key={item.id} event={item} {...cardActions} />)}
              {statusFilter === 'all' && !search.trim() ? (
                <button type="button" className="ev-card ev-card--new" onClick={openCreateModal}>
                  <span className="ev-card--new__icon"><EvIcon name="plus" /></span>
                  <strong>Criar novo evento</strong>
                  <span>Comece pelos dados principais. O resto pode ser ajustado depois.</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className={`ev-list ${loading ? 'is-loading' : ''}`}>
              {visibleItems.map((item) => <EventRow key={item.id} event={item} {...cardActions} />)}
            </div>
          )
        ) : hasFilters ? (
          <div className="ev-empty">
            <span className="ev-empty__icon"><EvIcon name="search" /></span>
            <h2>Nenhum evento encontrado</h2>
            <p>Tente outra busca ou mostre todos os status.</p>
            <button type="button" className="ev-btn ev-btn--ghost" onClick={() => { setSearchInput(''); setSearch(''); setStatusFilter('all') }}>Limpar filtros</button>
          </div>
        ) : (
          <div className="ev-empty">
            <span className="ev-empty__icon"><EvIcon name="calendar" /></span>
            <h2>Crie seu primeiro evento</h2>
            <p>Com o evento criado você monta a página de inscrição, o Totem e acompanha os check-ins.</p>
            <button type="button" className="ev-btn ev-btn--primary" onClick={openCreateModal}><EvIcon name="plus" />Novo evento</button>
          </div>
        )}

        {meta && meta.total > items.length ? (
          <p className="ev-footnote">Mostrando os {items.length} primeiros de {meta.total} eventos. Use a busca para encontrar os demais.</p>
        ) : null}
      </section>

      <Modal
        open={showCreateModal}
        onClose={() => {
          if (creating) return
          setShowCreateModal(false)
          resetCreateForm()
        }}
        closeOnOverlayClick={false}
        closeOnEscape={false}
        title="Novo evento"
        description="Preencha o essencial agora. Você pode ajustar tudo depois."
        className="ev-modal"
        bodyClassName="ev-modal__body"
      >
        <EventEditor
          mode="create"
          activeTab={createTab}
          onTabChange={setCreateTab}
          form={createForm}
          errors={createErrors}
          statusOptions={CREATE_STATUS_OPTIONS}
          onChange={updateCreateForm}
          submitLabel={creating ? 'Criando...' : 'Criar evento'}
          submitDisabled={creating}
          onCancel={() => {
            setShowCreateModal(false)
            resetCreateForm()
          }}
          onSubmit={handleCreateEvent}
        />
      </Modal>

      <Modal
        open={Boolean(editingEvent)}
        onClose={() => {
          if (savingEdit) return
          setEditingEvent(null)
          resetEditForm()
        }}
        closeOnOverlayClick={false}
        closeOnEscape={false}
        title={editingEvent?.name ? `Configurar: ${editingEvent.name}` : 'Configurar evento'}
        description="Atualize os dados, a agenda, o local e as regras de inscrição."
        className="ev-modal"
        bodyClassName="ev-modal__body"
      >
        {editingEvent ? (
          <EventEditor
            mode="edit"
            activeTab={editTab}
            onTabChange={setEditTab}
            form={editForm}
            errors={editErrors}
            statusOptions={editStatusOptions}
            onChange={updateEditForm}
            submitLabel={savingEdit ? 'Salvando...' : 'Salvar alterações'}
            submitDisabled={savingEdit}
            onCancel={() => {
              setEditingEvent(null)
              resetEditForm()
            }}
            onSubmit={handleSaveEdit}
          />
        ) : null}
      </Modal>

      <Modal
        open={Boolean(cancelEvent)}
        onClose={() => {
          if (cancellingEvent) return
          setCancelEvent(null)
          resetCancelForm()
        }}
        title="Cancelar evento"
        description="O evento para de aceitar inscrições e fica no histórico com o motivo informado."
      >
        {cancelEvent ? (
          <div className="ev-dialog">
            <div className="ev-dialog__target ev-dialog__target--warning">
              <EvIcon name="ban" />
              <div><strong>{cancelEvent.name}</strong><span>{STATUS_META[cancelEvent.status]?.label || ''}</span></div>
            </div>
            <Textarea
              label="Motivo do cancelamento"
              value={cancelForm.motivo}
              onChange={(event) => updateCancelForm('motivo', event.target.value)}
              placeholder="Explique por que este evento está sendo cancelado"
              rows={3}
              error={cancelErrors.motivo}
            />
            <Textarea
              label="Observação interna (opcional)"
              value={cancelForm.observacaoInterna}
              onChange={(event) => updateCancelForm('observacaoInterna', event.target.value)}
              placeholder="Só aparece aqui no painel"
              rows={2}
            />
            <label className="ev-check">
              <input
                type="checkbox"
                checked={cancelForm.confirmarCancelamento}
                onChange={(event) => updateCancelForm('confirmarCancelamento', event.target.checked)}
              />
              <span>Estou ciente de que este evento será marcado como cancelado.</span>
            </label>
            {cancelErrors.confirmarCancelamento ? <span className="ds-error">{cancelErrors.confirmarCancelamento}</span> : null}
            <div className="ev-dialog__actions">
              <Button variant="secondary" onClick={() => { setCancelEvent(null); resetCancelForm() }} disabled={cancellingEvent}>Voltar</Button>
              <Button variant="danger" onClick={handleCancelEvent} disabled={cancellingEvent}>
                {cancellingEvent ? 'Cancelando...' : 'Cancelar evento'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(duplicateEvent)}
        onClose={() => {
          if (duplicatingEvent) return
          setDuplicateEvent(null)
        }}
        title="Duplicar evento"
        description="A cópia nasce como rascunho, pronta para você ajustar nome e datas."
      >
        {duplicateEvent ? (
          <div className="ev-dialog">
            <div className="ev-dialog__target">
              <EvIcon name="copy" />
              <div><strong>{duplicateEvent.name}</strong><span>Será copiado com página de inscrição, formulário, Totem e etiqueta.</span></div>
            </div>
            <p className="ev-dialog__note">Inscritos, check-ins, importações e demais dados da operação não são copiados.</p>
            <div className="ev-dialog__actions">
              <Button variant="secondary" onClick={() => setDuplicateEvent(null)} disabled={duplicatingEvent}>Cancelar</Button>
              <Button onClick={handleDuplicateEvent} disabled={duplicatingEvent}>
                {duplicatingEvent ? 'Duplicando...' : 'Duplicar evento'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteEvent)}
        onClose={() => {
          if (deletingEvent) return
          setDeleteEvent(null)
        }}
        title="Excluir evento"
        description="Esta ação não pode ser desfeita. Se houver inscrições, o sistema preserva o histórico."
      >
        {deleteEvent ? (
          <div className="ev-dialog">
            <div className="ev-dialog__target ev-dialog__target--danger">
              <EvIcon name="trash" />
              <div><strong>{deleteEvent.name}</strong><span>{deleteEvent.stats?.registrations ? `${deleteEvent.stats.registrations} inscritos vinculados` : 'Sem inscritos'}</span></div>
            </div>
            <div className="ev-dialog__actions">
              <Button variant="secondary" onClick={() => setDeleteEvent(null)} disabled={deletingEvent}>Cancelar</Button>
              <Button variant="danger" onClick={handleDeleteEvent} disabled={deletingEvent}>
                {deletingEvent ? 'Excluindo...' : 'Excluir evento'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(publicEvent)}
        onClose={() => setPublicEvent(null)}
        title="Link público do evento"
        description="Compartilhe este endereço para as pessoas se inscreverem."
      >
        {publicEvent ? (
          <div className="ev-dialog">
            <div className="ev-link-box">
              <EvIcon name="link" />
              <input value={buildEventPublicUrl(getEventPublicToken(publicEvent))} readOnly onFocus={(event) => event.target.select()} aria-label="Link público" />
            </div>
            <div className="ev-dialog__actions">
              <Button variant="secondary" onClick={handleCopyPublicLink}>Copiar link</Button>
              <Button onClick={() => openPublicPage(publicEvent)}>Abrir página</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </Layout>
  )
}
