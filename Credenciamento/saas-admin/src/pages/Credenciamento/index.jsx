import React, { useDeferredValue, useEffect, useRef, useState } from 'react'
import Layout from '../../components/Layout'
import { Badge, Button, EmptyState, Modal, Select, Skeleton, useToast } from '../../components/ui'
import { useTheme } from '../../design/ThemeProvider'
import { useEventContext } from '../../context/EventContext'
import { authorizedJsonFetch, isSessionExpiredResponse } from '../../services/adminSession'
import BrandingCard from '../../components/Credenciamento/BrandingCard'
import GeneralSettings from '../../components/Credenciamento/GeneralSettings'
import PromotionalSettingsCard from '../../components/Credenciamento/PromotionalSettingsCard'
import AdvancedSettingsCard from '../../components/Credenciamento/AdvancedSettingsCard'
import FormBuilder from '../../components/Credenciamento/FormBuilder/FormBuilder'
import PreviewCard from '../../components/Credenciamento/PreviewCard'
import { normalizeFormItems } from '../../components/Credenciamento/FormBuilder/formLibrary'
import './credenciamento-page.css'

const DEFAULT_PRIMARY = '#1e6fff'
const DEFAULT_SECONDARY = '#f59e0b'
const DEFAULT_ACCENT = '#0ea5e9'
const DEFAULT_MENU = '#0f172a'
const DEFAULT_PROMOTIONAL_WIDTH = 260
const DEFAULT_PROMOTIONAL_HEIGHT = 450
const ALLOWED_PROMOTIONAL_WIDTHS = [180, 220, 260, 300, 340, 380]
const ALLOWED_PROMOTIONAL_HEIGHTS = [250, 350, 450, 550, 650, 800]

const CREDENTIALING_SECTIONS = [
  { id: 'page', label: 'Página pública', shortLabel: 'Página' },
  { id: 'promotional', label: 'Publicidade', shortLabel: 'Promoção' },
  { id: 'branding', label: 'Identidade visual', shortLabel: 'Identidade' },
  { id: 'form', label: 'Formulário', shortLabel: 'Formulário' },
  { id: 'advanced', label: 'Avançado', shortLabel: 'Avançado' },
  { id: 'preview', label: 'Preview', shortLabel: 'Preview' }
]

function createPromotionalItemId(prefix = 'promo') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function createDefaultPromotionalSettings() {
  return {
    displayType: 'none',
    adLayout: 'sidebar_single',
    sidebarWidth: DEFAULT_PROMOTIONAL_WIDTH,
    sidebarHeight: DEFAULT_PROMOTIONAL_HEIGHT,
    sidebarPosition: 'right',
    sponsorPosition: 'left',
    ads: [],
    sponsors: []
  }
}

function normalizePromotionalDimension(value, allowedValues, fallbackValue) {
  const numericValue = Number(value)
  return Number.isFinite(numericValue) && allowedValues.includes(numericValue)
    ? numericValue
    : fallbackValue
}

function normalizePromotionalPosition(value) {
  return value === 'left' ? 'left' : 'right'
}

function normalizePromotionalItems(items = [], type = 'ad') {
  if (!Array.isArray(items)) {
    return []
  }

  return items
    .filter(Boolean)
    .map((item, index) => ({
      ...item,
      id: item?.id || createPromotionalItemId(type),
      active: item?.active !== false,
      sortOrder: Number.isFinite(Number(item?.sortOrder)) ? Number(item.sortOrder) : index
    }))
    .sort((left, right) => left.sortOrder - right.sortOrder)
}

function normalizePromotionalSettings(promotional) {
  const defaults = createDefaultPromotionalSettings()
  const nextPromotional = {
    ...defaults,
    ...(promotional || {})
  }

  delete nextPromotional.position

  return {
    ...nextPromotional,
    sidebarWidth: normalizePromotionalDimension(
      promotional?.sidebarWidth,
      ALLOWED_PROMOTIONAL_WIDTHS,
      defaults.sidebarWidth
    ),
    sidebarHeight: normalizePromotionalDimension(
      promotional?.sidebarHeight,
      ALLOWED_PROMOTIONAL_HEIGHTS,
      defaults.sidebarHeight
    ),
    sidebarPosition: normalizePromotionalPosition(
      promotional?.sidebarPosition || promotional?.position
    ),
    ads: normalizePromotionalItems(promotional?.ads, 'ad'),
    sponsors: normalizePromotionalItems(promotional?.sponsors, 'sponsor')
  }
}

function createDefaultSettings(companyName = 'Empresa Teste', primarySeed = DEFAULT_PRIMARY) {
  return {
    brandingSettings: {
      companyName,
      tagline: '',
      primaryColor: primarySeed,
      secondaryColor: DEFAULT_SECONDARY,
      accentColor: DEFAULT_ACCENT,
      menuColor: DEFAULT_MENU,
      buttonColor: primarySeed
    },
    logoUrl: '',
    faviconUrl: '',
    footerText: '',
    timezone: 'America/Araguaina',
    locale: 'pt-BR',
    currency: 'BRL',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '24h',
    nameFormat: 'first_last',
    theme: 'light',
    customSettings: {
      publicPage: {
        publicPageLayout: 'classic',
        bannerUrl: '',
        bannerPositionX: 'center',
        bannerPositionY: 'center',
        bannerImageFit: 'cover',
        bannerBackgroundColor: '#071d4d',
        backgroundType: 'gradient',
        backgroundColor: '#edf3ff',
        backgroundImageUrl: '',
        backgroundGradientFrom: '#edf3ff',
        backgroundGradientTo: '#e5edf9',
        eventTitle: 'Nome do evento',
        eventDescription: 'Descreva aqui a experiencia de inscricao, a proposta do evento e os beneficios para o participante.',
        ctaLabel: 'Quero me inscrever',
        formTitle: 'Complete seus dados',
        formDescription: 'Use o formulario para registrar o participante com o nivel de detalhamento desejado.',
        sponsors: {
          enabled: false,
          position: 'footer',
          imageUrl: '',
          linkUrl: '',
          altText: ''
        }
      },
      promotional: createDefaultPromotionalSettings(),
      registrationForm: {
        items: normalizeFormItems()
      },
      colors: {
        primary: primarySeed,
        secondary: DEFAULT_SECONDARY,
        accent: DEFAULT_ACCENT,
        menu: DEFAULT_MENU,
        button: primarySeed
      }
    }
  }
}

function isUrlLike(value) {
  if (!value) return true
  try {
    new URL(value)
    return true
  } catch {
    return false
  }
}

function isAssetLike(value) {
  if (!value) return true
  if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(String(value).trim())) return true
  return isUrlLike(value)
}

function sanitizeObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined

  const nextObject = Object.entries(value).reduce((accumulator, [key, entryValue]) => {
    if (entryValue === null || entryValue === undefined) return accumulator

    if (typeof entryValue === 'string') {
      const trimmed = entryValue.trim()
      if (!trimmed) return accumulator
      accumulator[key] = trimmed
      return accumulator
    }

    if (Array.isArray(entryValue)) {
      const cleanedArray = entryValue.filter(Boolean)
      if (cleanedArray.length) accumulator[key] = cleanedArray
      return accumulator
    }

    if (typeof entryValue === 'object') {
      const nestedValue = sanitizeObject(entryValue)
      if (nestedValue && Object.keys(nestedValue).length) accumulator[key] = nestedValue
      return accumulator
    }

    accumulator[key] = entryValue
    return accumulator
  }, {})

  return Object.keys(nextObject).length ? nextObject : undefined
}

function normalizeSettings(rawSettings, tenant, primarySeed = DEFAULT_PRIMARY) {
  const defaults = createDefaultSettings(
    rawSettings?.brandingSettings?.companyName || tenant?.name || 'Empresa Teste',
    primarySeed
  )
  const customSettings = rawSettings?.customSettings || {}
  const registrationForm = customSettings.registrationForm || {}

  return {
    ...defaults,
    ...(rawSettings || {}),
    brandingSettings: {
      ...defaults.brandingSettings,
      ...(rawSettings?.brandingSettings || {})
    },
    customSettings: {
      ...defaults.customSettings,
      ...customSettings,
      publicPage: {
        ...defaults.customSettings.publicPage,
        ...(customSettings.publicPage || {}),
        publicPageLayout: customSettings.publicPage?.publicPageLayout || customSettings.publicPage?.heroLayout || 'classic',
        sponsors: {
          ...defaults.customSettings.publicPage.sponsors,
          ...(customSettings.publicPage?.sponsors || {})
        }
      },
      promotional: normalizePromotionalSettings(customSettings.promotional),
      registrationForm: {
        ...defaults.customSettings.registrationForm,
        ...registrationForm,
        items: normalizeFormItems(registrationForm.items)
      },
      colors: {
        ...defaults.customSettings.colors,
        ...(customSettings.colors || {})
      }
    }
  }
}

function buildPayload(values) {
  const brandingSettings = {
    ...(values.brandingSettings || {}),
    primaryColor: values.brandingSettings?.primaryColor || DEFAULT_PRIMARY,
    secondaryColor: values.brandingSettings?.secondaryColor || DEFAULT_SECONDARY,
    accentColor: values.brandingSettings?.accentColor || DEFAULT_ACCENT,
    menuColor: values.brandingSettings?.menuColor || DEFAULT_MENU,
    buttonColor: values.brandingSettings?.buttonColor || values.brandingSettings?.primaryColor || DEFAULT_PRIMARY
  }

  const customSettings = {
    ...(values.customSettings || {}),
    publicPage: {
      ...(values.customSettings?.publicPage || {})
    },
    registrationForm: {
      items: normalizeFormItems(values.customSettings?.registrationForm?.items)
    },
    colors: {
      primary: brandingSettings.primaryColor,
      secondary: brandingSettings.secondaryColor,
      accent: brandingSettings.accentColor,
      menu: brandingSettings.menuColor,
      button: brandingSettings.buttonColor
    }
  }

  return {
    brandingSettings: sanitizeObject(brandingSettings),
    logoUrl: values.logoUrl?.trim() || null,
    faviconUrl: values.faviconUrl?.trim() || null,
    footerText: values.footerText?.trim() || null,
    timezone: values.timezone?.trim() || null,
    locale: values.locale?.trim() || null,
    currency: values.currency?.trim() || null,
    dateFormat: values.dateFormat?.trim() || null,
    timeFormat: values.timeFormat?.trim() || null,
    nameFormat: values.nameFormat?.trim() || null,
    theme: values.theme?.trim() || null,
    customSettings: sanitizeObject(customSettings)
  }
}

function formatTimestamp(value) {
  if (!value) return 'Sem alteracoes recentes'
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(new Date(value))
  } catch {
    return 'Sem alteracoes recentes'
  }
}

function CredenciamentoSkeleton() {
  return (
    <div className="cred-page__body">
      <div className="cred-layout">
        <div className="cred-column">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="cred-section-card cred-skeleton-card">
              <Skeleton width="24%" height={14} />
              <Skeleton width="42%" height={30} />
              <Skeleton width="88%" height={14} />
              <Skeleton height={index === 4 ? 620 : 220} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function CredenciamentoPage({ route, activeKey, navigateTo, onLogout }) {
  const { add } = useToast()
  const { tenant, theme } = useTheme() || {}
  const {
    events,
    eventsLoading,
    eventsError,
    selectedEventId,
    selectedEvent,
    setEventSwitchGuard
  } = useEventContext()
  const [settingsLoading, setSettingsLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [publication, setPublication] = useState({
    status: 'published',
    hasDraft: false,
    draftSavedAt: null,
    publishedAt: null,
    revision: 0,
    publishedRevision: 0
  })
  const [errors, setErrors] = useState({})
  const [showRestoreModal, setShowRestoreModal] = useState(false)
  const [activeSection, setActiveSection] = useState('page')
  const [draft, setDraft] = useState(() => createDefaultSettings('', theme?.primary || DEFAULT_PRIMARY))
  const [savedSettings, setSavedSettings] = useState(() => createDefaultSettings('', theme?.primary || DEFAULT_PRIMARY))
  const tenantRef = useRef(tenant)
  const deferredPreview = useDeferredValue(draft)

  useEffect(() => {
    tenantRef.current = tenant
  }, [tenant])

  useEffect(() => {
    let active = true

    async function loadEventSettings() {
      if (!selectedEventId) {
        const fallback = normalizeSettings(tenantRef.current?.settings, tenantRef.current, theme?.primary || DEFAULT_PRIMARY)
        setSavedSettings(fallback)
        setDraft(fallback)
        setPublication({ status: 'published', hasDraft: false, draftSavedAt: null, publishedAt: null, revision: 0, publishedRevision: 0 })
        setErrors({})
        return
      }

      setSettingsLoading(true)

      try {
        const { response, body } = await authorizedJsonFetch(`/api/v1/admin/credenciamento/eventos/${selectedEventId}`)

        if (isSessionExpiredResponse(response, body)) {
          return
        }

        if (!response.ok) {
          throw new Error(body?.message || 'Nao foi possivel carregar as configuracoes deste evento.')
        }

        if (!active) return

        const normalized = normalizeSettings(body?.data?.settings, tenantRef.current, theme?.primary || DEFAULT_PRIMARY)
        setSavedSettings(normalized)
        setDraft(normalized)
        setPublication({
          status: body?.data?.publication?.status || 'published',
          hasDraft: Boolean(body?.data?.publication?.hasDraft),
          draftSavedAt: body?.data?.publication?.draftSavedAt || null,
          publishedAt: body?.data?.publication?.publishedAt || null,
          revision: Number(body?.data?.publication?.revision || 0),
          publishedRevision: Number(body?.data?.publication?.publishedRevision || 0)
        })
        setErrors({})
      } catch (error) {
        if (!active) return

        const fallback = normalizeSettings(tenantRef.current?.settings, tenantRef.current, theme?.primary || DEFAULT_PRIMARY)
        setSavedSettings(fallback)
        setDraft(fallback)
        setPublication({ status: 'published', hasDraft: false, draftSavedAt: null, publishedAt: null, revision: 0, publishedRevision: 0 })
        add({ message: error.message || 'Erro ao carregar credenciamento do evento.', type: 'error' })
      } finally {
        if (active) setSettingsLoading(false)
      }
    }

    loadEventSettings()
    return () => {
      active = false
    }
  }, [add, selectedEventId, theme?.primary])

  function updateDraft(updater) {
    setDraft((current) => updater(current))
  }

  function handleFieldChange(field, value) {
    updateDraft((current) => ({
      ...current,
      [field]: value
    }))
  }

  function handleBrandingChange(field, value) {
    updateDraft((current) => ({
      ...current,
      brandingSettings: {
        ...(current.brandingSettings || {}),
        [field]: value
      }
    }))
  }

  function handlePublicPageChange(field, value) {
    updateDraft((current) => ({
      ...current,
      customSettings: {
        ...(current.customSettings || {}),
        publicPage: {
          ...(current.customSettings?.publicPage || {}),
          [field]: value
        }
      }
    }))
  }

  function handlePromotionalChange(nextPromotional) {
    updateDraft((current) => ({
      ...current,
      customSettings: {
        ...(current.customSettings || {}),
        promotional: normalizePromotionalSettings(nextPromotional)
      }
    }))
  }

  function handleFormItemsChange(nextItems) {
    updateDraft((current) => ({
      ...current,
      customSettings: {
        ...(current.customSettings || {}),
        registrationForm: {
          ...(current.customSettings?.registrationForm || {}),
          items: nextItems
        }
      }
    }))
  }

  function validate(values) {
    const nextErrors = {}
    const publicPage = values.customSettings?.publicPage || {}
    const promotional = normalizePromotionalSettings(values.customSettings?.promotional)
    const sponsors = publicPage.sponsors || {}

    if (values.logoUrl && !isAssetLike(values.logoUrl)) nextErrors.logoUrl = 'Informe uma URL válida ou faça upload da logo.'
    if (values.faviconUrl && !isAssetLike(values.faviconUrl)) nextErrors.faviconUrl = 'Informe uma URL válida ou faça upload do favicon.'
    if (publicPage.bannerUrl && !isAssetLike(publicPage.bannerUrl)) {
      nextErrors.bannerUrl = 'Informe uma URL válida ou faça upload do banner.'
    }
    if (publicPage.backgroundImageUrl && !isAssetLike(publicPage.backgroundImageUrl)) {
      nextErrors.backgroundImageUrl = 'Informe uma URL válida ou faça upload da imagem de fundo.'
    }
    if (sponsors.enabled && sponsors.imageUrl && !isAssetLike(sponsors.imageUrl)) {
      nextErrors.sponsorImageUrl = 'Informe uma URL válida ou faça upload da imagem do patrocinador.'
    }
    if (sponsors.enabled && sponsors.linkUrl && !isUrlLike(sponsors.linkUrl)) {
      nextErrors.sponsorLinkUrl = 'Informe uma URL válida para o patrocinador.'
    }
    if (['ads', 'both'].includes(promotional.displayType)) {
      const invalidAd = promotional.ads.find((ad) => {
        return (ad.imageUrl && !isAssetLike(ad.imageUrl)) || (ad.targetUrl && !isUrlLike(ad.targetUrl))
      })

      if (invalidAd) {
        nextErrors.promotional = 'Revise os anuncios: confira as imagens e os links antes de salvar.'
      }
    }

    if (['sponsors', 'both'].includes(promotional.displayType)) {
      const invalidSponsor = promotional.sponsors.find((sponsor) => {
        return (sponsor.logoUrl && !isAssetLike(sponsor.logoUrl)) || (sponsor.targetUrl && !isUrlLike(sponsor.targetUrl))
      })

      if (invalidSponsor) {
        nextErrors.promotional = 'Revise os patrocinadores: confira as logos e os links antes de salvar.'
      }
    }

    return nextErrors
  }

  function handleRestoreDefaults() {
    const resetValues = normalizeSettings(tenantRef.current?.settings, tenantRef.current, theme?.primary || DEFAULT_PRIMARY)
    setDraft(resetValues)
    setShowRestoreModal(false)
    setErrors({})
    add({ message: 'Padrao deste evento restaurado localmente com base nas configuracoes do tenant.', type: 'info' })
  }

  async function handleSaveDraft() {
    if (!selectedEventId) {
      add({ message: 'Selecione um evento antes de salvar o rascunho.', type: 'info' })
      return
    }

    const validationErrors = validate(draft)
    setErrors(validationErrors)
    if (Object.keys(validationErrors).length) return

    setSaving(true)

    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/credenciamento/eventos/${selectedEventId}`, {
        method: 'PUT',
        body: buildPayload(draft)
      })

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        const nextErrors = Array.isArray(body?.errors)
          ? body.errors.reduce((accumulator, entry) => {
              if (entry?.field === 'logoUrl') accumulator.logoUrl = entry.message
              if (entry?.field === 'faviconUrl') accumulator.faviconUrl = entry.message
              if (entry?.field === 'customSettings.publicPage.bannerUrl') accumulator.bannerUrl = entry.message
              if (entry?.field === 'customSettings.publicPage.backgroundImageUrl') accumulator.backgroundImageUrl = entry.message
              if (entry?.field === 'customSettings.publicPage.sponsors.imageUrl') accumulator.sponsorImageUrl = entry.message
              if (entry?.field === 'customSettings.publicPage.sponsors.linkUrl') accumulator.sponsorLinkUrl = entry.message
              if (String(entry?.field || '').startsWith('customSettings.promotional')) accumulator.promotional = entry.message
              return accumulator
            }, {})
          : {}

        if (Object.keys(nextErrors).length) {
          setErrors((current) => ({
            ...current,
            ...nextErrors
          }))
        }

        const detailMessage = body?.errors?.[0]?.message
        const composedMessage = [body?.message, detailMessage].filter(Boolean).join(' ')
        throw new Error(composedMessage || 'Nao foi possivel salvar o rascunho.')
      }

      const normalized = normalizeSettings(body?.data?.settings, tenantRef.current, theme?.primary || DEFAULT_PRIMARY)
      setSavedSettings(normalized)
      setDraft(normalized)
      setPublication({
        status: body?.data?.publication?.status || 'draft',
        hasDraft: Boolean(body?.data?.publication?.hasDraft),
        draftSavedAt: body?.data?.publication?.draftSavedAt || null,
        publishedAt: body?.data?.publication?.publishedAt || null,
        revision: Number(body?.data?.publication?.revision || 0),
        publishedRevision: Number(body?.data?.publication?.publishedRevision || 0)
      })
      add({ message: body?.message || 'Rascunho salvo com sucesso. A pagina publica ainda nao foi alterada.', type: 'success' })
    } catch (error) {
      add({ message: error.message || 'Erro ao salvar o rascunho.', type: 'error' })
    } finally {
      setSaving(false)
    }
  }


  async function handlePublish() {
    if (!selectedEventId) {
      add({ message: 'Selecione um evento antes de publicar.', type: 'info' })
      return
    }

    if (JSON.stringify(draft) !== JSON.stringify(savedSettings)) {
      add({ message: 'Salve o rascunho antes de publicar.', type: 'info' })
      return
    }

    if (!publication.hasDraft) {
      add({ message: 'Nao existe rascunho pendente para publicar.', type: 'info' })
      return
    }

    setPublishing(true)

    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/credenciamento/eventos/${selectedEventId}/publish`, {
        method: 'POST'
      })

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        throw new Error(body?.message || body?.errors?.[0]?.message || 'Nao foi possivel publicar as configuracoes.')
      }

      const normalized = normalizeSettings(body?.data?.settings, tenantRef.current, theme?.primary || DEFAULT_PRIMARY)
      setSavedSettings(normalized)
      setDraft(normalized)
      setPublication({
        status: body?.data?.publication?.status || 'published',
        hasDraft: Boolean(body?.data?.publication?.hasDraft),
        draftSavedAt: body?.data?.publication?.draftSavedAt || null,
        publishedAt: body?.data?.publication?.publishedAt || null,
        revision: Number(body?.data?.publication?.revision || 0),
        publishedRevision: Number(body?.data?.publication?.publishedRevision || 0)
      })
      add({ message: body?.message || 'Configuracao publicada com sucesso.', type: 'success' })
    } catch (error) {
      add({ message: error.message || 'Erro ao publicar configuracoes.', type: 'error' })
    } finally {
      setPublishing(false)
    }
  }

  const isDirty = Boolean(selectedEventId) && JSON.stringify(draft) !== JSON.stringify(savedSettings)

  useEffect(() => {
    setEventSwitchGuard(
      isDirty,
      'Existem alteracoes nao salvas no Credenciamento. Deseja trocar de evento e descartar essas alteracoes?'
    )

    return () => setEventSwitchGuard(false)
  }, [isDirty, setEventSwitchGuard])
  const publicPage = draft.customSettings?.publicPage || {}
  const formItems = draft.customSettings?.registrationForm?.items || []
  const loading = eventsLoading || settingsLoading

  return (
    <Layout
      title={route.title}
      breadcrumb={route.breadcrumb}
      activeKey={activeKey}
      onNavigate={navigateTo}
      onLogout={onLogout}
      hideTopbarPageMeta
    >
      <section className="cred-page">
        <div className="cred-toolbar">
          <div className="cred-toolbar__surface">
            <div className="cred-toolbar__top">
              <div className="cred-toolbar__copy">
                <span className="cred-toolbar__eyebrow">Página pública e formulário</span>
                <h1>Credenciamento</h1>
                <p>Organize a experiência de inscrição do evento sem perder a visão do que está publicado.</p>

                {selectedEvent ? (
                  <div className="cred-toolbar__publication-meta">
                    <Badge tone={publication.hasDraft ? 'warning' : 'success'}>
                      {publication.hasDraft ? 'Rascunho salvo' : 'Publicado'}
                    </Badge>
                    <span>
                      {publication.hasDraft
                        ? `Salvo em ${formatTimestamp(publication.draftSavedAt)}`
                        : `Publicado em ${formatTimestamp(publication.publishedAt || savedSettings.updatedAt)}`}
                    </span>
                  </div>
                ) : null}
              </div>

              <div className="cred-toolbar__event-context">
                <span>Evento atual</span>
                <strong>{selectedEvent?.name || 'Nenhum evento selecionado'}</strong>
                <small>Para trocar, use o seletor global no topo do sistema.</small>
              </div>
            </div>

            <div className="cred-toolbar__footer">
              <div className="cred-toolbar__state">
                <strong>
                  {isDirty
                    ? 'Alterações ainda não salvas'
                    : publication.hasDraft
                      ? 'Rascunho pronto para publicação'
                      : 'Versão publicada em uso'}
                </strong>
                <span>
                  {isDirty
                    ? 'Salve o rascunho para preservar as mudanças antes de publicar.'
                    : publication.hasDraft
                      ? 'O público continua vendo a versão anterior até você clicar em Publicar.'
                      : 'Edite qualquer seção para começar uma nova versão.'}
                </span>
              </div>

              <div className="cred-toolbar__actions">
                <Button variant="secondary" size="md" onClick={() => setShowRestoreModal(true)} disabled={saving || publishing || loading || !selectedEventId}>
                  Restaurar
                </Button>
                <Button variant="secondary" size="md" className="cred-toolbar__save" onClick={handleSaveDraft} disabled={!selectedEventId || !isDirty || saving || publishing || loading}>
                  {saving ? 'Salvando...' : 'Salvar rascunho'}
                </Button>
                <Button size="md" onClick={handlePublish} disabled={!selectedEventId || isDirty || !publication.hasDraft || saving || publishing || loading}>
                  {publishing ? 'Publicando...' : 'Publicar'}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {eventsLoading ? (
          <CredenciamentoSkeleton />
        ) : eventsError ? (
          <div className="cred-page__body">
            <div className="cred-layout">
              <div className="cred-column">
                <div className="cred-section-card">
                  <EmptyState
                    title="Eventos indisponiveis"
                    description={eventsError}
                  />
                </div>
              </div>
            </div>
          </div>
        ) : !events.length ? (
          <div className="cred-page__body">
            <div className="cred-layout">
              <div className="cred-column">
                <div className="cred-section-card">
                  <EmptyState
                    title="Nenhum evento disponivel para configuracao"
                    description="Crie ao menos um evento na aba Eventos para personalizar a pagina publica, o layout e o formulario."
                    action={<Button onClick={() => navigateTo('/eventos')}>Ir para Eventos</Button>}
                  />
                </div>
              </div>
            </div>
          </div>
        ) : loading && selectedEventId ? (
          <CredenciamentoSkeleton />
        ) : !selectedEventId ? (
          <div className="cred-page__body">
            <div className="cred-layout">
              <div className="cred-column">
                <div className="cred-section-card">
                  <EmptyState
                    title="Selecione um evento para configurar"
                    description="Escolha um evento no topo da pagina para carregar o layout, o formulario e as configuracoes publicas vinculadas a ele."
                  />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="cred-page__body">
            <nav className="cred-section-nav" aria-label="Seções do credenciamento">
              {CREDENTIALING_SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  className={`cred-section-nav__item ${activeSection === section.id ? 'is-active' : ''}`}
                  onClick={() => setActiveSection(section.id)}
                  aria-current={activeSection === section.id ? 'page' : undefined}
                >
                  <span>{section.label}</span>
                  {section.id === 'preview' ? <b>AO VIVO</b> : null}
                </button>
              ))}
            </nav>

            <div className="cred-editor-stage">
              {activeSection === 'page' ? (
                <GeneralSettings
                  publicPage={publicPage}
                  errors={errors}
                  onPublicPageChange={handlePublicPageChange}
                />
              ) : null}

              {activeSection === 'promotional' ? (
                <PromotionalSettingsCard
                  promotional={draft.customSettings?.promotional}
                  errors={errors}
                  onChange={handlePromotionalChange}
                />
              ) : null}

              {activeSection === 'branding' ? (
                <BrandingCard
                  values={draft}
                  errors={errors}
                  onFieldChange={handleFieldChange}
                  onBrandingChange={handleBrandingChange}
                />
              ) : null}

              {activeSection === 'form' ? (
                <FormBuilder
                  items={formItems}
                  onChangeItems={handleFormItemsChange}
                  previewTitle={publicPage.formTitle || 'Complete seus dados'}
                  previewDescription={publicPage.formDescription || 'Use o formulario para concluir a inscricao do participante.'}
                />
              ) : null}

              {activeSection === 'advanced' ? (
                <AdvancedSettingsCard values={draft} onFieldChange={handleFieldChange} />
              ) : null}

              {activeSection === 'preview' ? (
                <div className="cred-preview-section is-active">
                  <PreviewCard
                    id="cred-preview-section-desktop"
                    values={deferredPreview}
                    event={selectedEvent}
                    formItems={deferredPreview.customSettings?.registrationForm?.items || []}
                  />
                </div>
              ) : null}
            </div>

            <div className="cred-editor-stage__footer">
              <span>
                {CREDENTIALING_SECTIONS.find((section) => section.id === activeSection)?.shortLabel || 'Seção'} · alterações refletidas no editor em tempo real.
              </span>
              <button type="button" onClick={() => setActiveSection('preview')}>
                Ver preview completo
              </button>
            </div>
          </div>
        )}
      </section>

      <Modal open={showRestoreModal} onClose={() => setShowRestoreModal(false)} title="Restaurar configuracao padrao">
        <div className="cred-modal-copy">
          <p>
            Isso redefine a identidade visual, o conteudo da pagina publica e o formulario para os valores padrao. As mudancas ficam apenas no editor ate voce clicar em "Salvar rascunho". A pagina publica so muda depois de clicar em "Publicar".
          </p>
          <div className="cred-modal-actions">
            <Button variant="secondary" onClick={() => setShowRestoreModal(false)}>Manter personalizacao</Button>
            <Button onClick={handleRestoreDefaults}>Restaurar padrao</Button>
          </div>
        </div>
      </Modal>
    </Layout>
  )
}
