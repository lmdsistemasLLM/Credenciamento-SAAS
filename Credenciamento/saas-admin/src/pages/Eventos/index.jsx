import React, { useEffect, useMemo, useState } from 'react'
import Layout from '../../components/Layout'
import { Button, Card, EmptyState, Input, Modal, Select, Skeleton, Table, Tabs, Textarea, Upload, useToast } from '../../components/ui'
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

function EventStatusBadge({ event }) {
  const label = STATUS_LABELS[event?.status] || 'Rascunho'
  const tone = STATUS_TONES[event?.status] || 'amber'

  return <span className={`events-badge events-badge--${tone}`}>{label}</span>
}

function EventsSkeleton() {
  return (
    <div className="events-skeleton">
      <Card className="events-card"><Skeleton height={52} /></Card>
      <Card className="events-card"><Skeleton height={360} /></Card>
    </div>
  )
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

function EventEditorForm({
  activeTab,
  onTabChange,
  form,
  errors,
  statusOptions,
  onChange,
  submitLabel,
  submitDisabled,
  onCancel,
  onSubmit
}) {
  const isOnline = form.tipoEvento === 'online'

  return (
    <div className="events-editor-modal">
      <div className="events-editor-modal__tabs">
        <Tabs
          items={EVENT_EDITOR_TABS}
          value={activeTab}
          onChange={onTabChange}
        />
      </div>

      <div className="events-editor-modal__content">
        {activeTab === 'dados' ? (
          <section className="events-editor-panel">
            <div className="events-editor-panel__head">
              <strong>Dados principais</strong>
              <p>Centralize as informações operacionais, a imagem de apresentação e o status deste evento.</p>
            </div>

            <div className="events-modal-section">
              <Input
                label="Nome do evento"
                value={form.nome}
                onChange={(event) => onChange('nome', event.target.value)}
                placeholder="Ex.: Summit de Credenciamento 2026"
                error={errors.nome}
              />

              <Upload
                label="Imagem do evento"
                description="Use um banner, logo ou imagem de apresentação para enriquecer a página pública."
                value={form.imagemEvento}
                onChange={(nextValue) => onChange('imagemEvento', nextValue)}
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                helperText="Formatos: PNG, JPG, WEBP ou SVG. Um banner horizontal costuma funcionar melhor."
                buttonText="Selecionar imagem"
                emptyTitle="Arraste a imagem do evento aqui"
                emptyDescription="Ou clique para escolher um arquivo do computador."
                urlLabel="URL da imagem"
                className="events-upload-field"
              />
              {errors.imagemEvento ? <span className="events-form-error">{errors.imagemEvento}</span> : null}

              <Textarea
                label="Descrição"
                value={form.descricao}
                onChange={(event) => onChange('descricao', event.target.value)}
                placeholder="Resumo operacional do evento"
                rows={3}
              />
            </div>

            <div className="events-modal-grid events-modal-grid--compact">
              <label className="events-select-field events-select-field--compact">
                <span>Status</span>
                <Select
                  value={form.status}
                  onChange={(value) => onChange('status', value)}
                  options={statusOptions}
                  placeholder=""
                />
              </label>

              <Input
                label="Limite de participantes"
                type="number"
                min="1"
                value={form.limiteParticipantes}
                onChange={(event) => onChange('limiteParticipantes', event.target.value)}
                placeholder="500"
                error={errors.limiteParticipantes}
              />
            </div>
          </section>
        ) : null}

        {activeTab === 'agenda' ? (
          <section className="events-editor-panel">
            <div className="events-editor-panel__head">
              <strong>Agenda</strong>
              <p>Defina as datas e horarios que organizam o ciclo do evento.</p>
            </div>

            <div className="events-modal-grid events-modal-grid--compact">
              <Input
                label="Data inicial"
                type="date"
                value={form.dataInicio}
                onChange={(event) => onChange('dataInicio', event.target.value)}
              />
              <Input
                label="Hora inicial"
                type="time"
                value={form.horaInicio}
                onChange={(event) => onChange('horaInicio', event.target.value)}
              />
              <Input
                label="Data final"
                type="date"
                value={form.dataFim}
                onChange={(event) => onChange('dataFim', event.target.value)}
                error={errors.dataFim}
              />
              <Input
                label="Hora final"
                type="time"
                value={form.horaFim}
                onChange={(event) => onChange('horaFim', event.target.value)}
              />
            </div>
          </section>
        ) : null}

        {activeTab === 'local' ? (
          <section className="events-editor-panel">
            <div className="events-editor-panel__head">
              <strong>Local e suporte</strong>
              <p>Defina o endereco do evento e o contato operacional que aparecera para os participantes quando necessario.</p>
            </div>

            <div className="events-modal-grid events-modal-grid--compact">
              <label className="events-select-field events-select-field--compact">
                <span>Tipo do evento</span>
                <Select
                  value={form.tipoEvento}
                  onChange={(value) => onChange('tipoEvento', value)}
                  options={EVENT_TYPE_OPTIONS}
                  placeholder=""
                />
              </label>
            </div>

            {isOnline ? (
              <Input
                label="Link da sala"
                value={form.linkEvento}
                onChange={(event) => onChange('linkEvento', event.target.value)}
                placeholder="https://meet.exemplo.com/sala-principal"
                error={errors.linkEvento}
              />
            ) : (
              <div className="events-editor-panel events-editor-panel--nested">
                <div className="events-editor-panel__head">
                  <strong>Endereco do evento</strong>
                  <p>Separe o local presencial em campos operacionais para facilitar comunicacao, suporte e futuras integracoes.</p>
                </div>

                <div className="events-modal-grid events-modal-grid--compact">
                  <Input
                    label="CEP"
                    value={form.cep}
                    onChange={(event) => onChange('cep', event.target.value)}
                    placeholder="36880-000"
                    error={errors.cep}
                  />
                  <Input
                    label="Rua"
                    value={form.rua}
                    onChange={(event) => onChange('rua', event.target.value)}
                    placeholder="Avenida Brasil"
                    error={errors.rua}
                  />
                  <Input
                    label="Numero"
                    value={form.numero}
                    onChange={(event) => onChange('numero', event.target.value)}
                    placeholder="100"
                    error={errors.numero}
                  />
                  <Input
                    label="Bairro"
                    value={form.bairro}
                    onChange={(event) => onChange('bairro', event.target.value)}
                    placeholder="Centro"
                    error={errors.bairro}
                  />
                  <Input
                    label="Cidade"
                    value={form.cidade}
                    onChange={(event) => onChange('cidade', event.target.value)}
                    placeholder="Muriae"
                    error={errors.cidade}
                  />
                  <Input
                    label="Estado"
                    value={form.estado}
                    onChange={(event) => onChange('estado', event.target.value)}
                    placeholder="MG"
                    error={errors.estado}
                  />
                  <Input
                    label="Complemento"
                    value={form.complemento}
                    onChange={(event) => onChange('complemento', event.target.value)}
                    placeholder="Sala 2"
                    error={errors.complemento}
                  />
                  <Input
                    label="Referencia"
                    value={form.referencia}
                    onChange={(event) => onChange('referencia', event.target.value)}
                    placeholder="Proximo ao shopping"
                    error={errors.referencia}
                  />
                </div>
              </div>
            )}

            <div className="events-editor-panel events-editor-panel--nested">
              <div className="events-editor-panel__head">
                <strong>Contato do evento</strong>
                <p>Esses dados apoiam a pagina publica, avisos operacionais e o atendimento em caso de cancelamento.</p>
              </div>

              <div className="events-modal-grid events-modal-grid--compact">
                <Input
                  label="Nome responsavel"
                  value={form.responsavelEvento}
                  onChange={(event) => onChange('responsavelEvento', event.target.value)}
                  placeholder="Organizacao do evento"
                  error={errors.responsavelEvento}
                />
                <Input
                  label="Telefone / WhatsApp"
                  value={form.telefoneEvento}
                  onChange={(event) => onChange('telefoneEvento', event.target.value)}
                  placeholder="(32) 99999-9999"
                  error={errors.telefoneEvento}
                />
                <Input
                  label="Email"
                  value={form.emailEvento}
                  onChange={(event) => onChange('emailEvento', event.target.value)}
                  placeholder="evento@empresa.com.br"
                  error={errors.emailEvento}
                  className="events-modal-grid__full"
                />
              </div>
            </div>
          </section>
        ) : null}

        {activeTab === 'inscricoes' ? (
          <section className="events-editor-panel">
            <div className="events-editor-panel__head">
              <strong>Inscricoes</strong>
              <p>Controle a abertura do formulario, periodo de inscricao e aprovacao dos participantes.</p>
            </div>

            <div className="events-modal-grid events-modal-grid--compact">
              <label className="events-select-field events-select-field--compact">
                <span>Permitir inscricoes</span>
                <Select
                  value={String(form.permitirInscricoes)}
                  onChange={(value) => onChange('permitirInscricoes', value === 'true')}
                  options={BOOLEAN_SELECT_OPTIONS.registrations}
                  placeholder=""
                />
              </label>

              <label className="events-select-field events-select-field--compact">
                <span>Aprovacao automatica</span>
                <Select
                  value={String(form.aprovacaoAutomatica)}
                  onChange={(value) => onChange('aprovacaoAutomatica', value === 'true')}
                  options={BOOLEAN_SELECT_OPTIONS.approval}
                  placeholder=""
                />
              </label>

              <Input
                label="Data inicial das inscricoes"
                type="date"
                value={form.dataInicioInscricoes}
                onChange={(event) => onChange('dataInicioInscricoes', event.target.value)}
              />

              <Input
                label="Data final das inscricoes"
                type="date"
                value={form.dataFimInscricoes}
                onChange={(event) => onChange('dataFimInscricoes', event.target.value)}
                error={errors.dataFimInscricoes}
              />
            </div>
          </section>
        ) : null}
      </div>

      <div className="events-editor-modal__footer">
        <Button variant="secondary" onClick={onCancel} disabled={submitDisabled}>
          Cancelar
        </Button>
        <Button onClick={onSubmit} disabled={submitDisabled}>
          {submitLabel}
        </Button>
      </div>
    </div>
  )
}

export default function EventsPage({ route, activeKey, navigateTo, onLogout }) {
  const { add } = useToast()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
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
          limit: '20',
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
      if (validationErrors.dataFim) setCreateTab('agenda')
      if (hasLocalTabError(validationErrors)) setCreateTab('local')
      if (validationErrors.dataFimInscricoes) setCreateTab('inscricoes')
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

          if (nextErrors.dataFim) setCreateTab('agenda')
          if (hasLocalTabError(nextErrors)) setCreateTab('local')
          if (nextErrors.dataFimInscricoes) setCreateTab('inscricoes')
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
      if (validationErrors.dataFim) setEditTab('agenda')
      if (hasLocalTabError(validationErrors)) setEditTab('local')
      if (validationErrors.dataFimInscricoes) setEditTab('inscricoes')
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

          if (nextErrors.dataFim) setEditTab('agenda')
          if (hasLocalTabError(nextErrors)) setEditTab('local')
          if (nextErrors.dataFimInscricoes) setEditTab('inscricoes')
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

  const columns = [
    {
      key: 'name',
      title: 'Evento',
      render: (row) => (
        <div className="events-table-title">
          <strong>{row.name || 'Evento sem nome'}</strong>
          <span>{row.description || 'Sem descrição operacional cadastrada.'}</span>
        </div>
      )
    },
    {
      key: 'startsAt',
      title: 'Início',
      render: (row) => formatDate(row.startsAt)
    },
    {
      key: 'endsAt',
      title: 'Fim',
      render: (row) => formatDate(row.endsAt)
    },
    {
      key: 'status',
      title: 'Status',
      render: (row) => <EventStatusBadge event={row} />
    },
    {
      key: 'actions',
      title: 'Ações',
      render: (row) => (
        <div className="events-row-actions">
          <button
            type="button"
            className="events-row-actions__button"
            onClick={() => openEditModal(row)}
          >
            Configurar
          </button>
          <button
            type="button"
            className="events-row-actions__button"
            onClick={() => setDuplicateEvent(row)}
          >
            Duplicar
          </button>
          {row.status !== 'cancelled' ? (
            <button
              type="button"
              className="events-row-actions__button events-row-actions__button--warning"
              onClick={() => openCancelModal(row)}
            >
              Cancelar
            </button>
          ) : null}
          <button
            type="button"
            className="events-row-actions__button events-row-actions__button--danger"
            onClick={() => {
              if (row.status === 'cancelled') {
                add({ message: CANCELLED_DELETE_BLOCKED_MESSAGE, type: 'info' })
                return
              }

              setDeleteEvent(row)
            }}
          >
            Excluir
          </button>
          <button
            type="button"
            className="events-row-actions__button"
            onClick={() => setPublicEvent(row)}
          >
            Público
          </button>
        </div>
      )
    }
  ]

  return (
    <Layout
      title={route.title}
      breadcrumb={route.breadcrumb}
      activeKey={activeKey}
      onNavigate={navigateTo}
      onLogout={onLogout}
    >
      <section className="events-page">
        <div className="events-header">
          <div>
            <span className="events-header__kicker">Operação de eventos</span>
            <h1>Eventos cadastrados</h1>
            <p>Controle a criação, edição, cancelamento, exclusão e acesso público de cada evento sem misturar a configuração visual do credenciamento.</p>
          </div>

          <div className="events-header__actions">
            <Button variant="secondary" onClick={() => navigateTo('/credenciamento')}>Ajustar página pública</Button>
            <Button
              onClick={() => {
                resetCreateForm()
                setShowCreateModal(true)
              }}
            >
              + Novo Evento
            </Button>
          </div>
        </div>

        {loading ? (
          <EventsSkeleton />
        ) : (
          <>
            <Card className="events-card">
              <div className="events-toolbar">
                <Input
                  label="Buscar"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Nome ou descrição do evento"
                />
                <div className="events-toolbar__filters">
                  <label className="events-select-field">
                    <span>Ordenar por</span>
                    <Select
                      value={orderBy}
                      onChange={setOrderBy}
                      options={[
                        { value: 'createdAt', label: 'Criação' },
                        { value: 'name', label: 'Nome' },
                        { value: 'startsAt', label: 'Início' }
                      ]}
                      placeholder=""
                    />
                  </label>
                  <label className="events-select-field">
                    <span>Ordem</span>
                    <Select
                      value={order}
                      onChange={setOrder}
                      options={[
                        { value: 'desc', label: 'Descendente' },
                        { value: 'asc', label: 'Ascendente' }
                      ]}
                      placeholder=""
                    />
                  </label>
                </div>
              </div>
            </Card>

            <Card className="events-card">
              {loadError ? (
                <EmptyState
                  title="Não foi possível carregar os eventos"
                  description={loadError}
                  action={<Button variant="secondary" onClick={refreshList}>Tentar novamente</Button>}
                />
              ) : items.length ? (
                <Table columns={columns} data={items} />
              ) : (
                <EmptyState
                  title="Nenhum evento encontrado"
                  description="Ajuste a busca ou a ordenação para continuar."
                  action={<Button variant="secondary" onClick={() => setSearch('')}>Limpar busca</Button>}
                />
              )}

              {meta ? (
                <div className="events-meta">
                  <span>Total: {meta.total}</span>
                  <span>Página: {meta.page}</span>
                  <span>Limite: {meta.limit}</span>
                </div>
              ) : null}
            </Card>
          </>
        )}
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
        description="Defina os dados principais, agenda, local e inscrições deste evento."
        className="events-modal--editor"
        bodyClassName="events-modal-body--editor"
      >
        <EventEditorForm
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
        title="Editar evento"
        description="Atualize os dados principais e as regras operacionais deste evento."
        className="events-modal--editor"
        bodyClassName="events-modal-body--editor"
      >
        {editingEvent ? (
          <EventEditorForm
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
        description="Informe o motivo do cancelamento para bloquear novas inscrições e registrar a auditoria."
      >
        {cancelEvent ? (
          <div className="events-modal-form">
            <Textarea
              label="Motivo do cancelamento"
              value={cancelForm.motivo}
              onChange={(event) => updateCancelForm('motivo', event.target.value)}
              placeholder="Explique por que este evento está sendo cancelado"
              rows={4}
            />
            {cancelErrors.motivo ? <span className="events-form-error">{cancelErrors.motivo}</span> : null}

            <Textarea
              label="Observacao interna"
              value={cancelForm.observacaoInterna}
              onChange={(event) => updateCancelForm('observacaoInterna', event.target.value)}
              placeholder="Informação opcional somente para o painel administrativo"
              rows={3}
            />

            <label className="events-check-field">
              <input
                type="checkbox"
                checked={cancelForm.confirmarCancelamento}
                onChange={(event) => updateCancelForm('confirmarCancelamento', event.target.checked)}
              />
              <span>Estou ciente de que este evento será marcado como cancelado.</span>
            </label>
            {cancelErrors.confirmarCancelamento ? <span className="events-form-error">{cancelErrors.confirmarCancelamento}</span> : null}

            <div className="events-modal-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  setCancelEvent(null)
                  resetCancelForm()
                }}
                disabled={cancellingEvent}
              >
                Voltar
              </Button>
              <Button onClick={handleCancelEvent} disabled={cancellingEvent}>
                {cancellingEvent ? 'Cancelando...' : 'Confirmar cancelamento'}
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
        description="Cria um novo evento em Rascunho, pronto para você ajustar nome, datas e publicar quando desejar."
      >
        {duplicateEvent ? (
          <div className="events-delete-modal">
            <p>
              Será criada uma cópia de <strong>{duplicateEvent.name}</strong> com as configurações do Credenciamento,
              formulário, Totem e etiqueta.
            </p>
            <p>
              Inscritos, check-ins, leituras, importações e demais dados operacionais não serão copiados.
            </p>

            <div className="events-modal-actions">
              <Button
                variant="secondary"
                onClick={() => setDuplicateEvent(null)}
                disabled={duplicatingEvent}
              >
                Cancelar
              </Button>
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
        description="Esta ação não poderá ser desfeita. Se houver inscrições vinculadas, o sistema aplicará regras de proteção para preservar o histórico."
      >
        {deleteEvent ? (
          <div className="events-delete-modal">
            <p>Deseja realmente excluir este evento?</p>
            <strong>{deleteEvent.name}</strong>

            <div className="events-modal-actions">
              <Button
                variant="secondary"
                onClick={() => setDeleteEvent(null)}
                disabled={deletingEvent}
              >
                Cancelar
              </Button>
              <Button onClick={handleDeleteEvent} disabled={deletingEvent}>
                {deletingEvent ? 'Excluindo...' : 'Excluir evento'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(publicEvent)}
        onClose={() => setPublicEvent(null)}
        title="Pagina publica do evento"
        description="Abra, copie e visualize o link público do evento sem alterar a configuração visual."
      >
        {publicEvent ? (
          <div className="events-public-modal">
            <Input
              label="Link público"
              value={buildEventPublicUrl(getEventPublicToken(publicEvent))}
              readOnly
            />

            <div className="events-public-modal__actions">
              <Button variant="secondary" onClick={handleCopyPublicLink}>
                Copiar link
              </Button>
              <Button onClick={() => openPublicPage(publicEvent)}>
                Abrir página
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </Layout>
  )
}
