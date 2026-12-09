import React, { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { useRef } from 'react'
import './App.css'
import { buildApiUrl } from './api'
import { sanitizeAssetUrl } from './assetUrl'
import { resolveRequestedEventId } from './tenantLoader?v=20260728-bootstrap2'
import {
  chaveDocumento,
  documentoValido,
  mascararDocumentoDigitado,
  tipoDocumento
} from '../../shared/documento/documento'

const DEFAULT_PROMOTIONAL_WIDTH = 260
const DEFAULT_PROMOTIONAL_HEIGHT = 450
const ALLOWED_PROMOTIONAL_WIDTHS = [180, 220, 260, 300, 340, 380]
const ALLOWED_PROMOTIONAL_HEIGHTS = [250, 350, 450, 550, 650, 800]

function normalizeHex(value, fallback) {
  if (!value) return fallback
  const prefixed = value.startsWith('#') ? value : `#${value}`
  return /^#[0-9a-f]{6}$/i.test(prefixed) ? prefixed.toLowerCase() : fallback
}

function isStructuralField(type) {
  return ['section', 'title', 'subtitle', 'separator'].includes(type)
}

const DEFAULT_NUMERIC_FORM_FIELD_TYPES = new Set(['phone', 'cpf', 'cep', 'number'])
// Campos de documento usam a mascara CPF/CNPJ; o CNPJ aceita letras (alfanumerico).
const DOCUMENT_FORM_FIELD_TYPES = new Set(['cpf', 'cnpj'])

function getDocumentFieldType(item) {
  const type = String(item?.type || '').trim().toLowerCase()
  return DOCUMENT_FORM_FIELD_TYPES.has(type) ? type : null
}

function formatDocumentFieldInput(item, value) {
  const raw = String(value ?? '')
  if (getDocumentFieldType(item) === 'cpf') {
    return mascararDocumentoDigitado(raw.replace(/\D/g, '').slice(0, 11))
  }
  return mascararDocumentoDigitado(raw)
}

function getDocumentFieldError(item, value) {
  const fieldType = getDocumentFieldType(item)
  const text = String(value ?? '').trim()
  if (!fieldType || !text) return null
  if (fieldType === 'cpf') {
    return tipoDocumento(text) === 'cpf' && documentoValido(text) ? null : 'Informe um CPF valido.'
  }
  return tipoDocumento(text) === 'cnpj' && documentoValido(text) ? null : 'Informe um CNPJ valido.'
}

function isNumericFormField(item) {
  if (!item || isStructuralField(item.type)) return false
  if (getDocumentFieldType(item)) return false
  if (typeof item.numericOnly === 'boolean') return item.numericOnly
  return DEFAULT_NUMERIC_FORM_FIELD_TYPES.has(String(item.type || '').trim().toLowerCase())
}

function sanitizeNumericInput(value) {
  return String(value ?? '').replace(/\D/g, '')
}

function normalizeFormItems(rawValue) {
  if (Array.isArray(rawValue)) {
    return rawValue.filter(Boolean)
  }

  if (rawValue && typeof rawValue === 'object' && Array.isArray(rawValue.items)) {
    return rawValue.items.filter(Boolean)
  }

  return []
}

function buildFormSteps(items = []) {
  if (!items.length) {
    return []
  }

  const explicitSections = items.filter((item) => item.type === 'section')

  if (!explicitSections.length) {
    return [
      {
        id: 'single-step',
        title: '',
        description: '',
        items
      }
    ]
  }

  const steps = []
  let activeStep = null

  items.forEach((item) => {
    if (item.type === 'section') {
      activeStep = {
        id: item.id || `section-step-${steps.length + 1}`,
        title: item.content || item.title || `Etapa ${steps.length + 1}`,
        description: item.subtitle || '',
        items: [item]
      }
      steps.push(activeStep)
      return
    }

    if (!activeStep) {
      activeStep = {
        id: `implicit-step-${steps.length + 1}`,
        title: `Etapa ${steps.length + 1}`,
        description: '',
        items: []
      }
      steps.push(activeStep)
    }

    activeStep.items.push(item)
  })

  return steps
}

function resolveSelectedEvent(events, requestedEventId) {
  if (!Array.isArray(events) || !events.length) return null
  return events.find((event) => event.id === requestedEventId) || events[0]
}

function resolveEventSettings(tenant, event) {
  const tenantSettings = tenant?.settings || {}
  const tenantCustomSettings = tenantSettings.customSettings || {}
  const eventLayoutSettings = event?.layout?.configuration && typeof event.layout.configuration === 'object'
    ? event.layout.configuration
    : {}
  const eventCustomSettings = eventLayoutSettings.customSettings || {}
  const eventForm = event?.forms?.[0] || null
  const eventItems = normalizeFormItems(eventForm?.structureJson)
  const tenantItems = normalizeFormItems(tenantCustomSettings.registrationForm?.items)

  return {
    ...tenantSettings,
    ...eventLayoutSettings,
    brandingSettings: {
      ...(tenantSettings.brandingSettings || {}),
      ...(eventLayoutSettings.brandingSettings || {})
    },
    logoUrl: eventLayoutSettings.logoUrl ?? tenantSettings.logoUrl ?? '',
    faviconUrl: eventLayoutSettings.faviconUrl ?? tenantSettings.faviconUrl ?? '',
    footerText: eventLayoutSettings.footerText ?? tenantSettings.footerText ?? '',
    customSettings: {
      ...tenantCustomSettings,
      ...eventCustomSettings,
      publicPage: {
        ...(tenantCustomSettings.publicPage || {}),
        ...(eventCustomSettings.publicPage || {})
      },
      colors: {
        ...(tenantCustomSettings.colors || {}),
        ...(eventCustomSettings.colors || {})
      },
      registrationForm: {
        items: eventForm ? eventItems : tenantItems
      }
    }
  }
}

function resolvePageContent(settings, event) {
  const base = settings?.customSettings?.publicPage || {}
  const promotional = resolvePromotionalContent(settings, event, base)
  const rawBannerHeight = String(base.bannerHeight ?? '').trim()
  const configuredBannerHeight = rawBannerHeight ? Number(rawBannerHeight) : Number.NaN

  return {
    bannerUrl: sanitizeAssetUrl(base.bannerUrl || event?.presentationImageUrl || event?.eventImageUrl || event?.imageUrl || ''),
    backgroundType: base.backgroundType || 'gradient',
    backgroundColor: base.backgroundColor || '#edf3ff',
    backgroundImageUrl: sanitizeAssetUrl(base.backgroundImageUrl || ''),
    backgroundGradientFrom: base.backgroundGradientFrom || '#edf3ff',
    backgroundGradientTo: base.backgroundGradientTo || '#e5edf9',
    eventTitle: base.eventTitle || event?.name || '',
    eventDescription: base.eventDescription || event?.description || '',
    ctaLabel: base.ctaLabel || 'Quero me inscrever',
    formTitle: base.formTitle || 'Complete seus dados',
    formDescription: base.formDescription || 'Use o formulario para registrar o participante.',
    bannerPositionX: normalizeBannerPosition(base.bannerPositionX, 'x'),
    bannerPositionY: normalizeBannerPosition(base.bannerPositionY, 'y'),
    bannerImageFit: normalizeBannerFit(base.bannerImageFit || base.bannerFit || base.imageFit),
    bannerBackgroundColor: base.bannerBackgroundColor || '#071d4d',
    bannerHeight: Number.isFinite(configuredBannerHeight)
      ? Math.min(800, Math.max(280, configuredBannerHeight))
      : null,
    heroLayout: resolveHeroLayout(base),
    promotional
  }
}

function sortPromotionalItems(items = []) {
  return [...items].sort((left, right) => {
    const leftOrder = Number.isFinite(Number(left?.sortOrder)) ? Number(left.sortOrder) : 0
    const rightOrder = Number.isFinite(Number(right?.sortOrder)) ? Number(right.sortOrder) : 0
    return leftOrder - rightOrder
  })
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

function normalizeBannerFit(value) {
  const normalizedValue = String(value || '').trim().toLowerCase()

  if (['contain', 'complete', 'full', 'exibir-imagem-completa', 'exibir imagem completa'].includes(normalizedValue)) {
    return 'contain'
  }

  return 'cover'
}

function normalizeHeroLayout(value, fallback = 'classic') {
  const normalizedValue = String(value || '').trim().toLowerCase()

  if (normalizedValue === 'classic') return 'classic'
  if (['full-banner', 'full_banner', 'full'].includes(normalizedValue)) return 'full-banner'
  if (['corporate', 'corporativo'].includes(normalizedValue)) return 'corporate'
  return fallback
}

function resolveHeroLayout(publicPage) {
  const candidates = [publicPage?.publicPageLayout, publicPage?.heroLayout, publicPage?.layoutVariant]

  for (const candidate of candidates) {
    const normalizedLayout = normalizeHeroLayout(candidate, null)
    if (normalizedLayout) return normalizedLayout
  }

  return 'classic'
}

function normalizeBannerPosition(value, axis = 'x') {
  const normalizedValue = String(value || '').trim().toLowerCase()

  if (axis === 'y') {
    if (['top', 'topo'].includes(normalizedValue)) return 'top'
    if (['bottom', 'base'].includes(normalizedValue)) return 'bottom'
    return 'center'
  }

  if (['left', 'esquerda'].includes(normalizedValue)) return 'left'
  if (['right', 'direita'].includes(normalizedValue)) return 'right'
  return 'center'
}

function resolvePromotionalDisplayType(promotional) {
  const displayType = String(promotional?.displayType || '').trim().toLowerCase()
  if (displayType === 'both') return 'both'
  if (displayType === 'ads') return 'ads'
  if (displayType === 'sponsors') return 'sponsors'
  return 'none'
}

function hasVisiblePromotionalAds(promotional) {
  const displayType = resolvePromotionalDisplayType(promotional)
  return (displayType === 'ads' || displayType === 'both') && Array.isArray(promotional?.ads) && promotional.ads.length > 0
}

function hasVisiblePromotionalSponsors(promotional) {
  const displayType = resolvePromotionalDisplayType(promotional)
  return (displayType === 'sponsors' || displayType === 'both') && Array.isArray(promotional?.sponsors) && promotional.sponsors.length > 0
}

function resolvePromotionalRotationSeconds(promotional) {
  const candidate = Number(
    promotional?.rotationSeconds
    || promotional?.adRotationSeconds
    || promotional?.rotationInterval
    || 10
  )

  if (!Number.isFinite(candidate)) {
    return 10
  }

  return Math.min(60, Math.max(4, Math.round(candidate)))
}

function resolveLegacyPromotional(base) {
  const legacySponsor = base?.sponsors || {}
  const imageUrl = sanitizeAssetUrl(legacySponsor.imageUrl || '')

  if (!legacySponsor.enabled || !imageUrl) {
    return null
  }

  return {
    displayType: 'sponsors',
    adLayout: 'sidebar_single',
    sidebarWidth: DEFAULT_PROMOTIONAL_WIDTH,
    sidebarHeight: DEFAULT_PROMOTIONAL_HEIGHT,
    sidebarPosition: legacySponsor.position === 'left' ? 'left' : 'right',
    ads: [],
    sponsors: [
      {
        id: 'legacy-sponsor',
        name: legacySponsor.altText || 'Patrocinador oficial',
        logoUrl: imageUrl,
        targetUrl: legacySponsor.linkUrl || '',
        tier: '',
        active: true,
        sortOrder: 0
      }
    ]
  }
}

function resolvePromotionalContent(settings, event, base) {
  const candidate = settings?.customSettings?.promotional || event?.promotional || null
  const legacyPromotional = resolveLegacyPromotional(base)

  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return legacyPromotional || {
      displayType: 'none',
      adLayout: 'sidebar_single',
      sidebarWidth: DEFAULT_PROMOTIONAL_WIDTH,
      sidebarHeight: DEFAULT_PROMOTIONAL_HEIGHT,
      sidebarPosition: 'right',
      ads: [],
      sponsors: []
    }
  }

  const ads = sortPromotionalItems(Array.isArray(candidate.ads) ? candidate.ads : [])
    .filter((ad) => ad?.active !== false)
    .map((ad) => ({
      ...ad,
      imageUrl: sanitizeAssetUrl(ad?.imageUrl || ''),
      imageFit: String(ad?.imageFit || '').trim().toLowerCase() === 'contain' ? 'contain' : 'cover'
    }))
    .filter((ad) => ad.imageUrl)

  const sponsors = sortPromotionalItems(Array.isArray(candidate.sponsors) ? candidate.sponsors : [])
    .filter((sponsor) => sponsor?.active !== false)
    .map((sponsor) => ({
      ...sponsor,
      logoUrl: sanitizeAssetUrl(sponsor?.logoUrl || '')
    }))
    .filter((sponsor) => sponsor.logoUrl)

  const displayType = candidate.displayType || (ads.length ? 'ads' : sponsors.length ? 'sponsors' : 'none')

  if (displayType === 'none' && legacyPromotional) {
    return legacyPromotional
  }

  const nextCandidate = {
    ...candidate
  }

  delete nextCandidate.position

  return {
    ...nextCandidate,
    displayType,
    adLayout: candidate.adLayout || 'sidebar_single',
    sidebarWidth: normalizePromotionalDimension(
      candidate.sidebarWidth,
      ALLOWED_PROMOTIONAL_WIDTHS,
      DEFAULT_PROMOTIONAL_WIDTH
    ),
    sidebarHeight: normalizePromotionalDimension(
      candidate.sidebarHeight,
      ALLOWED_PROMOTIONAL_HEIGHTS,
      DEFAULT_PROMOTIONAL_HEIGHT
    ),
    sidebarPosition: normalizePromotionalPosition(
      candidate.sidebarPosition || candidate.position
    ),
    sponsorPosition: normalizePromotionalPosition(
      candidate.sponsorPosition || (normalizePromotionalPosition(candidate.sidebarPosition || candidate.position) === 'left' ? 'right' : 'left')
    ),
    ads,
    sponsors
  }
}

function buildPublicShellStyle(pageContent) {
  if (pageContent.backgroundType === 'color') {
    return {
      background: normalizeHex(pageContent.backgroundColor, '#edf3ff')
    }
  }

  if (pageContent.backgroundType === 'image' && pageContent.backgroundImageUrl) {
    return {
      backgroundImage: `linear-gradient(135deg, rgba(15, 23, 42, 0.3), rgba(15, 23, 42, 0.12)), url(${pageContent.backgroundImageUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat'
    }
  }

  return {
    background: `linear-gradient(180deg, ${normalizeHex(pageContent.backgroundGradientFrom, '#edf3ff')} 0%, ${normalizeHex(pageContent.backgroundGradientTo, '#e5edf9')} 100%)`
  }
}

function resolveActiveForm(settings, event) {
  const eventForm = event?.forms?.[0] || null
  const items = normalizeFormItems(settings?.customSettings?.registrationForm?.items)

  return {
    id: eventForm?.id || null,
    name: eventForm?.name || 'Formulario publicado',
    items,
    source: eventForm ? 'event' : items.length ? 'tenant' : 'empty'
  }
}

function formatEventDate(value, locale = 'pt-BR') {
  if (!value) return 'Sem data definida'

  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(value))
  } catch {
    return 'Sem data definida'
  }
}

function formatEventRange(event, locale) {
  if (!event?.startsAt && !event?.endsAt) {
    return 'Agenda sera divulgada em breve.'
  }

  if (event?.startsAt && event?.endsAt) {
    return `${formatEventDate(event.startsAt, locale)} - ${formatEventDate(event.endsAt, locale)}`
  }

  return formatEventDate(event?.startsAt || event?.endsAt, locale)
}

function applyEventIdentity(settings) {
  const root = document.documentElement
  const branding = settings?.brandingSettings || {}
  const colors = settings?.customSettings?.colors || {}

  const primary = normalizeHex(branding.primaryColor || colors.primary, '#1e6fff')
  const secondary = normalizeHex(branding.secondaryColor || colors.secondary, '#f59e0b')
  const accent = normalizeHex(branding.accentColor || colors.accent, '#0ea5e9')
  const menu = normalizeHex(branding.menuColor || colors.menu, '#0f172a')
  const button = normalizeHex(branding.buttonColor || colors.button || branding.primaryColor, primary)

  root.style.setProperty('--public-primary', primary)
  root.style.setProperty('--public-secondary', secondary)
  root.style.setProperty('--public-accent', accent)
  root.style.setProperty('--public-menu', menu)
  root.style.setProperty('--public-button', button)

  const favicon = sanitizeAssetUrl(settings?.faviconUrl || '')
  if (favicon) {
    const link = document.querySelector("link[rel*='icon']") || document.createElement('link')
    link.rel = 'icon'
    link.href = favicon
    document.head.appendChild(link)
  }
}

function resolveInputType(type) {
  switch (type) {
    case 'email':
      return 'email'
    case 'number':
      return 'number'
    case 'date':
      return 'date'
    case 'time':
      return 'time'
    case 'phone':
      return 'tel'
    default:
      return 'text'
  }
}

function resolveCancelledMessage(event) {
  if (event?.cancelReason) {
    return event.cancelReason
  }

  return 'Este evento foi cancelado. Entre em contato com a organizacao para mais informacoes.'
}

function getEventStatusLabel(status) {
  switch (status) {
    case 'active':
      return 'Ativo'
    case 'cancelled':
      return 'Cancelado'
    case 'closed':
      return 'Encerrado'
    case 'draft':
      return 'Rascunho'
    default:
      return 'Disponivel'
  }
}

function getEventStatusTone(status) {
  switch (status) {
    case 'active':
      return 'success'
    case 'cancelled':
      return 'danger'
    case 'closed':
      return 'neutral'
    case 'draft':
      return 'warning'
    default:
      return 'neutral'
  }
}

function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function buildEventSearchText(event, locale) {
  return normalizeSearchText([
    event?.name,
    event?.description,
    getEventStatusLabel(event?.status),
    formatEventRange(event, locale)
  ].filter(Boolean).join(' '))
}

function sortEventsForPublicList(events) {
  const statusRank = {
    active: 0,
    draft: 1,
    closed: 2,
    cancelled: 3
  }

  return [...events].sort((left, right) => {
    const leftRank = statusRank[left?.status] ?? 9
    const rightRank = statusRank[right?.status] ?? 9

    if (leftRank !== rightRank) {
      return leftRank - rightRank
    }

    const leftDate = left?.startsAt ? new Date(left.startsAt).getTime() : Number.MAX_SAFE_INTEGER
    const rightDate = right?.startsAt ? new Date(right.startsAt).getTime() : Number.MAX_SAFE_INTEGER

    if (leftDate !== rightDate) {
      return leftDate - rightDate
    }

    return String(left?.name || '').localeCompare(String(right?.name || ''), 'pt-BR')
  })
}

function buildEventListDescription(event) {
  if (event?.description) {
    return event.description
  }

  if (event?.status === 'cancelled') {
    return 'Evento indisponivel para inscricoes por cancelamento.'
  }

  return 'Evento publicado para credenciamento.'
}

function resolveCompanyContact(tenant, event = null) {
  const eventContact = event?.contact || event?.contactJson || {}
  const eventChannels = [
    eventContact.responsible,
    eventContact.phone,
    eventContact.email
  ].filter(Boolean)

  if (eventChannels.length) {
    return eventChannels.join(' | ')
  }

  const settings = tenant?.settings || {}
  const channels = [settings.whatsapp, settings.senderEmail].filter(Boolean)

  if (!channels.length) {
    return 'Contato nao informado'
  }

  return channels.join(' | ')
}

function buildCancelledDetails(tenant, event, locale) {
  return [
    {
      label: 'Empresa responsavel',
      value: tenant?.name || 'Empresa Teste'
    },
    {
      label: 'Evento',
      value: event?.name || 'Nome do evento'
    },
    {
      label: 'Data do evento',
      value: formatEventRange(event, locale)
    },
    {
      label: 'Motivo do cancelamento',
      value: resolveCancelledMessage(event)
    },
    {
      label: 'Contato da organizacao',
      value: resolveCompanyContact(tenant, event)
    }
  ].filter((entry) => Boolean(entry.value))
}

function checkboxSupportsMultipleOptions(item) {
  return item?.type === 'checkbox' && Array.isArray(item?.options) && item.options.length > 0
}

function shouldTreatAsBoolean(item) {
  return item.type === 'switch' || (item.type === 'checkbox' && !checkboxSupportsMultipleOptions(item))
}

function isEmptyValue(item, value) {
  if (value === null || value === undefined) return true

  if (shouldTreatAsBoolean(item)) {
    return value !== true
  }

  if (Array.isArray(value)) {
    return value.length === 0
  }

  if (value instanceof FileList) {
    return value.length === 0
  }

  return String(value).trim() === ''
}

function collectValidationErrors(items, formData) {
  return items.reduce((accumulator, item) => {
    if (!item || isStructuralField(item.type) || item.visible === false || item.hidden || !item.required) {
      return accumulator
    }

    if (isEmptyValue(item, formData[item.name])) {
      accumulator[item.name] = 'Preencha este campo para continuar.'
    }

    return accumulator
  }, collectDocumentErrors(items, formData))
}

function collectDocumentErrors(items, formData) {
  return items.reduce((accumulator, item) => {
    if (!item || isStructuralField(item.type) || item.visible === false || item.hidden) {
      return accumulator
    }

    const documentError = getDocumentFieldError(item, formData[item.name])
    if (documentError) {
      accumulator[item.name] = documentError
    }

    return accumulator
  }, {})
}

function preparePayloadData(formData) {
  return Object.entries(formData).reduce((accumulator, [key, value]) => {
    if (value instanceof FileList) {
      accumulator[key] = Array.from(value).map((file) => file.name)
      return accumulator
    }

    accumulator[key] = value
    return accumulator
  }, {})
}

function onlyDigits(value) {
  return String(value ?? '').replace(/\D/g, '')
}

function normalizeRegistrationDocument(value) {
  const digits = chaveDocumento(value)

  if (digits.length === 11 || digits.length === 14) {
    return digits
  }

  return ''
}

function normalizeRegistrationPhone(value) {
  return onlyDigits(value)
}

function getRegistrationQrValue(registration) {
  const safeRegistration = registration && typeof registration === 'object' ? registration : {}
  const document = normalizeRegistrationDocument(
    safeRegistration.document
    || safeRegistration.cpf
    || safeRegistration.cnpj
  )

  if (document) {
    return document
  }

  const phone = normalizeRegistrationPhone(
    safeRegistration.phone
    || safeRegistration.telephone
  )

  if (phone) {
    return phone
  }

  return String(
    safeRegistration.registrationCheckinQrValue
    || safeRegistration.token
    || safeRegistration.checkinToken
    || safeRegistration.secureCode
    || safeRegistration.participantId
    || safeRegistration.registrantId
    || safeRegistration.id
    || ''
  ).trim()
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function slugifyValue(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function buildEventLocationLabel(event) {
  if (!event) {
    return 'Local do evento sera informado em breve.'
  }

  if (event.eventMode === 'online') {
    return event.onlineUrl || 'Evento online'
  }

  const address = event.address && typeof event.address === 'object'
    ? event.address
    : event.addressJson && typeof event.addressJson === 'object'
      ? event.addressJson
      : {}

  const parts = [
    address.street || event.addressLine,
    address.number || event.addressNumber,
    address.district || event.district,
    address.city || event.city,
    address.state || event.state
  ].filter(Boolean)

  return parts.length ? parts.join(', ') : 'Local do evento sera informado em breve.'
}

function resolveEventAddressLines(event) {
  if (!event) return []

  if (event.eventMode === 'online') {
    return [event.onlineUrl].filter(Boolean)
  }

  const address = event.address && typeof event.address === 'object'
    ? event.address
    : event.addressJson && typeof event.addressJson === 'object'
      ? event.addressJson
      : {}

  const street = address.street || event.addressLine
  const number = address.number || event.addressNumber
  const district = address.district || event.district
  const city = address.city || event.city
  const state = address.state || event.state
  const complement = address.complement
  const reference = address.reference

  return [
    [street, number].filter(Boolean).join(', '),
    [district, [city, state].filter(Boolean).join(' / ')].filter(Boolean).join(' - '),
    complement,
    reference
  ].filter(Boolean)
}

function resolveEventContactLines(tenant, event) {
  const contact = event?.contact && typeof event.contact === 'object'
    ? event.contact
    : event?.contactJson && typeof event.contactJson === 'object'
      ? event.contactJson
      : {}
  const tenantSettings = tenant?.settings || {}

  return [
    { label: 'Telefone', value: contact.phone },
    { label: 'WhatsApp', value: tenantSettings.whatsapp },
    { label: 'E-mail', value: contact.email },
    { label: 'E-mail', value: tenantSettings.senderEmail }
  ]
    .map((entry) => ({ ...entry, value: String(entry.value || '').trim() }))
    .filter((entry, index, entries) => entry.value && entries.findIndex((candidate) => candidate.value === entry.value) === index)
}

function buildHeroInformationSections(tenant, event, locale, organizationName) {
  const eventContact = event?.contact && typeof event.contact === 'object'
    ? event.contact
    : event?.contactJson && typeof event.contactJson === 'object'
      ? event.contactJson
      : {}
  const schedule = [
    { label: 'Inicio', value: event?.startsAt },
    { label: 'Ate', value: event?.endsAt }
  ]
    .filter((entry) => entry.value && !Number.isNaN(new Date(entry.value).getTime()))
    .map((entry) => ({ ...entry, value: formatEventDate(entry.value, locale) }))
  const address = resolveEventAddressLines(event).map((value) => ({ value }))
  const contacts = resolveEventContactLines(tenant, event)
  const organization = [organizationName, eventContact.responsible]
    .map((value) => String(value || '').trim())
    .filter((value, index, values) => value && values.indexOf(value) === index)
    .map((value) => ({ value }))

  return [
    schedule.length ? { key: 'schedule', icon: 'calendar', label: 'Data e horario', values: schedule } : null,
    address.length
      ? {
          key: 'location',
          icon: 'location',
          label: event?.eventMode === 'online' ? 'Acesso ao evento' : 'Local do evento',
          values: address
        }
      : null,
    organization.length ? { key: 'organization', icon: 'organization', label: 'Organizacao', values: organization } : null,
    contacts.length ? { key: 'contact', icon: 'contact', label: 'Contato da organizacao', values: contacts } : null
  ].filter(Boolean)
}

function buildEventContactLabel(event, fallbackContact) {
  const contact = event?.contact && typeof event.contact === 'object'
    ? event.contact
    : event?.contactJson && typeof event.contactJson === 'object'
      ? event.contactJson
      : {}

  const parts = [
    contact.phone,
    contact.email,
    fallbackContact
  ].filter(Boolean)

  return parts[0] || 'Contato da organizacao nao informado'
}

function buildRegistrationCredentialData({
  companyName,
  companyContact,
  event,
  eventName,
  secureCode
}) {
  return {
    title: eventName || event?.name || 'Nome do evento',
    schedule: formatEventRange(event, 'pt-BR'),
    location: buildEventLocationLabel(event),
    companyName: companyName || 'Empresa Teste',
    companyContact: buildEventContactLabel(event, companyContact),
    secureCode: secureCode || ''
  }
}

function getRegistrationCredentialStyles() {
  return `
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: "Segoe UI", system-ui, sans-serif;
    }
    .registration-credential-root {
      width: 100%;
      min-height: 100%;
      padding: 48px;
      background: #f8fafc;
    }
    .registration-credential {
      width: 100%;
      max-width: 100%;
      min-height: 100%;
      display: grid;
      gap: 28px;
      padding: 42px;
      border-radius: 36px;
      background: #ffffff;
      border: 1px solid rgba(148, 163, 184, 0.22);
      box-shadow: 0 24px 64px rgba(15, 23, 42, 0.08);
      overflow: hidden;
    }
    .registration-credential__header {
      display: grid;
      gap: 12px;
    }
    .registration-credential__eyebrow {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: fit-content;
      min-height: 34px;
      padding: 0 14px;
      border-radius: 999px;
      background: rgba(30, 111, 255, 0.1);
      color: #155fe0;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    .registration-credential__header h1 {
      margin: 0;
      font-size: 38px;
      line-height: 1.04;
      letter-spacing: -0.04em;
      overflow-wrap: anywhere;
    }
    .registration-credential__header p {
      margin: 0;
      color: #475569;
      font-size: 15px;
      line-height: 1.8;
    }
    .registration-credential__body {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 320px;
      gap: 24px;
      align-items: start;
    }
    .registration-credential__details {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
      min-width: 0;
    }
    .registration-credential__detail {
      display: grid;
      gap: 8px;
      padding: 18px;
      border-radius: 24px;
      background: rgba(248, 250, 252, 0.9);
      border: 1px solid rgba(148, 163, 184, 0.16);
      min-width: 0;
    }
    .registration-credential__detail span {
      color: #64748b;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .registration-credential__detail strong {
      color: #0f172a;
      font-size: 15px;
      line-height: 1.7;
      overflow-wrap: anywhere;
    }
    .registration-credential__qr {
      display: grid;
      gap: 14px;
      justify-items: center;
      text-align: center;
      padding: 24px;
      border-radius: 28px;
      background: rgba(248, 250, 252, 0.94);
      border: 1px solid rgba(148, 163, 184, 0.16);
      min-width: 0;
    }
    .registration-credential__qr-frame {
      width: 100%;
      max-width: 248px;
      aspect-ratio: 1;
      display: grid;
      place-items: center;
      padding: 14px;
      border-radius: 24px;
      background: #ffffff;
      border: 1px solid rgba(148, 163, 184, 0.18);
    }
    .registration-credential__qr-frame img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .registration-credential__qr strong,
    .registration-credential__qr span,
    .registration-credential__footer {
      overflow-wrap: anywhere;
    }
    .registration-credential__qr strong {
      font-size: 15px;
      line-height: 1.7;
    }
    .registration-credential__qr span {
      color: #64748b;
      font-size: 13px;
      line-height: 1.7;
    }
    .registration-credential__footer {
      color: #475569;
      font-size: 13px;
      line-height: 1.8;
      text-align: center;
    }
    @media (max-width: 900px) {
      .registration-credential-root {
        padding: 24px;
      }
      .registration-credential {
        padding: 28px;
      }
      .registration-credential__body {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    @media (max-width: 640px) {
      .registration-credential-root {
        padding: 16px;
      }
      .registration-credential {
        padding: 22px;
      }
      .registration-credential__details {
        grid-template-columns: minmax(0, 1fr);
      }
      .registration-credential__header h1 {
        font-size: 30px;
      }
    }
    @page {
      size: A4 portrait;
      margin: 12mm;
    }
  `
}

function RegistrationCredential({ credential, qrDataUrl }) {
  return (
    <article className="registration-credential">
      <header className="registration-credential__header">
        <span className="registration-credential__eyebrow">Comprovante de inscricao</span>
        <h1>{credential.title}</h1>
        <p>Apresente este QR Code no Totem no dia do evento para registrar sua entrada.</p>
      </header>

      <div className="registration-credential__body">
        <div className="registration-credential__details">
          <div className="registration-credential__detail">
            <span>Evento</span>
            <strong>{credential.title}</strong>
          </div>
          <div className="registration-credential__detail">
            <span>Data e horario</span>
            <strong>{credential.schedule}</strong>
          </div>
          <div className="registration-credential__detail">
            <span>Local do evento</span>
            <strong>{credential.location}</strong>
          </div>
          <div className="registration-credential__detail">
            <span>Empresa responsavel</span>
            <strong>{credential.companyName}</strong>
          </div>
          <div className="registration-credential__detail">
            <span>Contato da empresa</span>
            <strong>{credential.companyContact}</strong>
          </div>
          {credential.secureCode ? (
            <div className="registration-credential__detail">
              <span>Codigo seguro</span>
              <strong>{credential.secureCode}</strong>
            </div>
          ) : null}
        </div>

        <div className="registration-credential__qr">
          <div className="registration-credential__qr-frame">
            <img src={qrDataUrl} alt="QR Code da inscricao" />
          </div>
          <strong>QR Code da inscricao</strong>
          <span>Guarde este comprovante para apresentar no acesso ao evento.</span>
        </div>
      </div>

      <footer className="registration-credential__footer">
        Este comprovante foi gerado automaticamente pelo Credenciamento SaaS White Label.
      </footer>
    </article>
  )
}

function buildRegistrationCredentialDocument({ title, markup }) {
  return `
    <!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        <style>${getRegistrationCredentialStyles()}</style>
      </head>
      <body>
        <div class="registration-credential-root">${markup}</div>
      </body>
    </html>
  `
}

function openRegistrationCredentialPrint({ title, markup }) {
  const printWindow = window.open('', '_blank', 'noopener,noreferrer,width=900,height=1180')

  if (!printWindow) {
    return
  }

  printWindow.document.write(buildRegistrationCredentialDocument({ title, markup }))

  printWindow.document.close()
  window.setTimeout(() => {
    printWindow.focus()
    printWindow.print()
  }, 250)
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Nao foi possivel gerar a imagem do comprovante.'))
    image.src = url
  })
}

async function downloadRegistrationCredentialImage({ markup, filename }) {
  const width = 1240
  const height = 1754
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <foreignObject width="100%" height="100%">
        <div xmlns="http://www.w3.org/1999/xhtml">
          <style>${getRegistrationCredentialStyles()}</style>
          <div class="registration-credential-root">${markup}</div>
        </div>
      </foreignObject>
    </svg>
  `

  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const svgUrl = URL.createObjectURL(svgBlob)

  try {
    const image = await loadImage(svgUrl)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('Nao foi possivel inicializar o download do comprovante.')
    }

    context.fillStyle = '#f8fafc'
    context.fillRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)

    const anchor = document.createElement('a')
    anchor.href = canvas.toDataURL('image/png')
    anchor.download = filename
    anchor.click()
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}

function PublicRegistrationSuccess({
  companyName,
  companyContact,
  event,
  eventName,
  participantName,
  registration,
  secureCode,
  checkinToken,
  documentMissingWarning,
  onNewRegistration
}) {
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [qrError, setQrError] = useState('')
  const [exportError, setExportError] = useState('')
  const credentialMarkupRef = useRef(null)
  const [credentialMarkup, setCredentialMarkup] = useState('')

  const registrationQrValue = useMemo(() => getRegistrationQrValue(registration), [registration])
  const resolvedSecureCode = useMemo(
    () => String(secureCode || checkinToken || '').trim(),
    [checkinToken, secureCode]
  )
  const credential = useMemo(() => buildRegistrationCredentialData({
    companyName,
    companyContact,
    event,
    eventName,
    secureCode: resolvedSecureCode
  }), [companyContact, companyName, event, eventName, resolvedSecureCode])

  useEffect(() => {
    let active = true

    async function generateQr() {
      setQrError('')

      if (!registrationQrValue) {
        setQrDataUrl('')
        setQrError('Nao foi possivel gerar o QR Code deste credenciamento.')
        return
      }

      try {
        const nextDataUrl = await QRCode.toDataURL(registrationQrValue, {
          errorCorrectionLevel: 'M',
          margin: 1,
          width: 480,
          color: {
            dark: '#0f172a',
            light: '#ffffff'
          }
        })

        if (!active) return
        setQrDataUrl(nextDataUrl)
      } catch (error) {
        if (!active) return
        setQrError(error.message || 'Nao foi possivel gerar o QR Code deste credenciamento.')
      }
    }

    generateQr()

    return () => {
      active = false
    }
  }, [registrationQrValue])

  useEffect(() => {
    if (!qrDataUrl || !credentialMarkupRef.current) {
      setCredentialMarkup('')
      return
    }

    setCredentialMarkup(credentialMarkupRef.current.innerHTML || '')
  }, [credential, qrDataUrl])

  async function handleDownload() {
    if (!qrDataUrl || !credentialMarkup) return

    try {
      setExportError('')
      await downloadRegistrationCredentialImage({
        markup: credentialMarkup,
        filename: `credencial-${slugifyValue(eventName || 'evento') || 'evento'}.png`
      })
    } catch (error) {
      setExportError(error.message || 'Nao foi possivel baixar o comprovante da inscricao.')
    }
  }

  function handlePrint() {
    if (!qrDataUrl || !credentialMarkup) return

    setExportError('')
    openRegistrationCredentialPrint({
      title: credential.title,
      markup: credentialMarkup
    })
  }

  return (
    <section className="public-success-panel">
      <div className="public-success-panel__copy">
        <span className="public-panel__kicker">Check-in pronto</span>
        <h2>Credenciamento realizado com sucesso!</h2>
        <p>Apresente este QR Code no Totem no dia do evento para registrar sua entrada.</p>
      </div>

      <div className="public-success-panel__content">
        <div className="public-success-card">
          <div className="public-success-card__meta">
            <span>Participante</span>
            <strong>{participantName || 'Participante'}</strong>
          </div>
          <div className="public-success-card__meta">
            <span>Evento</span>
            <strong>{eventName || 'Nome do evento'}</strong>
          </div>
          <div className="public-success-card__meta">
            <span>Data e horario</span>
            <strong>{credential.schedule}</strong>
          </div>
          <div className="public-success-card__meta">
            <span>Local do evento</span>
            <strong>{credential.location}</strong>
          </div>
          <div className="public-success-card__meta">
            <span>Empresa responsavel</span>
            <strong>{credential.companyName}</strong>
          </div>
          <div className="public-success-card__meta">
            <span>Contato da empresa</span>
            <strong>{credential.companyContact}</strong>
          </div>
          {resolvedSecureCode ? (
            <div className="public-success-card__meta">
              <span>Codigo seguro</span>
              <strong>{resolvedSecureCode}</strong>
            </div>
          ) : null}
        </div>

        <div className="public-success-card public-success-card--qr">
          <span className="public-success-card__eyebrow">Guarde este QR Code</span>
          {qrDataUrl ? (
            <div className="public-success-card__qr-frame">
              <img src={qrDataUrl} alt="QR Code de check-in do participante" />
            </div>
          ) : (
            <div className="public-success-card__qr-frame public-success-card__qr-frame--loading">
              <strong>Gerando QR Code...</strong>
            </div>
          )}

          {qrError ? (
            <div className="public-feedback public-feedback--error">
              {qrError}
            </div>
          ) : null}

          {exportError ? (
            <div className="public-feedback public-feedback--error">
              {exportError}
            </div>
          ) : null}

          <p>Use este comprovante para apresentar no Totem e registrar sua entrada no evento.</p>

          {documentMissingWarning ? (
            <div className="public-feedback public-feedback--warning">
              {documentMissingWarning}
            </div>
          ) : null}

          <div className="public-success-card__actions">
            <button type="button" className="public-form__action" onClick={handleDownload} disabled={!qrDataUrl || !credentialMarkup}>
              Baixar QR Code
            </button>
            <button type="button" className="public-form__action public-form__action--ghost" onClick={handlePrint} disabled={!qrDataUrl || !credentialMarkup}>
              Imprimir
            </button>
            <button type="button" className="public-form__action public-form__action--ghost" onClick={onNewRegistration}>
              Novo credenciamento
            </button>
          </div>
        </div>
      </div>

      {qrDataUrl ? (
        <div className="public-registration-credential-export" aria-hidden="true" ref={credentialMarkupRef}>
          <RegistrationCredential credential={credential} qrDataUrl={qrDataUrl} />
        </div>
      ) : null}
    </section>
  )
}

function PublicField({ item, value, error, onChange }) {
  if (!item || item.visible === false || item.hidden) return null

  if (item.type === 'textarea') {
    return (
      <label className={`public-form__field public-form__field--${item.size || 'full'}`}>
        <span className="public-form__label">
          {item.label}
          {item.required ? <em>*</em> : null}
        </span>
        <textarea
          className={`public-form__control ${error ? 'has-error' : ''}`}
          rows={4}
          placeholder={item.placeholder || ''}
          value={value || ''}
          onChange={(event) => onChange(item, event.target.value)}
        />
        {item.helpText ? <small className="public-form__help">{item.helpText}</small> : null}
        {error ? <small className="public-form__error">{error}</small> : null}
      </label>
    )
  }

  if (item.type === 'select') {
    return (
      <label className={`public-form__field public-form__field--${item.size || 'full'}`}>
        <span className="public-form__label">
          {item.label}
          {item.required ? <em>*</em> : null}
        </span>
        <select
          className={`public-form__control ${error ? 'has-error' : ''}`}
          value={value || ''}
          onChange={(event) => onChange(item, event.target.value)}
        >
          <option value="">{item.placeholder || 'Selecione'}</option>
          {(item.options || []).map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
        {item.helpText ? <small className="public-form__help">{item.helpText}</small> : null}
        {error ? <small className="public-form__error">{error}</small> : null}
      </label>
    )
  }

  if (item.type === 'multiselect') {
    const selectedValues = Array.isArray(value) ? value : []

    return (
      <label className={`public-form__field public-form__field--${item.size || 'full'}`}>
        <span className="public-form__label">
          {item.label}
          {item.required ? <em>*</em> : null}
        </span>
        <select
          multiple
          className={`public-form__control public-form__control--multi ${error ? 'has-error' : ''}`}
          value={selectedValues}
          onChange={(event) => {
            const values = Array.from(event.target.selectedOptions).map((option) => option.value)
            onChange(item, values)
          }}
        >
          {(item.options || []).map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
        {item.helpText ? <small className="public-form__help">{item.helpText}</small> : null}
        {error ? <small className="public-form__error">{error}</small> : null}
      </label>
    )
  }

  if (item.type === 'radio') {
    return (
      <fieldset className={`public-form__field public-form__field--${item.size || 'full'}`}>
        <legend className="public-form__label">
          {item.label}
          {item.required ? <em>*</em> : null}
        </legend>
        <div className="public-form__choices">
          {(item.options || []).map((option) => (
            <label key={option} className="public-form__choice">
              <input
                type="radio"
                name={item.name}
                value={option}
                checked={value === option}
                onChange={(event) => onChange(item, event.target.value)}
              />
              <span>{option}</span>
            </label>
          ))}
        </div>
        {item.helpText ? <small className="public-form__help">{item.helpText}</small> : null}
        {error ? <small className="public-form__error">{error}</small> : null}
      </fieldset>
    )
  }

  if (item.type === 'checkbox') {
    if (checkboxSupportsMultipleOptions(item)) {
      const selectedValues = Array.isArray(value) ? value : []

      return (
        <fieldset className={`public-form__field public-form__field--${item.size || 'full'}`}>
          <legend className="public-form__label">
            {item.label}
            {item.required ? <em>*</em> : null}
          </legend>
          <div className="public-form__choices">
            {(item.options || []).map((option) => (
              <label key={option} className="public-form__choice">
                <input
                  type="checkbox"
                  checked={selectedValues.includes(option)}
                  onChange={(event) => {
                    const nextValues = event.target.checked
                      ? [...selectedValues, option]
                      : selectedValues.filter((entry) => entry !== option)

                    onChange(item, nextValues)
                  }}
                />
                <span>{option}</span>
              </label>
            ))}
          </div>
          {item.helpText ? <small className="public-form__help">{item.helpText}</small> : null}
          {error ? <small className="public-form__error">{error}</small> : null}
        </fieldset>
      )
    }

    return (
      <fieldset className={`public-form__field public-form__field--${item.size || 'full'}`}>
        <legend className="public-form__label">
          {item.label}
          {item.required ? <em>*</em> : null}
        </legend>
        <label className="public-form__choice">
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => onChange(item, event.target.checked)}
          />
          <span>{item.placeholder || item.helpText || 'Confirmo esta informacao'}</span>
        </label>
        {item.helpText ? <small className="public-form__help">{item.helpText}</small> : null}
        {error ? <small className="public-form__error">{error}</small> : null}
      </fieldset>
    )
  }

  if (item.type === 'switch') {
    return (
      <label className={`public-form__field public-form__field--${item.size || 'full'}`}>
        <span className="public-form__label">
          {item.label}
          {item.required ? <em>*</em> : null}
        </span>
        <span className="public-form__switch">
          <span>{item.placeholder || item.helpText || 'Ativar opcao'}</span>
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => onChange(item, event.target.checked)}
          />
        </span>
        {error ? <small className="public-form__error">{error}</small> : null}
      </label>
    )
  }

  if (item.type === 'file' || item.type === 'photo' || item.type === 'signature') {
    return (
      <label className={`public-form__field public-form__field--${item.size || 'full'}`}>
        <span className="public-form__label">
          {item.label}
          {item.required ? <em>*</em> : null}
        </span>
        <input
          type="file"
          accept={item.accept || ''}
          className={`public-form__control public-form__control--file ${error ? 'has-error' : ''}`}
          onChange={(event) => onChange(item, event.target.files)}
        />
        {item.helpText ? <small className="public-form__help">{item.helpText}</small> : null}
        {error ? <small className="public-form__error">{error}</small> : null}
      </label>
    )
  }

  return (
    <label className={`public-form__field public-form__field--${item.size || 'full'}`}>
      <span className="public-form__label">
        {item.label}
        {item.required ? <em>*</em> : null}
      </span>
      <input
        className={`public-form__control ${error ? 'has-error' : ''}`}
        type={isNumericFormField(item) || getDocumentFieldType(item) ? 'text' : resolveInputType(item.type)}
        maxLength={getDocumentFieldType(item) === 'cpf' ? 14 : getDocumentFieldType(item) ? 18 : undefined}
        autoCapitalize={getDocumentFieldType(item) === 'cnpj' ? 'characters' : undefined}
        inputMode={isNumericFormField(item) || getDocumentFieldType(item) === 'cpf' ? 'numeric' : undefined}
        pattern={isNumericFormField(item) ? '[0-9]*' : undefined}
        value={value || ''}
        placeholder={item.placeholder || ''}
        readOnly={item.readOnly}
        onChange={(event) => onChange(
          item,
          getDocumentFieldType(item)
            ? formatDocumentFieldInput(item, event.target.value)
            : isNumericFormField(item) ? sanitizeNumericInput(event.target.value) : event.target.value
        )}
      />
      {item.helpText ? <small className="public-form__help">{item.helpText}</small> : null}
      {error ? <small className="public-form__error">{error}</small> : null}
    </label>
  )
}

function PublicFormStepper({ steps, activeIndex, onChange }) {
  const stepRefs = useRef([])

  useEffect(() => {
    const activeStep = stepRefs.current[activeIndex]
    if (!activeStep) {
      return
    }

    activeStep.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'center'
    })
  }, [activeIndex])

  return (
    <div className="public-stepper" role="tablist" aria-label="Etapas da inscricao">
      {steps.map((step, index) => {
        const isActive = index === activeIndex
        const isComplete = index < activeIndex

        return (
          <button
            key={step.id}
            type="button"
            className={`public-stepper__item ${isActive ? 'is-active' : ''} ${isComplete ? 'is-complete' : ''}`}
            onClick={() => onChange(index)}
            ref={(element) => {
              stepRefs.current[index] = element
            }}
            aria-current={isActive ? 'step' : undefined}
            aria-label={step.title || `Etapa ${index + 1}`}
          >
            <span className="public-stepper__number">{index + 1}</span>
            {index < steps.length - 1 ? <span className="public-stepper__connector" aria-hidden="true" /> : null}
          </button>
        )
      })}
    </div>
  )
}

function PublicStatusBadge({ status }) {
  return (
    <span className={`public-status-badge public-status-badge--${getEventStatusTone(status)}`}>
      {getEventStatusLabel(status)}
    </span>
  )
}

function PublicHeroInfoIcon({ type }) {
  const paths = {
    calendar: (
      <>
        <path d="M7 3v3M17 3v3M4 9h16" />
        <rect x="4" y="5" width="16" height="16" rx="3" />
        <path d="M8 13h3M13 13h3M8 17h3M13 17h3" />
      </>
    ),
    location: (
      <>
        <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    contact: (
      <>
        <path d="M7 4h3l1.5 4-2 1.5a15 15 0 0 0 5 5l1.5-2 4 1.5v3a3 3 0 0 1-3 3A13 13 0 0 1 4 7a3 3 0 0 1 3-3Z" />
      </>
    ),
    organization: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 21a7.5 7.5 0 0 1 15 0M19 8.5h2M20 7.5v2" />
      </>
    )
  }

  return (
    <svg className="public-event-info__icon" viewBox="0 0 24 24" aria-hidden="true">
      {paths[type] || paths.calendar}
    </svg>
  )
}

function EventBanner({ content, title }) {
  const hasImage = Boolean(content.bannerUrl)
  const className = [
    'public-hero-banner',
    content.bannerImageFit === 'contain' ? 'public-hero-banner--contain' : 'public-hero-banner--cover',
    hasImage ? 'has-image' : 'is-fallback'
  ].join(' ')
  const style = {
    '--public-banner-background': content.bannerBackgroundColor || '#071d4d',
    ...(content.bannerHeight ? { '--public-banner-height': `${content.bannerHeight}px` } : {})
  }

  return (
    <div className="public-hero-banner-wrapper">
      <section className={className} style={style} aria-label={title || undefined}>
        {hasImage ? (
          <img
            className="public-hero-banner__image"
            src={content.bannerUrl}
            alt={title || ''}
            style={{ objectPosition: `${content.bannerPositionX || 'center'} ${content.bannerPositionY || 'center'}` }}
          />
        ) : null}
      </section>
    </div>
  )
}

function EventInfoPanel({ sections }) {
  if (!sections.length) return null

  return (
    <aside className="public-event-info" aria-label="Informacoes do evento">
      {sections.map((section) => (
        <div className="public-event-info__section" key={section.key}>
          <PublicHeroInfoIcon type={section.icon} />
          <div className="public-event-info__content">
            <span>{section.label}</span>
            {section.values.map((entry, index) => (
              <div className="public-event-info__value" key={`${section.key}-${index}-${entry.value}`}>
                {entry.label ? <small>{entry.label}</small> : null}
                <strong>{entry.value}</strong>
              </div>
            ))}
          </div>
        </div>
      ))}
    </aside>
  )
}

function EventHeader({
  status,
  logoUrl,
  organizationName,
  organizationTagline,
  title,
  description,
  ctaLabel,
  ctaHref,
  showCta
}) {
  const hasOrganization = Boolean(logoUrl || organizationName || organizationTagline)
  const hasContent = Boolean(status || hasOrganization || title || description || (showCta && ctaLabel))

  if (!hasContent) return null

  return (
    <section className="public-event-introduction public-event-header">
      <div className="public-event-introduction__copy public-event-header__content">
        {status ? <PublicStatusBadge status={status} /> : null}

        {hasOrganization ? (
          <div className={`public-event-header__organization ${logoUrl ? 'has-logo' : 'has-no-logo'}`}>
            {logoUrl ? <img src={logoUrl} alt={organizationName || ''} /> : null}
            {organizationName || organizationTagline ? (
              <div>
                {organizationName ? <strong>{organizationName}</strong> : null}
                {organizationTagline ? <span>{organizationTagline}</span> : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {title ? <h1>{title}</h1> : null}
        {description ? <p>{description}</p> : null}
      </div>

      {showCta && ctaLabel ? (
        <a href={ctaHref} className="public-card__cta">
          {ctaLabel}
        </a>
      ) : null}
    </section>
  )
}

function HeroContent({ header, information }) {
  if (!header && !information) return null

  return (
    <div
      className={[
        'public-hero-content',
        header ? 'has-header' : 'has-no-header',
        information ? 'has-information' : 'has-no-information'
      ].join(' ')}
    >
      {header}
      {information}
    </div>
  )
}

function PublicPageLayout({ layout, banner, header, information, children }) {
  const className = [
    'public-card__body',
    `public-card__body--${layout}`,
    header ? 'has-hero-introduction' : 'has-no-hero-introduction',
    information ? 'has-hero-information' : 'has-no-hero-information'
  ].join(' ')

  if (layout === 'full-banner') {
    return (
      <div className={className}>
        {header}
        <div className="public-layout-main public-layout-main--full-banner">
          {banner}
          {children}
        </div>
        {information}
      </div>
    )
  }

  if (layout === 'corporate') {
    return (
      <div className={className}>
        {header}
        <div className="public-layout-main public-layout-main--corporate">
          {children}
          {banner}
        </div>
        {information}
      </div>
    )
  }

  return (
    <div className={className}>
      {banner}
      <HeroContent header={header} information={information} />
      {children}
    </div>
  )
}

function PublicCancelledSummary({ tenant, event, locale, className = '' }) {
  const detailItems = buildCancelledDetails(tenant, event, locale)

  return (
    <div className={`public-cancelled-summary ${className}`.trim()}>
      <div className="public-cancelled-summary__intro">
        <span className="public-panel__kicker public-panel__kicker--danger">Comunicado oficial</span>
        <strong>Este evento nao esta mais recebendo inscricoes.</strong>
        <p>O evento "{event?.name || 'Nome do evento'}" foi cancelado pela organizacao responsavel.</p>
      </div>

      <div className="public-cancelled-summary__grid">
        {detailItems.map((detail) => (
          <div key={detail.label} className="public-cancelled-summary__item">
            <span>{detail.label}</span>
            <strong>{detail.value}</strong>
          </div>
        ))}
      </div>
    </div>
  )
}

function PublicCancelledModal({ isOpen, tenant, event, locale, onClose }) {
  if (!isOpen || !event) {
    return null
  }

  return (
    <div className="public-modal" role="presentation" onClick={onClose}>
      <div
        className="public-modal__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="public-cancelled-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="public-modal__header">
          <div className="public-modal__copy">
            <span className="public-panel__kicker public-panel__kicker--danger">Status do evento</span>
            <h2 id="public-cancelled-title">Evento cancelado</h2>
            <p>Este evento foi cancelado pela organizacao.</p>
          </div>

          <button type="button" className="public-modal__close" onClick={onClose} aria-label="Fechar aviso de cancelamento">
            x
          </button>
        </div>

        <PublicCancelledSummary tenant={tenant} event={event} locale={locale} />

        <div className="public-modal__footer">
          <button type="button" className="public-form__action" onClick={onClose}>
            Entendi
          </button>
        </div>
      </div>
    </div>
  )
}

function PublicPromotionalSidebar({ promotional }) {
  const ads = Array.isArray(promotional?.ads) ? promotional.ads : []
  const sponsors = Array.isArray(promotional?.sponsors) ? promotional.sponsors : []
  const shouldShowAds = hasVisiblePromotionalAds(promotional)
  const shouldShowSponsors = hasVisiblePromotionalSponsors(promotional)
  const rotationSeconds = resolvePromotionalRotationSeconds(promotional)
  const [activeAdIndex, setActiveAdIndex] = useState(0)

  useEffect(() => {
    setActiveAdIndex(0)
  }, [ads.length])

  useEffect(() => {
    if (!shouldShowAds || ads.length <= 1 || promotional?.adLayout !== 'sidebar_single') {
      return undefined
    }

    const intervalId = window.setInterval(() => {
      setActiveAdIndex((current) => (current + 1) % ads.length)
    }, rotationSeconds * 1000)

    return () => window.clearInterval(intervalId)
  }, [ads.length, promotional?.adLayout, rotationSeconds, shouldShowAds])

  if (!shouldShowAds && !shouldShowSponsors) {
    return null
  }

  const activeAds = shouldShowAds
    ? (
        promotional?.adLayout === 'sidebar_single'
          ? ads.slice(activeAdIndex, activeAdIndex + 1)
          : ads
      )
    : []

  return (
    <aside
      className="public-promotional-sidebar"
      style={{
        '--public-promo-width': `${promotional.sidebarWidth || DEFAULT_PROMOTIONAL_WIDTH}px`,
        '--public-promo-height': `${promotional.sidebarHeight || DEFAULT_PROMOTIONAL_HEIGHT}px`
      }}
    >
      {shouldShowAds ? (
        <section className="public-promotional-sidebar__section">
          <div className="public-promotional-sidebar__section-head">
            <span>Anuncios</span>
            {ads.length > 1 && promotional?.adLayout === 'sidebar_single' ? (
              <small>Rotacao a cada {rotationSeconds} segundos</small>
            ) : null}
          </div>

          <div className="public-promotional-sidebar__list">
            {activeAds.map((ad, index) => {
              const content = (
                <>
                  <div className="public-promotional-ad__frame">
                    <img
                      src={ad.imageUrl}
                      alt={ad.altText || ad.title || `Anuncio ${index + 1}`}
                      style={{ objectFit: ad.imageFit || 'cover' }}
                    />
                  </div>
                  <div className="public-promotional-sidebar__copy">
                    <strong>{ad.title || `Anuncio ${index + 1}`}</strong>
                    <span>{ad.altText || 'Espaco promocional do evento'}</span>
                  </div>
                </>
              )

              if (ad.targetUrl) {
                return (
                  <a
                    key={ad.id || `ad-${index}`}
                    className="public-promotional-ad"
                    href={ad.targetUrl}
                    target={ad.openInNewTab === false ? '_self' : '_blank'}
                    rel="noreferrer"
                  >
                    {content}
                  </a>
                )
              }

              return (
                <div key={ad.id || `ad-${index}`} className="public-promotional-ad">
                  {content}
                </div>
              )
            })}
          </div>

          {ads.length > 1 && promotional?.adLayout === 'sidebar_single' ? (
            <div className="public-promotional-sidebar__pagination" aria-label="Indicadores dos anuncios">
              {ads.map((ad, index) => (
                <button
                  key={ad.id || `ad-dot-${index}`}
                  type="button"
                  className={`public-promotional-sidebar__dot ${index === activeAdIndex ? 'is-active' : ''}`}
                  onClick={() => setActiveAdIndex(index)}
                  aria-label={`Exibir anuncio ${index + 1}`}
                />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {shouldShowSponsors ? (
        <section className="public-promotional-sidebar__section">
          <div className="public-promotional-sidebar__section-head">
            <span>Patrocinadores</span>
            <small>{sponsors.length} marca(s)</small>
          </div>

          <div className="public-promotional-sidebar__sponsors">
            {sponsors.map((sponsor, index) => {
              const content = (
                <>
                  <img src={sponsor.logoUrl} alt={sponsor.name || `Patrocinador ${index + 1}`} />
                  <div className="public-promotional-sidebar__copy">
                    <strong>{sponsor.name || `Patrocinador ${index + 1}`}</strong>
                    <span>{sponsor.tier || 'Apoiando este evento'}</span>
                  </div>
                </>
              )

              if (sponsor.targetUrl) {
                return (
                  <a
                    key={sponsor.id || `sponsor-rail-${index}`}
                    className="public-promotional-sponsor"
                    href={sponsor.targetUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {content}
                  </a>
                )
              }

              return (
                <div key={sponsor.id || `sponsor-rail-${index}`} className="public-promotional-sponsor">
                  {content}
                </div>
              )
            })}
          </div>
        </section>
      ) : null}
    </aside>
  )
}


function PublicUpcomingEventsSection({ events = [], selectedEventId, onSelect, locale }) {
  if (events.length <= 1) {
    return null
  }

  return (
    <section className="public-events-showcase">
      <div className="public-events-showcase__head">
        <div>
          <span className="public-panel__kicker">Proximos eventos</span>
          <h2>Proximos eventos disponiveis</h2>
        </div>
        <p>Escolha outro evento para atualizar o banner, o formulario e toda a experiencia publica sem recarregar a pagina.</p>
      </div>

      <div className="public-events-showcase__grid">
        {events.map((event) => {
          const isActive = event.id === selectedEventId
          const actionLabel = isActive
            ? 'Evento atual'
            : event.status === 'cancelled'
              ? 'Ver comunicado'
              : 'Inscrever'

          return (
            <button
              key={event.id}
              type="button"
              className={`public-event-card ${isActive ? 'is-active' : ''}`}
              onClick={() => onSelect(event.id)}
            >
              <div className="public-event-card__topline">
                <strong>{event.name}</strong>
                <PublicStatusBadge status={event.status} />
              </div>

              <span className="public-event-card__date">
                {formatEventRange(event, locale)}
              </span>

              <p>{buildEventListDescription(event)}</p>

              <span className="public-event-card__action">
                {actionLabel}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default function App({ initialData }) {
  const tenant = initialData?.tenant || null
  const events = useMemo(
    () => sortEventsForPublicList(Array.isArray(initialData?.events) ? initialData.events : []),
    [initialData?.events]
  )
  const requestedEventId = useMemo(
    () => initialData?.requestedEventId || resolveRequestedEventId(),
    [initialData?.requestedEventId]
  )
  const requestedTenant = tenant?.slug || initialData?.tenantSlug || ''
  const [selectedEventId, setSelectedEventId] = useState(() => resolveSelectedEvent(events, requestedEventId)?.id || '')
  const [eventSearch] = useState('')
  const [formData, setFormData] = useState({})
  const [errors, setErrors] = useState({})
  const [stepIndex, setStepIndex] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [isCancelledModalOpen, setIsCancelledModalOpen] = useState(false)
  const [completedRegistration, setCompletedRegistration] = useState(null)
  const [status, setStatus] = useState(() => ({
    type: initialData?.error ? 'error' : '',
    message: initialData?.error || ''
  }))

  const selectedEvent = useMemo(
    () => events.find((event) => event.id === selectedEventId) || events[0] || null,
    [events, selectedEventId]
  )
  const eventSettings = useMemo(() => resolveEventSettings(tenant, selectedEvent), [tenant, selectedEvent])
  const pageContent = useMemo(() => resolvePageContent(eventSettings, selectedEvent), [eventSettings, selectedEvent])
  const activeForm = useMemo(() => resolveActiveForm(eventSettings, selectedEvent), [eventSettings, selectedEvent])
  const steps = useMemo(() => buildFormSteps(activeForm.items), [activeForm.items])
  const showStepper = steps.length > 1

  const activeItems = useMemo(() => {
    if (!showStepper) return activeForm.items
    return (steps[stepIndex]?.items || []).filter((item) => item.type !== 'section')
  }, [activeForm.items, showStepper, stepIndex, steps])

  const visibleItems = useMemo(
    () => activeForm.items.filter((item) => !isStructuralField(item.type) && item.visible !== false && !item.hidden),
    [activeForm.items]
  )

  const branding = eventSettings?.brandingSettings || {}
  const companyName = branding.companyName || tenant?.name || 'Empresa Teste'
  const organizationName = branding.companyName || tenant?.name || ''
  const organizationTagline = branding.tagline || ''
  const logoUrl = sanitizeAssetUrl(eventSettings?.logoUrl || '')
  const footerText = eventSettings?.footerText || ''
  const locale = eventSettings?.locale || tenant?.settings?.locale || 'pt-BR'
  const hasConfiguredFields = activeForm.items.length > 0
  const currentStep = showStepper ? steps[stepIndex] || null : null
  const heroTitle = pageContent.eventTitle || selectedEvent?.name || ''
  const heroDescription = pageContent.eventDescription || selectedEvent?.description || ''
  const formLeadDescription = pageContent.formDescription || 'Use o formulario para registrar o participante.'
  const footerCopy = footerText || 'Rodape institucional da pagina publica de credenciamento.'
  const promotional = pageContent.promotional || { displayType: 'none', ads: [], sponsors: [] }
  const hasPromotionalAds = hasVisiblePromotionalAds(promotional)
  const hasPromotionalSponsors = hasVisiblePromotionalSponsors(promotional)
  const combinedPromotionalMode = resolvePromotionalDisplayType(promotional) === 'both'
  const sponsorPosition = promotional.sponsorPosition || (promotional.sidebarPosition === 'left' ? 'right' : 'left')
  const showAdLeftRail = hasPromotionalAds && promotional.sidebarPosition === 'left'
  const showAdRightRail = hasPromotionalAds && promotional.sidebarPosition !== 'left'
  const showSponsorLeftRail = combinedPromotionalMode && hasPromotionalSponsors && sponsorPosition === 'left'
  const showSponsorRightRail = combinedPromotionalMode && hasPromotionalSponsors && sponsorPosition !== 'left'
  const showSponsorOnlyLeftRail = !combinedPromotionalMode && hasPromotionalSponsors && promotional.sidebarPosition === 'left'
  const showSponsorOnlyRightRail = !combinedPromotionalMode && hasPromotionalSponsors && promotional.sidebarPosition !== 'left'
  const showLeftRail = showAdLeftRail || showSponsorLeftRail || showSponsorOnlyLeftRail
  const showRightRail = showAdRightRail || showSponsorRightRail || showSponsorOnlyRightRail
  const hasPromotionalRail = showLeftRail || showRightRail
  const isCancelledEvent = selectedEvent?.status === 'cancelled'
  const showHeroCta = pageContent.heroLayout === 'full-banner' && Boolean(isCancelledEvent || pageContent.ctaLabel)
  const heroCtaLabel = isCancelledEvent ? 'Ver comunicado' : pageContent.ctaLabel
  const hasHeroIntroduction = Boolean(
    heroTitle ||
    heroDescription ||
    selectedEvent?.status ||
    logoUrl ||
    organizationName ||
    organizationTagline ||
    (showHeroCta && heroCtaLabel)
  )
  const companyContact = resolveCompanyContact(tenant, selectedEvent)
  const heroInformationSections = useMemo(
    () => buildHeroInformationSections(tenant, selectedEvent, locale, organizationName),
    [locale, organizationName, selectedEvent, tenant]
  )
  const filteredEvents = useMemo(() => {
    const normalizedQuery = normalizeSearchText(eventSearch)

    if (!normalizedQuery) {
      return events
    }

    const selectedItems = selectedEvent ? [selectedEvent] : []
    const matchedItems = events.filter((event) => buildEventSearchText(event, locale).includes(normalizedQuery))

    return [...selectedItems, ...matchedItems].filter(
      (event, index, collection) => collection.findIndex((entry) => entry.id === event.id) === index
    )
  }, [eventSearch, events, locale, selectedEvent])
  const shellStyle = useMemo(() => buildPublicShellStyle(pageContent), [pageContent])
  const shellLayoutStyle = hasPromotionalRail
    ? { '--public-rail-width': `${promotional.sidebarWidth}px` }
    : undefined

  useEffect(() => {
    applyEventIdentity({
      ...eventSettings,
      faviconUrl: eventSettings?.faviconUrl || tenant?.settings?.faviconUrl || ''
    })
  }, [eventSettings, tenant?.settings?.faviconUrl])

  useEffect(() => {
    setFormData({})
    setErrors({})
    setStepIndex(0)
    setCompletedRegistration(null)
    setStatus((current) => (current.type === 'success' ? { type: '', message: '' } : current))
  }, [selectedEventId, activeForm.id])

  useEffect(() => {
    const url = new URL(window.location.href)
    const hasPathToken = window.location.pathname.split('/').filter(Boolean).length > 0

    if (hasPathToken) {
      return
    }

    if (requestedTenant) {
      url.searchParams.set('tenant', requestedTenant)
    }

    if (selectedEvent?.id) {
      url.searchParams.set('event', selectedEvent.id)
    } else {
      url.searchParams.delete('event')
    }

    window.history.replaceState({}, '', url)
  }, [requestedTenant, selectedEvent?.id])

  useEffect(() => {
    const pageTitle = pageContent.eventTitle || selectedEvent?.name || 'Credenciamento'
    document.title = `${pageTitle} | ${companyName}`
  }, [companyName, pageContent.eventTitle, selectedEvent?.name])

  useEffect(() => {
    if (selectedEvent?.status === 'cancelled') {
      setIsCancelledModalOpen(true)
      return
    }

    setIsCancelledModalOpen(false)
  }, [selectedEvent?.id, selectedEvent?.status])

  function handleEventSelection(nextEventId) {
    setSelectedEventId(nextEventId)
  }

  function handleStartNewRegistration() {
    setCompletedRegistration(null)
    setFormData({})
    setErrors({})
    setStepIndex(0)
    setStatus({ type: '', message: '' })
  }

  function handleFieldChange(item, nextValue) {
    const safeValue = getDocumentFieldType(item) && typeof nextValue === 'string'
      ? formatDocumentFieldInput(item, nextValue)
      : isNumericFormField(item) && typeof nextValue === 'string'
        ? sanitizeNumericInput(nextValue)
        : nextValue

    setFormData((current) => ({
      ...current,
      [item.name]: safeValue
    }))

    setErrors((current) => {
      if (!current[item.name]) return current
      const nextErrors = { ...current }
      delete nextErrors[item.name]
      return nextErrors
    })

    if (status.type === 'error') {
      setStatus({ type: '', message: '' })
    }
  }

  function handleStepForward() {
    const nextErrors = collectValidationErrors(activeItems, formData)

    if (Object.keys(nextErrors).length) {
      setErrors((current) => ({
        ...current,
        ...nextErrors
      }))
      return
    }

    setStepIndex((current) => Math.min(current + 1, steps.length - 1))
  }

  function goToStepContainingError(validationErrors) {
    if (!showStepper) return

    const fieldNames = Object.keys(validationErrors)
    if (!fieldNames.length) return

    const nextStepIndex = steps.findIndex((step) => {
      return step.items.some((item) => fieldNames.includes(item.name))
    })

    if (nextStepIndex >= 0) {
      setStepIndex(nextStepIndex)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()

    const nextErrors = collectValidationErrors(visibleItems, formData)
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      setStatus({
        type: 'error',
        message: 'Revise os campos obrigatorios antes de concluir a inscricao.'
      })
      goToStepContainingError(nextErrors)
      return
    }

    if (!selectedEvent?.id || !activeForm.id) {
      setStatus({
        type: 'warning',
        message: 'Este evento ainda nao possui um formulario publicado na API. A identidade visual ja esta sincronizada, mas a inscricao ainda nao pode ser enviada.'
      })
      return
    }

    setSubmitting(true)
    setStatus({ type: '', message: '' })

    try {
      const requestPath = requestedTenant
        ? `/api/v1/public/inscrever?tenant=${encodeURIComponent(requestedTenant)}`
        : '/api/v1/public/inscrever'
      const response = await fetch(buildApiUrl(requestPath), {
        method: 'POST',
        headers: {
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          eventId: selectedEvent.id,
          formId: activeForm.id,
          data: preparePayloadData(formData)
        })
      })

      const body = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(body?.message || 'Nao foi possivel concluir a inscricao.')
      }

      setFormData({})
      setErrors({})
      setStepIndex(0)
      setCompletedRegistration(body?.data || null)
      setStatus({ type: '', message: '' })
    } catch (error) {
      setStatus({
        type: 'error',
        message: error.message || 'Nao foi possivel concluir a inscricao.'
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="public-shell" style={shellStyle}>
      <div
        className={[
          'public-shell__layout',
          showLeftRail ? 'has-left-rail' : '',
          showRightRail ? 'has-right-rail' : '',
        ].filter(Boolean).join(' ')}
        style={shellLayoutStyle}
      >
        {showAdLeftRail ? <PublicPromotionalSidebar promotional={{ ...promotional, displayType: 'ads', sponsors: [] }} /> : null}
        {showSponsorLeftRail || showSponsorOnlyLeftRail ? <PublicPromotionalSidebar promotional={{ ...promotional, displayType: 'sponsors', ads: [] }} /> : null}

        <div className="public-content-stack">
          <main className="public-card">
            <PublicPageLayout
              layout={pageContent.heroLayout}
              banner={<EventBanner content={pageContent} title={heroTitle} />}
              header={hasHeroIntroduction ? (
                <EventHeader
                  status={selectedEvent?.status}
                  logoUrl={logoUrl}
                  organizationName={organizationName}
                  organizationTagline={organizationTagline}
                  title={heroTitle}
                  description={heroDescription}
                  ctaLabel={heroCtaLabel}
                  ctaHref={isCancelledEvent ? '#status-evento' : '#inscricao'}
                  showCta={showHeroCta}
                />
              ) : null}
              information={heroInformationSections.length ? (
                <EventInfoPanel sections={heroInformationSections} />
              ) : null}
            >

              <section className="public-form-panel" id={isCancelledEvent ? 'status-evento' : 'inscricao'}>
                <div className="public-form-panel__head">
                  <span className="public-panel__kicker">Inscricao publica</span>
                  <div className="public-form-panel__title">
                    <h2>{pageContent.formTitle || 'Complete seus dados'}</h2>
                    {selectedEvent?.status ? <PublicStatusBadge status={selectedEvent.status} /> : null}
                  </div>
                  <p>{formLeadDescription}</p>
                </div>

                {status.message ? (
                  <div className={`public-feedback public-feedback--${status.type || 'info'}`}>
                    {status.message}
                  </div>
                ) : null}

                {!isCancelledEvent && !activeForm.id && activeForm.items.length ? (
                  <div className="public-feedback public-feedback--warning">
                    Este evento ainda nao esta pronto para receber inscricoes, mas a identidade visual ja foi sincronizada.
                  </div>
                ) : null}

                {isCancelledEvent ? (
                  <>
                    <div className="public-feedback public-feedback--error">
                      As inscricoes para este evento estao bloqueadas por cancelamento.
                    </div>
                    <PublicCancelledSummary
                      tenant={tenant}
                      event={selectedEvent}
                      locale={locale}
                      className="public-cancelled-summary--inline"
                    />
                  </>
                ) : completedRegistration ? (
                  <PublicRegistrationSuccess
                    companyName={companyName}
                    companyContact={companyContact}
                    event={selectedEvent}
                    eventName={completedRegistration.eventName || selectedEvent?.name || pageContent.eventTitle}
                    participantName={completedRegistration.participantName}
                    registration={completedRegistration}
                    secureCode={completedRegistration.secureCode}
                    checkinToken={completedRegistration.checkinToken}
                    documentMissingWarning={completedRegistration.documentMissingWarning}
                    onNewRegistration={handleStartNewRegistration}
                  />
                ) : !hasConfiguredFields ? (
                  <div className="public-empty-state">
                    <strong>O formulario deste evento ainda nao foi configurado.</strong>
                    <p>Assim que os campos forem publicados, eles aparecerao aqui automaticamente para o participante.</p>
                  </div>
                ) : (
                  <form className="public-form" onSubmit={handleSubmit}>
                    {showStepper ? (
                      <PublicFormStepper steps={steps} activeIndex={stepIndex} onChange={setStepIndex} />
                    ) : null}

                    {showStepper ? (
                      <div className="public-form__stage">
                        <span>Etapa atual</span>
                        <strong>{currentStep?.title || `Etapa ${stepIndex + 1}`}</strong>
                        {currentStep?.description ? <p>{currentStep.description}</p> : null}
                      </div>
                    ) : null}

                    <div className="public-form__grid">
                      {activeItems.map((item) => {
                        if (isStructuralField(item.type)) {
                          if (item.type === 'separator') {
                            return <div key={item.id} className="public-form__separator" />
                          }

                          if (item.type === 'title') {
                            return (
                              <div key={item.id} className="public-form__section public-form__section--title">
                                <strong>{item.content || item.title}</strong>
                              </div>
                            )
                          }

                          if (item.type === 'subtitle') {
                            return <p key={item.id} className="public-form__subtitle">{item.content || item.title}</p>
                          }

                          return (
                            <div key={item.id} className="public-form__section">
                              <strong>{item.content || item.title}</strong>
                              {item.subtitle ? <span>{item.subtitle}</span> : null}
                            </div>
                          )
                        }

                        return (
                          <PublicField
                            key={item.id}
                            item={item}
                            value={formData[item.name]}
                            error={errors[item.name]}
                            onChange={handleFieldChange}
                          />
                        )
                      })}
                    </div>

                    <div className="public-form__footer">
                      <span className="public-form__progress">
                        {showStepper ? `Etapa ${stepIndex + 1} de ${steps.length}` : `${visibleItems.length} campos prontos para preenchimento`}
                      </span>

                      <div className="public-form__actions">
                        {showStepper ? (
                          <button
                            type="button"
                            className="public-form__action public-form__action--ghost"
                            onClick={() => setStepIndex((current) => Math.max(current - 1, 0))}
                            disabled={stepIndex === 0 || submitting}
                          >
                            Voltar
                          </button>
                        ) : null}

                        {showStepper && stepIndex < steps.length - 1 ? (
                          <button
                            type="button"
                            className="public-form__action"
                            onClick={handleStepForward}
                            disabled={submitting}
                          >
                            Proximo
                          </button>
                        ) : (
                          <button type="submit" className="public-form__action" disabled={submitting}>
                            {submitting ? 'Enviando...' : 'Enviar inscricao'}
                          </button>
                        )}
                      </div>
                    </div>
                  </form>
                )}
              </section>
            </PublicPageLayout>

            <footer className="public-card__footer">
              <span>{footerCopy}</span>
            </footer>
          </main>

          <PublicUpcomingEventsSection
            events={filteredEvents}
            selectedEventId={selectedEvent?.id}
            onSelect={handleEventSelection}
            locale={locale}
          />
        </div>

        {showSponsorRightRail || showSponsorOnlyRightRail ? <PublicPromotionalSidebar promotional={{ ...promotional, displayType: 'sponsors', ads: [] }} /> : null}
        {showAdRightRail ? <PublicPromotionalSidebar promotional={{ ...promotional, displayType: 'ads', sponsors: [] }} /> : null}
      </div>

      <PublicCancelledModal
        isOpen={isCancelledModalOpen}
        tenant={tenant}
        event={selectedEvent}
        locale={locale}
        onClose={() => setIsCancelledModalOpen(false)}
      />
    </div>
  )
}
