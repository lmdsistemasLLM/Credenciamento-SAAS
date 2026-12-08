import React, { useEffect, useMemo, useRef, useState } from 'react'
import Layout from '../../components/Layout'
import {
  Badge,
  Button,
  Card,
  ColorPicker,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Textarea,
  Upload,
  useToast
} from '../../components/ui'
import { authorizedJsonFetch, isSessionExpiredResponse } from '../../services/adminSession'
import { buildTotemPublicUrl } from '../../services/publicUrlBuilder'
import { useTheme } from '../../design/ThemeProvider'
import { useEventContext } from '../../context/EventContext'
import { sanitizeAssetUrl } from '../../utils/assetUrl'
import {
  DEFAULT_BACKGROUND,
  DEFAULT_LOGO_BACKGROUND,
  DEFAULT_OVERLAY_OPACITY,
  DEFAULT_PRIMARY,
  DEFAULT_SCANNER,
  DEFAULT_SECONDARY,
  DEFAULT_STATUS,
  DEFAULT_TEXT,
  normalizeIdentificationMode,
  normalizeTotemSettings
} from '../../../../shared/totem/normalizeTotemSettings'
import LabelPreviewCard from './LabelCanvas'
import {
  getLocalHelperStatus,
  isLocalPrintInProgress,
  listLocalPrinters,
  printLocalJob,
  requestLocalHelperAccess,
  resetLocalHelperAccess,
  testLocalPrinter
} from '../../../../shared/printing/localPrintHelper'
import { detectPrinterLanguage } from '../../../../shared/printing/detectPrinterLanguage'
import CredIcon from '../Credenciamento/CredIcon'
import '../Credenciamento/credenciamento-shell.css'
import './totem-page.css'
import './totem-dark.css'

const PRINTER_CONNECTION_OPTIONS = [
  { value: 'windows', label: 'Impressora instalada no Windows' },
  { value: 'windows-share', label: 'Impressora compartilhada no Windows' },
  { value: 'ip', label: 'Impressora de rede por IP' }
]

const PRINTER_LANGUAGE_OPTIONS = [
  { value: 'TSPL', label: 'TSPL' },
  { value: 'ZPL', label: 'ZPL' },
  { value: 'EPL', label: 'EPL' },
  { value: 'ESC/POS', label: 'ESC/POS' },
  { value: 'DRIVER', label: 'Qualquer impressora (pelo Windows)' }
]

// Tamanho da etiqueta (mm) escolhido na aba Etiqueta. Fora da faixa, volta para 100 x 40.
function resolveLabelSize(config = {}) {
  const width = Number(config?.labelWidth)
  const height = Number(config?.labelHeight)
  return {
    labelWidth: Number.isFinite(width) && width >= 20 && width <= 220 ? Math.round(width * 10) / 10 : 100,
    labelHeight: Number.isFinite(height) && height >= 15 && height <= 300 ? Math.round(height * 10) / 10 : 40
  }
}

const FIXED_PRINTER_PROFILE = Object.freeze({
  transportMode: 'raw',
  timeoutMs: 5000,
  labelWidth: 100,
  labelHeight: 40,
  gapMm: 3,
  dpi: 203,
  copies: 1,
  speed: 'normal',
  density: 8,
  offsetHorizontal: 0,
  offsetVertical: 0,
  marginTop: 2,
  marginBottom: 2,
  marginLeft: 2,
  marginRight: 2,
  orientation: 'landscape'
})

const SCANNER_STYLE_OPTIONS = [
  { value: 'outline', label: 'Outline' },
  { value: 'neon', label: 'Neon' },
  { value: 'minimal', label: 'Minimalista' }
]


const LEGACY_ADMIN_TEXT_FIXES = {
  'Scanner fisico ativo': 'Scanner físico ativo',
  'Digite CPF, CNPJ, telefone ou codigo': 'Digite CPF, CNPJ, telefone ou código',
  'Participante ja realizou entrada.': 'Participante já realizou entrada.',
  'QR Code nao encontrado.': 'QR Code não encontrado.'
}

const TOTEM_THEME_PRESETS = [
  { id: 'azul', label: 'Azul noite', colors: { primaryColor: '#1E6FFF', secondaryColor: '#0F172A', backgroundColor: '#081120', buttonColor: '#1E6FFF', textColor: '#F8FAFC', headerColor: '#0F172A', scannerColor: '#93C5FD', onlineStatusColor: '#22C55E', searchInputBackgroundColor: '#F8FAFC', searchInputTextColor: '#0F172A', keypadKeyColor: '#F8FAFC', keypadKeyTextColor: '#0F172A', keypadActionColor: '#2563EB' } },
  { id: 'verde', label: 'Verde', colors: { primaryColor: '#10B981', secondaryColor: '#052E2B', backgroundColor: '#03201C', buttonColor: '#10B981', textColor: '#F0FDF4', headerColor: '#052E2B', scannerColor: '#6EE7B7', onlineStatusColor: '#22C55E', searchInputBackgroundColor: '#F0FDF4', searchInputTextColor: '#052E2B', keypadKeyColor: '#F0FDF4', keypadKeyTextColor: '#052E2B', keypadActionColor: '#059669' } },
  { id: 'roxo', label: 'Roxo', colors: { primaryColor: '#8B5CF6', secondaryColor: '#1E1B4B', backgroundColor: '#120F2E', buttonColor: '#8B5CF6', textColor: '#F5F3FF', headerColor: '#1E1B4B', scannerColor: '#C4B5FD', onlineStatusColor: '#22C55E', searchInputBackgroundColor: '#F5F3FF', searchInputTextColor: '#1E1B4B', keypadKeyColor: '#F5F3FF', keypadKeyTextColor: '#1E1B4B', keypadActionColor: '#7C3AED' } },
  { id: 'laranja', label: 'Laranja', colors: { primaryColor: '#F97316', secondaryColor: '#1C1917', backgroundColor: '#140F0B', buttonColor: '#F97316', textColor: '#FFF7ED', headerColor: '#1C1917', scannerColor: '#FDBA74', onlineStatusColor: '#22C55E', searchInputBackgroundColor: '#FFF7ED', searchInputTextColor: '#1C1917', keypadKeyColor: '#FFF7ED', keypadKeyTextColor: '#1C1917', keypadActionColor: '#EA580C' } },
  { id: 'vermelho', label: 'Vermelho', colors: { primaryColor: '#EF4444', secondaryColor: '#1F1315', backgroundColor: '#150B0D', buttonColor: '#EF4444', textColor: '#FEF2F2', headerColor: '#1F1315', scannerColor: '#FCA5A5', onlineStatusColor: '#22C55E', searchInputBackgroundColor: '#FEF2F2', searchInputTextColor: '#1F1315', keypadKeyColor: '#FEF2F2', keypadKeyTextColor: '#1F1315', keypadActionColor: '#DC2626' } },
  { id: 'grafite', label: 'Grafite', colors: { primaryColor: '#E2E8F0', secondaryColor: '#18181B', backgroundColor: '#0A0A0B', buttonColor: '#F8FAFC', textColor: '#F8FAFC', headerColor: '#18181B', scannerColor: '#CBD5E1', onlineStatusColor: '#22C55E', searchInputBackgroundColor: '#F8FAFC', searchInputTextColor: '#18181B', keypadKeyColor: '#F4F4F5', keypadKeyTextColor: '#18181B', keypadActionColor: '#3F3F46' } }
]

const IDENTIFICATION_MODE_OPTIONS = [
  { value: 'HYBRID', label: 'QR Code ou digitando', short: 'Os dois', description: 'O participante aproxima o QR Code ou digita um número, como o CPF. Mais flexível.', icon: 'combo', recommended: true },
  { value: 'SCANNER', label: 'Só QR Code', short: 'Só QR Code', description: 'Mais rápido. Precisa de um leitor de QR Code ligado ao computador do Totem.', icon: 'scan' },
  { value: 'SEARCH', label: 'Só digitando', short: 'Só digitando', description: 'Não precisa de leitor. O participante digita um número na tela.', icon: 'keypad' }
]

const HEADER_STYLE_OPTIONS = [
  {
    value: 'minimal',
    label: 'Minimalista',
    description: 'Logo compacta, nome da empresa e nome do evento.'
  },
  {
    value: 'logo-highlight',
    label: 'Logo em destaque',
    description: 'Centraliza a logo, amplia a marca e oculta os nomes.'
  }
]

const HEADER_LOGO_SIZE_OPTIONS = [
  { value: 'small', label: 'Pequena', description: 'Cabeçalho mais compacto' },
  { value: 'medium', label: 'Média', description: 'Boa presença sem ocupar muito espaço' },
  { value: 'large', label: 'Grande', description: 'Marca em forte destaque' },
  { value: 'xlarge', label: 'Extra grande', description: 'Máximo destaque no topo' }
]

const NUMERIC_SEARCH_FIELD_TYPES = new Set([
  'number',
  'numeric',
  'integer',
  'phone',
  'tel',
  'telephone',
  'cpf',
  'cnpj',
  'document',
  'documento'
])

function normalizeSearchHint(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

function isNumericSearchField(field) {
  if (typeof field?.numericOnly === 'boolean') {
    return field.numericOnly
  }

  const dataType = normalizeSearchHint(field?.dataType)
  if (NUMERIC_SEARCH_FIELD_TYPES.has(dataType)) {
    return true
  }

  const hint = normalizeSearchHint(`${field?.key || ''} ${field?.label || ''}`)
  return /(cpf|cnpj|telefone|celular|whatsapp|phone|documento|document|codigo|numero|matricula|inscricao|registro)/.test(hint)
}

function getSearchFieldValue(field) {
  if (!field) return ''
  return field.fieldId ? `id:${field.fieldId}` : `key:${field.key || ''}`
}

const LABEL_SIZE_PRESETS = [
  { id: '100x40', width: 100, height: 40, hint: 'mais comum' },
  { id: '100x50', width: 100, height: 50 },
  { id: '100x30', width: 100, height: 30 },
  { id: '90x30', width: 90, height: 30 },
  { id: '60x40', width: 60, height: 40 },
  { id: '50x30', width: 50, height: 30 }
]

const LABEL_TEMPLATES = [
  { id: 'destaque', label: 'Nome em destaque', description: 'Logo, evento, nome grande e empresa.', header: true, qr: false },
  { id: 'completa', label: 'Completa', description: 'Nome, empresa e contato, com QR Code do WhatsApp.', header: true, qr: true },
  { id: 'nome', label: 'Só o nome', description: 'Nome bem grande, sem cabeçalho.', header: false, qr: false }
]

const EMPTY_EDITOR_LAYOUT = Object.freeze({ version: 1, enabled: false, safeMarginMm: 2, snapMm: 1, elements: [] })

function findLabelFieldByPattern(fields, pattern) {
  return (Array.isArray(fields) ? fields : []).find((field) => pattern.test(`${field.key || ''} ${field.label || ''}`)) || null
}

const TOTEM_EDITOR_SECTIONS = [
  {
    key: 'identification',
    icon: 'scan',
    hint: 'QR Code ou digitação',
    step: '01',
    label: 'Identificação',
    description: 'Defina primeiro como o participante será localizado: Scanner, Busca ou Híbrido.'
  },
  {
    key: 'experience',
    icon: 'message',
    hint: 'Textos e mensagens',
    step: '02',
    label: 'Experiência',
    description: 'Textos, mensagens e comportamento visual percebido pelo participante.'
  },
  {
    key: 'appearance',
    icon: 'palette',
    hint: 'Marca e cores',
    step: '03',
    label: 'Aparência',
    description: 'Marca, imagens, cores e identidade visual do Totem.'
  },
  {
    key: 'label',
    icon: 'tag',
    hint: 'O que é impresso',
    step: '04',
    label: 'Etiqueta',
    description: 'Conteúdo impresso, QR Code e campos selecionados.'
  },
  {
    key: 'printer',
    icon: 'printer',
    hint: 'Robô e testes',
    step: '05',
    label: 'Impressora',
    description: 'Helper local, conexão, testes e diagnóstico operacional.'
  }
]

function createDefaultSettings(event = null, tenant = null, theme = null) {
  const primary = theme?.primary || DEFAULT_PRIMARY
  const companyDisplayName = tenant?.settings?.brandingSettings?.companyName || tenant?.name || 'Empresa Teste'

  return {
    layoutJson: {
      logoUrl: '',
      faviconUrl: tenant?.settings?.faviconUrl || '',
      bannerUrl: '',
      backgroundImageUrl: '',
      primaryColor: primary,
      secondaryColor: DEFAULT_SECONDARY,
      backgroundColor: DEFAULT_BACKGROUND,
      buttonColor: primary,
      textColor: DEFAULT_TEXT,
      headerColor: DEFAULT_SECONDARY,
      scannerColor: DEFAULT_SCANNER,
      scannerFrameColor: DEFAULT_SCANNER,
      onlineStatusColor: DEFAULT_STATUS,
      logoBackgroundColor: DEFAULT_LOGO_BACKGROUND,
      headerStyle: 'minimal',
      headerLogoSize: 'medium',
      overlayOpacity: DEFAULT_OVERLAY_OPACITY,
      scannerStyle: 'outline',
      identificationMode: 'HYBRID',
      searchFields: [],
      searchFieldId: '',
      searchFieldKey: '',
      searchFieldLabel: '',
      searchFieldDataType: '',
      companyDisplayName,
      displayCompanyName: companyDisplayName,
      eventDisplayName: event?.name || '',
      displayEventName: event?.name || '',
      welcomeLabel: 'Autoatendimento',
      welcomeTitle: 'Escaneie seu QR Code',
      welcomeDescription: 'Aponte o QR Code gerado no credenciamento para registrar sua entrada.',
      scannerEyebrow: 'Scanner USB',
      actionButtonLabel: 'Buscar',
      manualSearchLabel: 'Ou use a busca manual',
      manualSearchPlaceholder: 'Digite CPF, CNPJ, telefone ou código',
      searchDescription: 'Use o teclado numérico abaixo. A busca será feita por {campos}.',
      searchSectionLabel: 'Busca por {campos}',
      searchHint: 'Busca exata no banco por {campos}. Somente números.',
      scannerHeadline: 'Scanner físico ativo',
      scannerReadyMessage: 'Aproxime o QR Code do leitor.',
      processingMessage: 'Processando leitura...',
      successMessage: 'Entrada registrada com sucesso.',
      alreadyCheckedInMessage: 'Participante já realizou entrada.',
      invalidQrMessage: 'QR Code não encontrado.',
      showFooter: false,
      footerText: ''
    },
    useLabelPrint: false,
    labelConfigJson: {
      fields: [],
      printLayoutMode: 'LEGACY',
      header: {
        showLogo: true,
        showEventName: true
      },
      showFieldLabels: true,
      printWhatsAppQrCode: false,
      qr: {
        enabled: false,
        type: 'whatsapp',
        phoneFieldId: '',
        phoneFieldKey: '',
        defaultCountryCode: '55'
      },
      editorLayout: {
        version: 1,
        enabled: false,
        safeMarginMm: 2,
        snapMm: 1,
        elements: []
      }
    },
    printerConfigJson: {
      ...FIXED_PRINTER_PROFILE,
      connectionType: 'windows',
      printerLanguage: 'TSPL',
      printerName: '',
      ip: '',
      port: 9100,
      model: 'TSPL',
      agentCode: '',
      terminalName: ''
    }
  }
}

function resolvePrintWhatsAppQrCode(labelConfig = {}) {
  if (typeof labelConfig?.printWhatsAppQrCode === 'boolean') {
    return labelConfig.printWhatsAppQrCode
  }

  if (typeof labelConfig?.generateWhatsAppQrCode === 'boolean') {
    return labelConfig.generateWhatsAppQrCode
  }

  if (typeof labelConfig?.generateWhatsappQrcode === 'boolean') {
    return labelConfig.generateWhatsappQrcode
  }

  if (typeof labelConfig?.printQrcode === 'boolean') {
    return labelConfig.printQrcode
  }

  if (typeof labelConfig?.showQrCode === 'boolean') {
    return labelConfig.showQrCode
  }

  if (typeof labelConfig?.qrCodeWhatsApp === 'boolean') {
    return labelConfig.qrCodeWhatsApp
  }

  return false
}

function normalizeLabelEditorLayout(editorLayout = {}) {
  const source = editorLayout && typeof editorLayout === 'object'
    ? editorLayout
    : {}

  const validTypes = new Set(['logo', 'title', 'field', 'qr'])
  const elements = (Array.isArray(source.elements) ? source.elements : [])
    .filter((element) => element && typeof element === 'object')
    .filter((element) => validTypes.has(String(element.type || '')))
    .slice(0, 32)
    .map((element) => {
      const next = {
        id: String(element.id || '').trim(),
        type: String(element.type || '').trim(),
        label: String(element.label || '').trim(),
        fieldKey: element.fieldKey ? String(element.fieldKey).trim() : undefined,
        x: Number(element.x),
        y: Number(element.y),
        width: Number(element.width),
        height: Number(element.height)
      }

      if (Number.isFinite(Number(element.fontSizeMm))) {
        next.fontSizeMm = Number(element.fontSizeMm)
      }

      if (['start', 'center', 'end'].includes(element.alignY)) {
        next.alignY = element.alignY
      }

      if (['start', 'center', 'end'].includes(element.alignX)) {
        next.alignX = element.alignX
      }

      return next
    })
    .filter((element) => (
      element.id
      && Number.isFinite(element.x)
      && Number.isFinite(element.y)
      && Number.isFinite(element.width)
      && Number.isFinite(element.height)
    ))

  return {
    version: 1,
    enabled: source.enabled === true,
    safeMarginMm: Number.isFinite(Number(source.safeMarginMm))
      ? Number(source.safeMarginMm)
      : 2,
    snapMm: Number.isFinite(Number(source.snapMm))
      ? Number(source.snapMm)
      : 1,
    elements
  }
}

function normalizeOverlayOpacity(value, fallback = DEFAULT_OVERLAY_OPACITY) {
  if (value === undefined || value === null || value === '') {
    return fallback
  }

  const numericValue = Number(value)
  if (!Number.isFinite(numericValue)) {
    return fallback
  }

  return Math.min(1, Math.max(0, Number(numericValue.toFixed(2))))
}

function normalizePrinterConnectionType(value) {
  const normalized = String(value || 'windows').trim().toLowerCase()
  if (normalized === 'network') return 'ip'
  if (normalized === 'usb' || normalized === 'port') return 'windows'
  return ['windows', 'windows-share', 'ip'].includes(normalized) ? normalized : 'windows'
}

function normalizePrinterTransportMode() {
  return 'raw'
}

function normalizePrinterLanguage(value) {
  const normalized = String(value || 'TSPL').trim().toUpperCase()
  return normalized && normalized !== 'AUTO' ? normalized : 'TSPL'
}

function normalizePositiveInteger(value, fallback = null) {
  if (value === undefined || value === null || value === '') {
    return fallback
  }

  const numeric = Number(value)
  if (!Number.isInteger(numeric) || numeric <= 0) {
    return fallback
  }

  return numeric
}

function normalizeLayoutSettings(layout, event, tenant, theme) {
  const defaults = createDefaultSettings(event, tenant, theme).layoutJson
  const nextLayout = {
    ...defaults,
    ...(layout || {})
  }
  Object.keys(nextLayout).forEach((key) => {
    const value = nextLayout[key]
    if (typeof value === 'string' && LEGACY_ADMIN_TEXT_FIXES[value.trim()]) {
      nextLayout[key] = LEGACY_ADMIN_TEXT_FIXES[value.trim()]
    }
  })
  const companyDisplayName = nextLayout.companyDisplayName
    || nextLayout.displayCompanyName
    || tenant?.settings?.brandingSettings?.companyName
    || tenant?.name
    || ''
  const eventDisplayName = nextLayout.eventDisplayName
    || nextLayout.displayEventName
    || event?.name
    || ''
  const scannerColor = nextLayout.scannerColor || nextLayout.scannerFrameColor || DEFAULT_SCANNER

  return {
    ...nextLayout,
    faviconUrl: nextLayout.faviconUrl || tenant?.settings?.faviconUrl || '',
    backgroundColor: nextLayout.backgroundColor || DEFAULT_BACKGROUND,
    scannerColor,
    scannerFrameColor: scannerColor,
    onlineStatusColor: nextLayout.onlineStatusColor || DEFAULT_STATUS,
    logoBackgroundColor: nextLayout.logoBackgroundColor || DEFAULT_LOGO_BACKGROUND,
    overlayOpacity: normalizeOverlayOpacity(nextLayout.overlayOpacity, defaults.overlayOpacity),
    identificationMode: normalizeIdentificationMode(nextLayout.identificationMode),
    searchFields: Array.isArray(nextLayout.searchFields)
      ? nextLayout.searchFields.map((field) => ({
          fieldId: String(field?.fieldId || ''),
          fieldKey: String(field?.fieldKey || field?.key || ''),
          label: String(field?.label || ''),
          dataType: String(field?.dataType || '')
        }))
      : [],
    searchFieldId: String(nextLayout.searchFieldId || ''),
    searchFieldKey: String(nextLayout.searchFieldKey || ''),
    searchFieldLabel: String(nextLayout.searchFieldLabel || ''),
    searchFieldDataType: String(nextLayout.searchFieldDataType || ''),
    companyDisplayName,
    displayCompanyName: companyDisplayName,
    eventDisplayName,
    displayEventName: eventDisplayName,
    showFooter: nextLayout.showFooter !== undefined ? Boolean(nextLayout.showFooter) : Boolean(defaults.showFooter),
    footerText: nextLayout.footerText || defaults.footerText
  }
}

function assertNoBlobAsset(value, label) {
  const safeValue = String(value || '').trim()
  if (safeValue.startsWith('blob:')) {
    throw new Error(`${label} ainda nao foi enviado ao servidor. Salve novamente apos concluir o upload.`)
  }
}

function extractEventFormFields(event) {
  const structuralTypes = new Set(['section', 'title', 'subtitle', 'separator'])
  const seen = new Set()

  return (Array.isArray(event?.forms) ? event.forms : []).flatMap((form) => {
    const structure = form?.structureJson
    const items = Array.isArray(structure)
      ? structure
      : (Array.isArray(structure?.items) ? structure.items : [])

    return items
      .filter((item) => item && typeof item === 'object')
      .filter((item) => (
        !structuralTypes.has(String(item.kind || '').toLowerCase())
        && !structuralTypes.has(String(item.type || '').toLowerCase())
      ))
      .filter((item) => item.visible !== false && item.hidden !== true)
      .map((item, index) => ({
        fieldId: String(item.id || item.publicId || '').trim(),
        key: String(item.name || item.key || item.fieldKey || '').trim(),
        label: String(item.label || item.title || item.name || item.key || '').trim(),
        dataType: String(item.type || item.dataType || '').trim(),
        numericOnly: typeof item.numericOnly === 'boolean' ? item.numericOnly : undefined,
        order: Number.isFinite(Number(item.position)) ? Number(item.position) : index,
        required: item.required === true
      }))
      .filter((field) => {
        const identity = field.fieldId || field.key
        if (!identity || seen.has(identity)) return false
        seen.add(identity)
        return true
      })
  })
}

function fieldReferenceMatches(configured, available) {
  const source = configured && typeof configured === 'object' ? configured : { key: configured }
  if (source.fieldId && available.fieldId && source.fieldId === available.fieldId) return true
  if (source.key && available.key && source.key === available.key) return true
  return Boolean(
    source.key
    && available.key
    && String(source.key).toLowerCase() === String(available.key).toLowerCase()
  )
}

function getLabelFieldIdentity(field) {
  const source = field && typeof field === 'object' ? field : { key: field }
  return source.fieldId
    ? `id:${source.fieldId}`
    : `form:${String(source.key || '').toLowerCase()}`
}

function dedupeAvailableFormFields(fields) {
  const seen = new Set()

  return (Array.isArray(fields) ? fields : []).filter((field) => {
    const key = String(field?.key || '').trim().toLowerCase()
    const fieldId = String(field?.fieldId || field?.id || '').trim()
    const identity = key ? `key:${key}` : (fieldId ? `id:${fieldId}` : '')

    if (!identity || seen.has(identity)) return false
    seen.add(identity)
    return true
  })
}

function buildInitialSelectedFormFields(availableFields) {
  return dedupeAvailableFormFields(availableFields)
    .slice(0, 5)
    .map((field, index) => ({
      fieldId: field.fieldId || undefined,
      key: field.key,
      label: field.label,
      source: 'form',
      dataType: field.dataType,
      role: index === 0 ? 'primary' : 'secondary',
      visible: true,
      optional: !field.required,
      showLabel: true,
      labelPosition: 'above',
      order: index + 1
    }))
}

function sanitizeSelectedFormFields(fields, availableFields) {
  const seen = new Set()
  return (Array.isArray(fields) ? fields : [])
    .map((configured) => {
      const source = configured && typeof configured === 'object' ? configured : { key: configured }
      const available = availableFields.find((field) => fieldReferenceMatches(source, field))
      if (!available || available.source !== 'form') return null
      const identity = getLabelFieldIdentity(available)
      if (seen.has(identity)) return null
      seen.add(identity)
      return {
        ...source,
        fieldId: available.fieldId || undefined,
        key: available.key,
        label: available.label,
        source: 'form',
        dataType: available.dataType,
        visible: true
      }
    })
    .filter(Boolean)
    .sort((left, right) => Number(left.order || 0) - Number(right.order || 0))
    .slice(0, 5)
    .map((field, index) => ({ ...field, order: index + 1 }))
}

function adaptDefaultLabelConfig(labelConfig, availableFields) {
  const source = labelConfig && typeof labelConfig === 'object' ? labelConfig : {}
  const candidates = dedupeAvailableFormFields(availableFields)

  const findAvailableField = (configured) => {
    const key = String(configured?.key || configured?.fieldKey || '').trim().toLowerCase()
    if (key) {
      const byKey = candidates.find((field) => String(field?.key || '').trim().toLowerCase() === key)
      if (byKey) return byKey
    }

    const label = normalizeSearchHint(configured?.label)
    if (!label) return null
    return candidates.find((field) => normalizeSearchHint(field?.label) === label) || null
  }

  const mappedFields = (Array.isArray(source.fields) ? source.fields : [])
    .map((field) => {
      const configured = field && typeof field === 'object' ? field : { key: field }
      const available = findAvailableField(configured)
      if (!available) return null

      return {
        ...configured,
        fieldId: available.fieldId || undefined,
        key: available.key,
        label: available.label,
        source: 'form',
        dataType: available.dataType,
        visible: configured.visible !== false
      }
    })
    .filter(Boolean)
    .slice(0, 5)
    .map((field, index) => ({ ...field, order: index + 1 }))

  const qrSource = source.qr && typeof source.qr === 'object' ? source.qr : {}
  const qrField = findAvailableField({ key: qrSource.phoneFieldKey })
    || candidates.find((field) => String(field?.dataType || '').trim().toLowerCase() === 'phone')
    || null

  const availableKeys = new Set(candidates.map((field) => String(field?.key || '').trim().toLowerCase()))
  const editorLayout = normalizeLabelEditorLayout(source.editorLayout || {})
  const adaptedEditorLayout = {
    ...editorLayout,
    elements: editorLayout.elements
      .map((element) => {
        if (element.type !== 'field') return element

        const configuredKey = String(element.fieldKey || '').trim().toLowerCase()
        if (!configuredKey || !availableKeys.has(configuredKey)) return null

        const available = candidates.find((field) => String(field?.key || '').trim().toLowerCase() === configuredKey)
        return available
          ? { ...element, fieldKey: available.key, label: element.label || available.label }
          : element
      })
      .filter(Boolean)
  }

  return {
    ...source,
    header: {
      showLogo: source?.header?.showLogo !== false,
      showEventName: source?.header?.showEventName !== false
    },
    showFieldLabels: source.showFieldLabels !== false,
    printWhatsAppQrCode: Boolean(source.printWhatsAppQrCode),
    qr: {
      ...qrSource,
      type: 'whatsapp',
      phoneFieldId: qrField?.fieldId || '',
      phoneFieldKey: qrField?.key || String(qrSource.phoneFieldKey || ''),
      defaultCountryCode: String(qrSource.defaultCountryCode || '55').replace(/\D/g, '') || '55'
    },
    fields: mappedFields,
    editorLayout: adaptedEditorLayout
  }
}

function resolveWhatsappQrConfig(labelConfig, availableFields = []) {
  const current = labelConfig?.qr && typeof labelConfig.qr === 'object'
    ? labelConfig.qr
    : {}
  const configuredField = availableFields.find((field) => (
    (current.phoneFieldId && field.fieldId === current.phoneFieldId)
    || (!current.phoneFieldId && current.phoneFieldKey && field.key === current.phoneFieldKey)
  ))
  const automaticPhoneField = availableFields.find((field) => (
    String(field.dataType || '').trim().toLowerCase() === 'phone'
  ))
  const selectedField = configuredField || automaticPhoneField || null
  const hasAvailableFields = availableFields.length > 0

  return {
    ...current,
    enabled: typeof current.enabled === 'boolean'
      ? current.enabled
      : resolvePrintWhatsAppQrCode(labelConfig),
    type: 'whatsapp',
    phoneFieldId: hasAvailableFields ? (selectedField?.fieldId || '') : String(current.phoneFieldId || ''),
    phoneFieldKey: hasAvailableFields ? (selectedField?.key || '') : String(current.phoneFieldKey || ''),
    defaultCountryCode: String(current.defaultCountryCode || '55').replace(/\D/g, '') || '55'
  }
}

function normalizeSettings(rawSettings, event, tenant, theme) {
  const defaults = createDefaultSettings(event, tenant, theme)
  const nextSettings = rawSettings || {}
  const nextLabelConfig = nextSettings.labelConfigJson || {}
  const nextPrinterConfig = nextSettings.printerConfigJson || {}
  const printerLanguage = normalizePrinterLanguage(
    nextPrinterConfig.printerLanguage || nextPrinterConfig.model || defaults.printerConfigJson.printerLanguage
  )

  return {
    ...defaults,
    ...nextSettings,
    layoutJson: normalizeLayoutSettings(nextSettings.layoutJson, event, tenant, theme),
    labelConfigJson: {
      printLayoutMode: String(nextLabelConfig.printLayoutMode || 'LEGACY').toUpperCase() === 'FREE' ? 'FREE' : 'LEGACY',
      header: {
        showLogo: nextLabelConfig?.header?.showLogo !== false,
        showEventName: nextLabelConfig?.header?.showEventName !== false
      },
      showFieldLabels: nextLabelConfig?.showFieldLabels !== false,
      printWhatsAppQrCode: resolvePrintWhatsAppQrCode(nextLabelConfig),
      qr: resolveWhatsappQrConfig(nextLabelConfig),
      fields: Array.isArray(nextLabelConfig?.fields)
        ? nextLabelConfig.fields.filter((field) => (
            typeof field === 'string'
              ? field !== 'whatsappQrcode' && field !== 'event'
              : field?.key !== 'whatsappQrcode' && field?.key !== 'event'
          ))
        : defaults.labelConfigJson.fields,
      editorLayout: normalizeLabelEditorLayout(
        nextLabelConfig.editorLayout || defaults.labelConfigJson.editorLayout
      )
    },
    printerConfigJson: {
      ...defaults.printerConfigJson,
      ...nextPrinterConfig,
      ...FIXED_PRINTER_PROFILE,
      ...resolveLabelSize(nextPrinterConfig),
      connectionType: normalizePrinterConnectionType(nextPrinterConfig.connectionType || defaults.printerConfigJson.connectionType),
      printerLanguage,
      model: printerLanguage,
      agentCode: nextPrinterConfig.agentCode || '',
      terminalName: nextPrinterConfig.terminalName || ''
    }
  }
}

function buildPayload(settings) {
  const normalizedConnectionType = normalizePrinterConnectionType(settings.printerConfigJson?.connectionType)
  const printerLanguage = normalizePrinterLanguage(
    settings.printerConfigJson?.printerLanguage || settings.printerConfigJson?.model
  )
  const usesWindowsQueue = ['windows', 'windows-share'].includes(normalizedConnectionType)
  const printerName = usesWindowsQueue
    ? String(settings.printerConfigJson?.printerName || '').trim()
    : null
  const host = normalizedConnectionType === 'ip'
    ? String(settings.printerConfigJson?.ip || '').trim()
    : null
  const port = normalizedConnectionType === 'ip'
    ? Number(settings.printerConfigJson?.port || 9100)
    : null

  return {
    layoutJson: {
      ...settings.layoutJson,
      overlayOpacity: normalizeOverlayOpacity(settings.layoutJson?.overlayOpacity, DEFAULT_OVERLAY_OPACITY)
    },
    useLabelPrint: Boolean(settings.useLabelPrint),
    labelConfigJson: {
      printLayoutMode: String(settings.labelConfigJson?.printLayoutMode || 'LEGACY').toUpperCase() === 'FREE' ? 'FREE' : 'LEGACY',
      header: {
        showLogo: settings.labelConfigJson?.header?.showLogo !== false,
        showEventName: settings.labelConfigJson?.header?.showEventName !== false
      },
      showFieldLabels: settings.labelConfigJson?.showFieldLabels !== false,
      printWhatsAppQrCode: resolvePrintWhatsAppQrCode(settings.labelConfigJson),
      qr: resolveWhatsappQrConfig(settings.labelConfigJson),
      fields: Array.isArray(settings.labelConfigJson?.fields)
        ? settings.labelConfigJson.fields.filter((field) => field !== 'whatsappQrcode')
        : [],
      editorLayout: normalizeLabelEditorLayout(settings.labelConfigJson?.editorLayout)
    },
    printerConfigJson: {
      ...settings.printerConfigJson,
      ...FIXED_PRINTER_PROFILE,
      ...resolveLabelSize(settings.printerConfigJson),
      connectionType: normalizedConnectionType,
      printerLanguage,
      model: printerLanguage,
      printerName,
      ip: host,
      port: port || 9100,
      destination: {
        type: normalizedConnectionType === 'ip' ? 'network' : normalizedConnectionType,
        printerName,
        host,
        port
      },
      profile: {
        manufacturer: String(settings.printerConfigJson?.profile?.manufacturer || '').trim() || null,
        model: String(settings.printerConfigJson?.profile?.model || settings.printerConfigJson?.printerName || '').trim() || null,
        language: printerLanguage,
        dpi: 203,
        widthMm: 100,
        heightMm: 40,
        gapMm: 3,
        speed: 4,
        density: 8,
        copies: 1
      }
    }
  }
}

function buildPrinterTestPayload(settings) {
  const config = buildPayload(settings).printerConfigJson
  const speed = ({ low: 2, normal: 4, high: 6 })[config.speed] || Number(config.speed || 4)
  const rotation = ({ landscape: 0, portrait: 90, 180: 180, 270: 270 })[String(config.orientation || 'landscape')] ?? 0

  return {
    connectionType: String(config.connectionType || 'ip').toLowerCase(),
    transportMode: String(config.transportMode || 'raw').toLowerCase(),
    printerLanguage: String(config.printerLanguage || 'auto').toLowerCase(),
    printerName: String(config.printerName || ''),
    ip: String(config.ip || ''),
    port: Number(config.port || 9100),
    dpi: Number(config.dpi || 203),
    labelWidth: Number(config.labelWidth || 100),
    labelHeight: Number(config.labelHeight || 40),
    gapMm: Number(config.gapMm || 3),
    copies: Number(config.copies || 1),
    speed: Number(speed || 4),
    density: Number(config.density || 8),
    offsetX: Number(config.offsetHorizontal || 0),
    offsetY: Number(config.offsetVertical || 0),
    rotation: Number(rotation || 0),
    marginTop: Number(config.marginTop || 0),
    marginBottom: Number(config.marginBottom || 0),
    marginLeft: Number(config.marginLeft || 0),
    marginRight: Number(config.marginRight || 0)
  }
}

function resolveApiErrorMessage(body, fallback) {
  const firstError = Array.isArray(body?.errors) ? body.errors[0] : null
  if (!firstError) return body?.message || fallback
  const field = firstError.field ? `${firstError.field}: ` : ''
  return `${body?.message || fallback} ${field}${firstError.message || ''}`.trim()
}

function getEventStatusTone(status) {
  switch (status) {
    case 'active':
      return 'success'
    case 'cancelled':
      return 'danger'
    case 'closed':
      return 'neutral'
    default:
      return 'warning'
  }
}

function getEventStatusLabel(status) {
  switch (status) {
    case 'active':
      return 'Ativo'
    case 'cancelled':
      return 'Cancelado'
    case 'closed':
      return 'Encerrado'
    default:
      return 'Rascunho'
  }
}

function formatTimestamp(value) {
  if (!value) return 'data não registrada'

  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(new Date(value))
  } catch {
    return 'Sem historico recente'
  }
}

function getPrinterDiagnosticTone(status) {
  switch (status) {
    case 'ready':
    case 'connected':
    case 'manual_ready':
      return 'success'
    case 'connecting':
      return 'primary'
    case 'disabled':
      return 'neutral'
    case 'agent_pending':
    case 'unsupported':
      return 'warning'
    default:
      return 'danger'
  }
}

function getPrinterDiagnosticLabel(status) {
  switch (status) {
    case 'ready':
      return 'Pronta para imprimir'
    case 'connected':
      return 'Conexao validada'
    case 'connecting':
      return 'Conectando'
    case 'disabled':
      return 'Impressao desativada'
    case 'manual_ready':
      return 'Impressao manual pronta'
    case 'timeout':
      return 'Timeout'
    case 'connection_refused':
      return 'Conexao recusada'
    case 'unreachable':
      return 'Impressora inacessivel'
    case 'agent_pending':
      return 'Agente offline'
    case 'unsupported':
      return 'Configuracao nao suportada'
    case 'invalid':
      return 'Configuracao incompleta'
    default:
      return 'Diagnostico pendente'
  }
}

function getTimeoutGuidance() {
  return [
    'Confirme se a impressora esta ligada.',
    'Verifique se o IP configurado continua correto.',
    'Confirme que o backend e a impressora estao na mesma rede.',
    'Verifique se a porta RAW 9100 esta habilitada.',
    'Teste firewall, antivrus ou isolamento de Wi-Fi na rede do evento.'
  ]
}

function validatePrinterDraft(settings) {
  const errors = {}
  const printer = settings?.printerConfigJson || {}
  const connectionType = normalizePrinterConnectionType(printer.connectionType)
  const transportMode = normalizePrinterTransportMode(printer.transportMode)
  const printerLanguage = normalizePrinterLanguage(printer.printerLanguage || printer.model)

  if (!settings?.useLabelPrint) {
    return errors
  }

  if (connectionType === 'ip') {
    if (!String(printer.ip || '').trim()) {
      errors.ip = 'Campo obrigatorio para impressao automatica.'
    }

    if (!normalizePositiveInteger(printer.port)) {
      errors.port = 'Informe uma porta valida.'
    }

  }

  if (connectionType !== 'manual-browser') {
    if (!transportMode) {
      errors.transportMode = 'Selecione o modo de envio.'
    } else if (connectionType === 'ip' && transportMode !== 'raw') {
      errors.transportMode = 'Impressoras IP usam envio RAW pela porta TCP.'
    }

    if (!printerLanguage) {
      errors.printerLanguage = 'Informe a linguagem da impressora.'
    }
  }

  if (connectionType === 'local-agent' && !String(printer.agentCode || '').trim()) {
    errors.agentCode = 'Informe o codigo do agente local.'
  }

  if (['windows', 'windows-share', 'usb'].includes(connectionType) && !String(printer.printerName || '').trim()) {
    errors.printerName = 'Informe o nome da impressora instalada.'
  }

  return errors
}

function resolveDraftPrinterDiagnostics(settings, runtime = null) {
  if (runtime) {
    return runtime
  }

  const printer = settings?.printerConfigJson || {}
  const connectionType = normalizePrinterConnectionType(printer.connectionType)
  const transportMode = normalizePrinterTransportMode(printer.transportMode)
  const printerLanguage = normalizePrinterLanguage(printer.printerLanguage || printer.model)
  const host = String(printer.ip || '').trim()
  const port = normalizePositiveInteger(printer.port, 9100)
  const timeoutMs = normalizePositiveInteger(printer.timeoutMs, 5000)
  const agentCode = String(printer.agentCode || '').trim()
  const terminalName = String(printer.terminalName || '').trim()
  const printerName = String(printer.printerName || '').trim()
  const issues = []
  const warnings = []
  let status = 'ready'
  let message = 'Pronto para imprimir pela impressora de rede configurada.'
  let code = ''

  if (!settings?.useLabelPrint) {
    status = 'disabled'
    code = 'TOTEM_LABEL_PRINT_DISABLED'
    message = 'A impressao automatica de etiqueta esta desativada para este evento.'
  } else if (connectionType === 'manual-browser') {
    status = 'manual_ready'
    code = 'TOTEM_MANUAL_BROWSER_READY'
    message = 'A impressao sera aberta manualmente no navegador apos o check-in.'
  } else if (connectionType === 'local-agent') {
    if (!agentCode) {
      status = 'invalid'
      code = 'TOTEM_PRINT_AGENT_CODE_MISSING'
      issues.push('Informe o codigo do agente local para vincular a impressao deste evento.')
      message = 'Selecione ou informe um agente local antes de salvar.'
    } else {
      status = 'agent_pending'
      code = 'TOTEM_PRINT_AGENT_PENDING'
      warnings.push('O agente local ainda nao esta conectado neste ambiente.')
      message = 'Agente local configurado. A automacao sera concluida quando a fila do agente for ativada.'
    }
  } else if (connectionType === 'windows' || connectionType === 'windows-share' || connectionType === 'usb') {
    if (!printerName) {
      status = 'invalid'
      code = 'TOTEM_PRINTER_NAME_MISSING'
      issues.push('Informe o nome da impressora instalada.')
      message = 'Selecione ou informe a impressora instalada no computador do Totem.'
    } else {
      status = 'agent_pending'
      code = 'TOTEM_PRINT_HELPER_PENDING'
      warnings.push('O servico de impressao local precisa estar ativo neste computador.')
      message = 'Impressora configurada. Aguardando o servico de impressao local.'
    }
  } else {
    if (!host) {
      status = 'invalid'
      code = 'TOTEM_PRINTER_IP_MISSING'
      issues.push('O tipo de conexao esta definido como IP, mas nenhum endereco foi informado.')
      message = 'Informe o IP da impressora para habilitar a emissao automatica.'
    } else if (!normalizePositiveInteger(printer.port)) {
      status = 'invalid'
      code = 'TOTEM_PRINTER_PORT_INVALID'
      issues.push('A porta da impressora precisa estar entre 1 e 65535.')
      message = 'Informe uma porta valida para a impressora.'
    } else if (!printerLanguage) {
      status = 'invalid'
      code = 'TOTEM_PRINTER_LANGUAGE_MISSING'
      issues.push('Informe a linguagem da impressora para validar a etiqueta.')
      message = 'Selecione a linguagem utilizada pela impressora.'
    } else if (transportMode !== 'raw') {
      status = 'unsupported'
      code = 'TOTEM_PRINTER_TRANSPORT_UNSUPPORTED'
      issues.push('Impressoras IP/rede usam envio RAW pela porta TCP configurada.')
      message = 'Selecione RAW como modo de envio para a conexao IP.'
    }
  }

  return {
    enabled: Boolean(settings?.useLabelPrint),
    connectionType,
    transportMode,
    printerLanguage,
    host,
    port,
    model: printerLanguage,
    timeoutMs,
    agentCode,
    terminalName,
    printerName,
    status,
    code,
    message,
    issues,
    warnings,
    lastCommunicationAt: runtime?.lastCommunicationAt || null,
    executionOrigin: runtime?.executionOrigin || {
      hostname: window.location.hostname || 'localhost',
      executionMode: 'admin-preview',
      message: 'O teste sera executado pelo backend ativo neste host.'
    }
  }
}

function buildRuntimePrinterDiagnostics(error, fallbackDiagnostics) {
  const safeMessage = error?.message || 'Nao foi possivel validar a configuracao da impressora.'
  const safeCode = String(error?.code || '').trim().toUpperCase()
  let status = 'invalid'

  if (safeCode === 'ETIMEDOUT' || safeMessage.toLowerCase().includes('timeout')) {
    status = 'timeout'
  } else if (safeCode === 'ECONNREFUSED' || safeMessage.toLowerCase().includes('recusada')) {
    status = 'connection_refused'
  } else if (
    ['EHOSTUNREACH', 'ENETUNREACH'].includes(safeCode)
    || safeMessage.toLowerCase().includes('inacessivel')
    || safeMessage.toLowerCase().includes('alcancar')
  ) {
    status = 'unreachable'
  } else if (safeCode === 'TOTEM_PRINT_AGENT_PENDING' || safeCode === 'TOTEM_PRINT_AGENT_CODE_MISSING') {
    status = safeCode === 'TOTEM_PRINT_AGENT_PENDING' ? 'agent_pending' : 'invalid'
  }

  return {
    ...fallbackDiagnostics,
    status,
    code: safeCode || fallbackDiagnostics?.code || 'TOTEM_PRINTER_TEST_FAILED',
    message: safeMessage,
    issues: [safeMessage],
    warnings: status === 'timeout' ? getTimeoutGuidance() : fallbackDiagnostics?.warnings || []
  }
}

function CheckboxField({ label, description, checked, onChange, variant = 'default', eyebrow = '', example = '', spanFull = false }) {
  const featureCard = variant === 'feature-card'

  return (
    <label
      className={`totem-checkbox ${featureCard ? 'totem-checkbox--feature' : ''}`}
      style={featureCard ? {
        minHeight: 'auto',
        alignItems: 'flex-start',
        gap: '10px',
        padding: '11px 2px',
        borderRadius: 0,
        border: 0,
        borderBottom: '1px solid rgba(148, 163, 184, 0.16)',
        background: 'transparent',
        boxShadow: 'none',
        gridColumn: spanFull ? '1 / -1' : undefined
      } : undefined}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        style={featureCard ? { width: '16px', height: '16px', marginTop: '2px', accentColor: '#2563eb', flex: '0 0 auto' } : undefined}
      />
      <span className="totem-checkbox__content" style={featureCard ? { display: 'grid', gap: '3px', minWidth: 0 } : undefined}>
        {eyebrow ? (
          <small style={{ margin: 0, color: '#2563eb', fontSize: '10px', color: '#64748b', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            {eyebrow}
          </small>
        ) : null}
        <strong style={featureCard ? { color: '#0f172a', fontSize: '14px', lineHeight: 1.35 } : undefined}>{label}</strong>
        {description ? (
          <small style={featureCard ? { color: '#475569', fontSize: '12px', lineHeight: 1.5 } : undefined}>{description}</small>
        ) : null}
        {example ? (
          <span style={{ color: '#64748b', fontSize: '11px', lineHeight: 1.45 }}>
            <strong style={{ color: '#334155', fontSize: '12px' }}>Exemplo:</strong> {example}
          </span>
        ) : null}
      </span>
    </label>
  )
}

function formatSearchCopy(template, searchFieldLabel) {
  const safeTemplate = String(template || '')
  const safeLabel = String(searchFieldLabel || 'identificação')

  return safeTemplate
    .replaceAll('{campos}', safeLabel)
    .replaceAll('{campo}', safeLabel)
}

function TotemPreview({ tenant, event, settings }) {
  const [hybridPreviewKeypadOpen, setHybridPreviewKeypadOpen] = useState(false)
  const normalized = normalizeTotemSettings({ tenant, event, settings })
  const companyDisplayName = normalized.companyDisplayName || ' '
  const eventDisplayName = normalized.eventName || ' '
  const footerText = normalized.footerText
  const manualButtonLabel = normalized.actionButtonLabel
  const identificationMode = normalized.identificationMode || 'HYBRID'
  const scannerEnabled = identificationMode !== 'SEARCH'
  const searchEnabled = identificationMode !== 'SCANNER'
  const previewSearchFields = Array.isArray(normalized.searchFields) ? normalized.searchFields : []
  const searchFieldLabel = previewSearchFields.length
    ? previewSearchFields.map((field) => field.label || field.fieldKey).filter(Boolean).join(', ')
    : (normalized.searchFieldLabel || 'identificação')
  const previewKeypadVisible = identificationMode === 'SEARCH'
    || (identificationMode === 'HYBRID' && hybridPreviewKeypadOpen)

  useEffect(() => {
    if (identificationMode !== 'HYBRID') {
      setHybridPreviewKeypadOpen(false)
    }
  }, [identificationMode])
  const previewWelcomeTitle = identificationMode === 'SEARCH' && normalized.title === 'Escaneie seu QR Code'
    ? `Digite sua ${searchFieldLabel}`
    : normalized.title
  const previewWelcomeDescription = identificationMode === 'SEARCH'
    ? formatSearchCopy(normalized.searchDescription, searchFieldLabel)
    : normalized.subtitle
  const previewManualSearchLabel = identificationMode === 'SEARCH'
    ? formatSearchCopy(normalized.searchSectionLabel, searchFieldLabel)
    : normalized.manualSearchLabel
  const previewSearchHint = formatSearchCopy(normalized.searchHint, searchFieldLabel)
  const previewLogoUrl = sanitizeAssetUrl(normalized.logoUrl)
  const previewHeaderHighlight = normalized.headerStyle === 'logo-highlight' && Boolean(previewLogoUrl)
  const previewHeaderLogoSize = normalized.headerLogoSize || 'medium'
  const previewBackgroundUrl = sanitizeAssetUrl(normalized.backgroundImageUrl)
  const overlayOpacity = normalized.colors.overlayOpacity
  const showFooter = normalized.showFooter && Boolean(footerText)

  return (
    <Card className="totem-preview-card">
      <div className="totem-section-head">
        <span className="totem-section-head__eyebrow">Prévia</span>
        <h2>Tela do terminal</h2>
        <p>Como o participante verá o Totem deste evento.</p>
      </div>

      <div
        className="totem-preview"
        style={{
          '--totem-preview-primary': normalized.colors.primary,
          '--totem-preview-secondary': normalized.colors.secondary,
          '--totem-preview-background': normalized.colors.background,
          '--totem-preview-button': normalized.colors.button,
          '--totem-preview-text': normalized.colors.text,
          '--totem-preview-header': normalized.colors.header,
          '--totem-preview-frame': normalized.colors.scanner,
          '--totem-preview-status': normalized.colors.onlineStatus,
          '--totem-preview-logo-surface': normalized.colors.logoBackground,
          '--totem-preview-search-field': normalized.colors.searchInputBackground,
          '--totem-preview-search-text': normalized.colors.searchInputText,
          '--totem-preview-keypad-key': normalized.colors.keypadKey,
          '--totem-preview-keypad-text': normalized.colors.keypadKeyText,
          '--totem-preview-keypad-action': normalized.colors.keypadAction
        }}
      >
        <div
          className="totem-preview__viewport"
          style={{
            backgroundImage: previewBackgroundUrl
              ? `linear-gradient(135deg, rgba(2, 6, 23, ${overlayOpacity}), rgba(8, 20, 38, ${Math.max(0.18, Math.min(1, overlayOpacity - 0.14))})), url(${previewBackgroundUrl})`
              : undefined
          }}
        >
          <div
            className={`totem-preview__header ${
              previewHeaderHighlight
                ? `is-logo-highlight size-${previewHeaderLogoSize}`
                : 'is-minimal'
            }`}
          >
            <div className={`totem-preview__brand ${previewHeaderHighlight ? 'is-highlight' : ''}`}>
              {previewLogoUrl ? (
                <img src={previewLogoUrl} alt={companyDisplayName} />
              ) : (
                <span>{(companyDisplayName || 'T').slice(0, 1).toUpperCase()}</span>
              )}
              {!previewHeaderHighlight ? (
                <div>
                  <strong>{companyDisplayName}</strong>
                  <small>{eventDisplayName}</small>
                </div>
              ) : null}
            </div>

            <div className="totem-preview__status">
              <span className="totem-preview__status-dot" />
              <strong>Online</strong>
            </div>
          </div>

          <div className="totem-preview__stage">
            <div className="totem-preview__copy">
              <span className="totem-preview__eyebrow">{normalized.welcomeLabel}</span>
              <h3>{previewWelcomeTitle}</h3>
              <p>{previewWelcomeDescription}</p>
            </div>

            {scannerEnabled ? (
              <div className={`totem-preview__scanner is-${normalized.scannerStyle || 'outline'}`}>
                <div className="totem-preview__scanner-corners" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <div className="totem-preview__scanner-line" aria-hidden="true" />
                <span className="totem-preview__scanner-tag">{normalized.scannerEyebrow}</span>
                <svg className="totem-preview__scanner-glyph" viewBox="0 0 48 48" aria-hidden="true">
                  <rect x="6" y="6" width="14" height="14" rx="3" />
                  <rect x="28" y="6" width="14" height="14" rx="3" />
                  <rect x="6" y="28" width="14" height="14" rx="3" />
                  <path d="M11 11h4v4h-4zM33 11h4v4h-4zM11 33h4v4h-4z" className="is-fill" />
                  <path d="M28 28h5v5h-5zM37 28h5v5h-5zM32.5 37.5h5v4.5h-5z" className="is-fill" />
                </svg>
                <strong>{normalized.scannerHeadline}</strong>
                <p className="totem-preview__scanner-status"><span aria-hidden="true" />Leitor pronto</p>
                <small>{normalized.scannerReadyMessage}</small>
              </div>
            ) : null}

            {searchEnabled ? (
              <div className={`totem-preview__manual ${scannerEnabled ? '' : 'is-search-only'}`}>
                <div className="totem-preview__separator">
                  <span>{previewManualSearchLabel}</span>
                </div>
                <div className="totem-preview__manual-row">
                  <button
                    type="button"
                    className={`totem-preview__input ${previewKeypadVisible ? 'is-active' : ''}`}
                    onClick={() => {
                      if (identificationMode === 'HYBRID') {
                        setHybridPreviewKeypadOpen(true)
                      }
                    }}
                  >
                    {normalized.manualSearchPlaceholder}
                  </button>
                  <button type="button">{manualButtonLabel}</button>
                </div>

                {previewKeypadVisible ? (
                  <div className="totem-preview__numeric-keypad-shell">
                    {identificationMode === 'HYBRID' ? (
                      <button
                        type="button"
                        className="totem-preview__numeric-keypad-close"
                        onClick={() => setHybridPreviewKeypadOpen(false)}
                      >
                        Fechar teclado
                      </button>
                    ) : null}

                    <div className="totem-preview__numeric-keypad" aria-hidden="true">
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Limpar', '0', '⌫'].map((key) => (
                        <span key={key} className={key === 'Limpar' || key === '⌫' ? 'is-action' : ''}>{key}</span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <small className="totem-preview__keypad-callout">
                    Clique no campo para abrir o teclado numérico
                  </small>
                )}

                <small className="totem-preview__search-hint">
                  {previewSearchHint}
                </small>
              </div>
            ) : null}
          </div>

          {showFooter ? (
            <div className="totem-preview__footer">
              <span>{footerText}</span>
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  )
}

// Etiquetas com linguagem propria primeiro, depois as que imprimem pelo Windows.
function printerCardRank(card) {
  if (!card.language) return 0
  if (card.language === 'DRIVER') return card.regularPrinter ? 1 : 2
  return 3
}

function describePrinterTarget(useLabelPrint, printer = {}) {
  if (!useLabelPrint) return 'impressão desligada'
  const type = String(printer?.connectionType || 'windows').toLowerCase()
  if (type === 'ip') {
    return printer?.ip ? `impressora de rede ${printer.ip}:${printer.port || 9100}` : 'impressora de rede sem IP'
  }
  const name = String(printer?.printerName || '').trim()
  return name ? `“${name}”` : 'nenhuma impressora escolhida'
}

const HELPER_INSTALLER_URL = '/downloads/LMD-Printer-Helper-Setup.exe'
const HELPER_INSTRUCTIONS_URL = '/downloads/printer-helper-instrucoes.html'

// Guia de instalacao do robo de impressao (Printer Helper) no computador do Totem.
function HelperSetupCard({ status, installerAvailable, onConnect }) {
  const helperPage = `${status.url || 'http://127.0.0.1:3210'}/status`

  if (status.connected) {
    return (
      <div className="totem-helper-setup totem-helper-setup--ok">
        <span className="totem-helper-setup__dot" aria-hidden="true" />
        <div>
          <strong>Robô de impressão conectado{status.version ? ` · v${status.version}` : ''}</strong>
          <small>Este computador já pode imprimir as etiquetas. Escolha a impressora logo abaixo.</small>
        </div>
        <a className="btn btn-secondary btn-md" href={helperPage} target="_blank" rel="noreferrer">Abrir página do robô</a>
      </div>
    )
  }

  const deniedAccess = status.errorCode === 'LOCAL_NETWORK_ACCESS_BLOCKED'

  return (
    <div className="totem-helper-setup">
      <div className="totem-helper-setup__intro">
        <strong>Prepare este computador para imprimir</strong>
        <small>O robô de impressão é um programa pequeno que fica rodando no computador do Totem e envia as etiquetas para a impressora. Faça isso uma vez por computador.</small>
      </div>

      <ol className="totem-helper-setup__steps">
        <li>
          <span>1</span>
          <div>
            <strong>Baixe e abra o instalador</strong>
            <small>
              {installerAvailable === false
                ? 'O instalador ainda não foi publicado neste servidor. Peça ao suporte o arquivo LMD-Printer-Helper-Setup.exe.'
                : 'Não aparece janela: ao terminar, o navegador abre a página do robô dizendo “Instalação concluída”.'}
            </small>
          </div>
          {installerAvailable === false ? (
            <a className="btn btn-secondary btn-md" href={HELPER_INSTRUCTIONS_URL} target="_blank" rel="noreferrer">Ver instruções</a>
          ) : (
            <a className="btn btn-primary btn-md" href={HELPER_INSTALLER_URL} download>Baixar instalador</a>
          )}
        </li>
        <li>
          <span>2</span>
          <div>
            <strong>Conecte o painel ao robô</strong>
            <small>
              {deniedAccess
                ? 'O navegador bloqueou o acesso. Clique no cadeado ao lado do endereço, permita “Acesso à rede local” e tente de novo.'
                : 'Se o navegador perguntar sobre acesso à rede local, clique em Permitir.'}
            </small>
          </div>
          <Button variant="secondary" onClick={onConnect} disabled={status.checking}>
            {status.checking ? 'Procurando...' : 'Conectar'}
          </Button>
        </li>
        <li>
          <span>3</span>
          <div>
            <strong>Escolha a impressora e imprima um teste</strong>
            <small>Depois de conectado, use “Detectar” e “Imprimir teste” logo abaixo.</small>
          </div>
        </li>
      </ol>

      {status.checkedAt && status.errorMessage ? (
        <p className="totem-helper-setup__error">
          {status.errorMessage} Já instalou? Abra <a href={helperPage} target="_blank" rel="noreferrer">a página do robô</a> para ver se ele está rodando.
        </p>
      ) : null}
    </div>
  )
}

function TotemPageSkeleton() {
  return (
    <section className="totem-page">
      <div className="totem-header">
        <Skeleton width="18%" height={12} />
        <Skeleton width="36%" height={34} />
        <Skeleton width="52%" height={14} />
      </div>

      <div className="totem-layout">
        <div className="totem-column">
          {Array.from({ length: 4 }).map((_, index) => (
            <Card key={index} className="totem-shell-card">
              <Skeleton width="26%" height={12} />
              <Skeleton width="42%" height={28} />
              <Skeleton width="84%" height={14} />
              <Skeleton height={index === 2 ? 280 : 220} />
            </Card>
          ))}
        </div>

        <div className="totem-column totem-column--preview">
          <Card className="totem-shell-card">
            <Skeleton width="30%" height={12} />
            <Skeleton width="56%" height={28} />
            <Skeleton width="84%" height={14} />
            <Skeleton height={520} />
          </Card>
        </div>
      </div>
    </section>
  )
}

export default function TotemPage({ route, activeKey, navigateTo, onLogout }) {
  const { add } = useToast()
  const { tenant, theme } = useTheme() || {}
  const {
    events,
    eventOptions,
    eventsLoading,
    eventsError,
    selectedEventId,
    selectedEvent,
    setEventSwitchGuard
  } = useEventContext()
  const [settingsLoading, setSettingsLoading] = useState(false)
  const [activeEditorSection, setActiveEditorSection] = useState('identification')
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [publication, setPublication] = useState({
    hasDraft: false,
    draftSavedAt: null,
    revision: 0,
    publishedRevision: 0,
    publishedAt: null,
    publishedPrint: null
  })
  const [testingConnection, setTestingConnection] = useState(false)
  const [testingPrint, setTestingPrint] = useState(false)
  const [printersLoading, setPrintersLoading] = useState(false)
  const [availableLabelFields, setAvailableLabelFields] = useState([])
  const [labelFieldsAdjusted, setLabelFieldsAdjusted] = useState(false)
  const [labelSizeCustomOpen, setLabelSizeCustomOpen] = useState(false)
  const [defaultLabelTemplate, setDefaultLabelTemplate] = useState(null)
  const [defaultLabelLoading, setDefaultLabelLoading] = useState(false)
  const [defaultLabelSaving, setDefaultLabelSaving] = useState(false)
  const [savedSettings, setSavedSettings] = useState(() => createDefaultSettings(null, null, theme))
  const [draft, setDraft] = useState(() => createDefaultSettings(null, null, theme))
  const [runtimePrinterDiagnostics, setRuntimePrinterDiagnostics] = useState(null)
  const [languageDetection, setLanguageDetection] = useState(null)
  const [printerDiscovery, setPrinterDiscovery] = useState({ supported: false, printers: [], strategy: '' })
  const [helperStatus, setHelperStatus] = useState({
    connected: false,
    checking: false,
    localAccessGranted: false,
    url: 'http://127.0.0.1:3210',
    version: '',
    checkedAt: null,
    errorCode: 'LOCAL_NETWORK_ACCESS_REQUIRED',
    errorMessage: 'Acesso ao Helper ainda não autorizado.'
  })
  const [helperInstallerAvailable, setHelperInstallerAvailable] = useState(null)
  const helperPollingRef = useRef(null)
  const helperPollRunningRef = useRef(false)
  const helperPageActiveRef = useRef(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let cancelled = false
    fetch(HELPER_INSTALLER_URL, { method: 'HEAD', cache: 'no-store' })
      .then((response) => {
        const type = response.headers.get('content-type') || ''
        if (!cancelled) setHelperInstallerAvailable(response.ok && !/text\/html/i.test(type))
      })
      .catch(() => { if (!cancelled) setHelperInstallerAvailable(false) })
    return () => { cancelled = true }
  }, [])

  const selectedTotemUrl = useMemo(
    () => {
      const token = selectedEvent?.totemToken || selectedEvent?.id || ''
      return token ? buildTotemPublicUrl(token) : ''
    },
    [selectedEvent]
  )

  useEffect(() => {
    let active = true

    async function loadDefaultLabel() {
      if (!tenant) {
        setDefaultLabelTemplate(null)
        return
      }

      setDefaultLabelLoading(true)

      try {
        const { response, body } = await authorizedJsonFetch('/api/v1/admin/totem/default-label')

        if (isSessionExpiredResponse(response, body)) return
        if (!response.ok) {
          throw new Error(body?.message || 'Nao foi possivel carregar a etiqueta padrão.')
        }

        if (!active) return
        setDefaultLabelTemplate(body.data?.configured ? body.data?.labelConfigJson || null : null)
      } catch (error) {
        if (!active) return
        setDefaultLabelTemplate(null)
        add({ type: 'warning', message: error.message || 'Nao foi possivel carregar a etiqueta padrão.' })
      } finally {
        if (active) setDefaultLabelLoading(false)
      }
    }

    loadDefaultLabel()

    return () => {
      active = false
    }
  }, [tenant?.id])

  useEffect(() => {
    if (!selectedEventId || !selectedEvent || !tenant) {
      setAvailableLabelFields([])
      return
    }

    let active = true

    async function loadSettings() {
      setSettingsLoading(true)
      setLoadError('')

      try {
        const { response, body } = await authorizedJsonFetch(`/api/v1/admin/totem/eventos/${selectedEventId}`)

        if (isSessionExpiredResponse(response, body)) {
          return
        }

        if (!response.ok) {
          throw new Error(body?.message || 'Nao foi possivel carregar as configuracoes do Totem.')
        }

        if (!active) return

        const normalized = normalizeSettings(body.data?.settings, body.data?.event || selectedEvent, tenant, theme)
        const availableFields = dedupeAvailableFormFields(
          (Array.isArray(body.data?.availableLabelFields) ? body.data.availableLabelFields : [])
            .filter((field) => field.source === 'form')
        )
        const configuredFields = sanitizeSelectedFormFields(normalized.labelConfigJson.fields, availableFields)
        const shouldInitializeFields = configuredFields.length === 0
          && availableFields.length > 0
          && (!Array.isArray(normalized.labelConfigJson.fields) || normalized.labelConfigJson.fields.length === 0)
        const sanitizedFields = shouldInitializeFields
          ? buildInitialSelectedFormFields(availableFields)
          : configuredFields
        const sanitized = {
          ...normalized,
          labelConfigJson: {
            ...normalized.labelConfigJson,
            fields: sanitizedFields,
            qr: resolveWhatsappQrConfig(normalized.labelConfigJson, availableFields)
          }
        }
        setAvailableLabelFields(availableFields)
        setLabelFieldsAdjusted(
          shouldInitializeFields
          || JSON.stringify(normalized.labelConfigJson.fields) !== JSON.stringify(sanitizedFields)
        )
        setSavedSettings(sanitized)
        setDraft(sanitized)
        setPublication({
          hasDraft: body.data?.publication?.hasDraft === true,
          draftSavedAt: body.data?.publication?.draftSavedAt || null,
          revision: Number(body.data?.publication?.revision || 0),
          publishedRevision: Number(body.data?.publication?.publishedRevision || 0),
          publishedAt: body.data?.publication?.publishedAt || null,
          publishedPrint: body.data?.publication?.publishedPrint || null
        })
        setRuntimePrinterDiagnostics(body.data?.settings?.printerDiagnostics || normalized.printerDiagnostics || null)
      } catch (error) {
        if (!active) return
        setLoadError(error.message || 'Nao foi possivel carregar as configuracoes do Totem.')
      } finally {
        if (active) setSettingsLoading(false)
      }
    }

    loadSettings()

    return () => {
      active = false
    }
  }, [selectedEventId, selectedEvent, tenant, theme])

  function stopHelperPolling(reason = 'manual') {
    if (helperPollingRef.current !== null) {
      window.clearInterval(helperPollingRef.current)
      helperPollingRef.current = null
      console.log('[HELPER_POLLING_STOPPED]', { reason })
    }
  }

  async function pollHelper() {
    if (helperPollRunningRef.current || isLocalPrintInProgress()) return
    helperPollRunningRef.current = true
    try {
      const result = await getLocalHelperStatus()
      if (!helperPageActiveRef.current) return
      setHelperStatus({
        connected: result?.status === 'online' || result?.ok === true || result?.success === true,
        checking: false,
        localAccessGranted: true,
        url: `http://${result?.host || '127.0.0.1'}:${result?.port || 3210}`,
        version: result?.version || '',
        capabilities: result?.capabilities || {},
        checkedAt: new Date().toISOString(),
        errorCode: '',
        errorMessage: ''
      })
    } catch (error) {
      if (!helperPageActiveRef.current) return
      const permissionBlocked = [
        'LOCAL_NETWORK_ACCESS_REQUIRED',
        'LOCAL_NETWORK_ACCESS_BLOCKED'
      ].includes(error?.code)
      if (permissionBlocked) {
        resetLocalHelperAccess()
        stopHelperPolling('permission-blocked')
      }
      setHelperStatus((current) => ({
        ...current,
        connected: false,
        checking: false,
        localAccessGranted: permissionBlocked ? false : current.localAccessGranted,
        version: '',
        checkedAt: new Date().toISOString(),
        errorCode: error?.code || 'LOCAL_PRINT_HELPER_OFFLINE',
        errorMessage: error?.message || 'Printer Helper nao encontrado.'
      }))
      setPrinterDiscovery({ supported: false, printers: [], strategy: '' })
    } finally {
      helperPollRunningRef.current = false
    }
  }

  function startHelperPolling() {
    stopHelperPolling('restart')
    helperPollingRef.current = window.setInterval(pollHelper, 5000)
    console.log('[HELPER_POLLING_STARTED]')
  }

  function handleHelperPermissionFailure(error) {
    if (![
      'LOCAL_NETWORK_ACCESS_REQUIRED',
      'LOCAL_NETWORK_ACCESS_BLOCKED'
    ].includes(error?.code)) {
      return
    }

    resetLocalHelperAccess()
    stopHelperPolling('permission-blocked')
    setHelperStatus((current) => ({
      ...current,
      connected: false,
      checking: false,
      localAccessGranted: false,
      errorCode: error.code,
      errorMessage: error.message
    }))
  }

  useEffect(() => {
    helperPageActiveRef.current = true
    resetLocalHelperAccess()
    stopHelperPolling('context-changed')
    setHelperStatus((current) => ({
      ...current,
      connected: false,
      checking: false,
      localAccessGranted: false,
      version: '',
      checkedAt: null,
      errorCode: 'LOCAL_NETWORK_ACCESS_REQUIRED',
      errorMessage: 'Acesso ao Helper ainda não autorizado.'
    }))

    return () => {
      helperPageActiveRef.current = false
      stopHelperPolling('unmount-or-context-changed')
      resetLocalHelperAccess()
    }
  }, [tenant?.slug])

  function updateLayout(field, value) {
    setDraft((current) => ({
      ...current,
      layoutJson: {
        ...current.layoutJson,
        [field]: value
      }
    }))
  }

  function applyThemePreset(preset) {
    setDraft((current) => ({
      ...current,
      layoutJson: { ...current.layoutJson, ...preset.colors }
    }))
    add({ type: 'success', message: `Tema "${preset.label}" aplicado. Confira a prévia ao lado.` })
  }

  function updateIdentificationMode(mode) {
    const normalizedMode = normalizeIdentificationMode(mode)
    setDraft((current) => ({
      ...current,
      layoutJson: {
        ...current.layoutJson,
        identificationMode: normalizedMode
      }
    }))
  }

  function toggleSearchField(field) {
    if (!field || !isNumericSearchField(field)) return

    setDraft((current) => {
      const currentFields = Array.isArray(current.layoutJson?.searchFields)
        ? current.layoutJson.searchFields
        : []
      const value = getSearchFieldValue(field)
      const alreadySelected = currentFields.some((currentField) => {
        const currentValue = currentField?.fieldId
          ? `id:${currentField.fieldId}`
          : `key:${currentField?.fieldKey || currentField?.key || ''}`
        return currentValue === value
      })
      const nextFields = alreadySelected
        ? currentFields.filter((currentField) => {
            const currentValue = currentField?.fieldId
              ? `id:${currentField.fieldId}`
              : `key:${currentField?.fieldKey || currentField?.key || ''}`
            return currentValue !== value
          })
        : [
            ...currentFields,
            {
              fieldId: field.fieldId || '',
              fieldKey: field.key || '',
              label: field.label || field.key || 'Identificação',
              dataType: field.dataType || ''
            }
          ]
      const first = nextFields[0] || null

      return {
        ...current,
        layoutJson: {
          ...current.layoutJson,
          searchFields: nextFields,
          searchFieldId: first?.fieldId || '',
          searchFieldKey: first?.fieldKey || '',
          searchFieldLabel: first?.label || '',
          searchFieldDataType: first?.dataType || ''
        }
      }
    })
  }

  function updatePrinter(field, value) {
    setRuntimePrinterDiagnostics(null)
    // Ao escolher a impressora, a linguagem e preenchida pelo modelo/driver quando der para reconhecer.
    let detectedLanguage = null
    if (field === 'printerName') {
      const discovered = (printerDiscovery.printers || []).find((printer) => (printer?.sharePath || printer?.name) === value)
      const detection = detectPrinterLanguage({
        name: discovered?.name || value,
        driverName: discovered?.driverName || '',
        portName: discovered?.portName || ''
      })
      detectedLanguage = detection.language
      setLanguageDetection(String(value || '').trim()
        ? { ...detection, printerName: value, driverName: discovered?.driverName || '' }
        : null)
    } else if (field === 'printerLanguage') {
      setLanguageDetection((current) => (current ? { ...current, overridden: current.language !== value } : current))
    }
    setDraft((current) => {
      const nextValue = field === 'connectionType'
        ? normalizePrinterConnectionType(value)
        : value
      if (detectedLanguage) {
        return {
          ...current,
          printerConfigJson: {
            ...current.printerConfigJson,
            ...FIXED_PRINTER_PROFILE,
            ...resolveLabelSize(current.printerConfigJson),
            printerName: nextValue,
            printerLanguage: detectedLanguage
          }
        }
      }

      if (field === 'connectionType' && import.meta.env.DEV) {
        console.debug('[PRINT_CONNECTION_CHANGE]', {
          previousValue: current.printerConfigJson.connectionType,
          selectedValue: nextValue
        })
      }

      return {
        ...current,
        printerConfigJson: {
          ...current.printerConfigJson,
          ...FIXED_PRINTER_PROFILE,
          ...resolveLabelSize(current.printerConfigJson),
          [field]: nextValue
        }
      }
    })
  }

  function handleSelectPrinter(printer) {
    updatePrinter('connectionType', printer.shared ? 'windows-share' : 'windows')
    updatePrinter('printerName', printer.sharePath || printer.name)
  }

  function updateLabel(field, value) {
    setDraft((current) => ({
      ...current,
      labelConfigJson: {
        ...current.labelConfigJson,
        [field]: value
      }
    }))
  }

  function resetLabelLayoutToAuto() {
    setDraft((current) => ({
      ...current,
      labelConfigJson: { ...current.labelConfigJson, printLayoutMode: 'LEGACY', editorLayout: { ...EMPTY_EDITOR_LAYOUT } }
    }))
  }

  function applyLabelSize(widthValue, heightValue) {
    const next = resolveLabelSize({ labelWidth: widthValue, labelHeight: heightValue })
    if (next.labelWidth === labelSize.labelWidth && next.labelHeight === labelSize.labelHeight) return
    const hadCustomLayout = printLayoutMode === 'FREE'
    setDraft((current) => ({
      ...current,
      printerConfigJson: { ...current.printerConfigJson, ...next },
      labelConfigJson: hadCustomLayout
        ? { ...current.labelConfigJson, printLayoutMode: 'LEGACY', editorLayout: { ...EMPTY_EDITOR_LAYOUT } }
        : current.labelConfigJson
    }))
    if (hadCustomLayout) {
      add({ type: 'info', message: 'Com o novo tamanho, as posições voltaram para o automático.' })
    }
  }

  function setLabelQr(enabled, phoneValue = null) {
    setDraft((current) => {
      const base = resolveWhatsappQrConfig(current.labelConfigJson, availableLabelFields)
      const phoneField = phoneValue
        ? availableLabelFields.find((field) => phoneValue === (field.fieldId ? `id:${field.fieldId}` : `key:${field.key}`))
        : null
      return {
        ...current,
        labelConfigJson: {
          ...current.labelConfigJson,
          printWhatsAppQrCode: Boolean(enabled),
          qr: {
            ...base,
            enabled: Boolean(enabled),
            type: 'whatsapp',
            ...(phoneField ? { phoneFieldId: phoneField.fieldId || '', phoneFieldKey: phoneField.key || '', defaultCountryCode: '55' } : {})
          }
        }
      }
    })
  }

  function setLabelQrPhoneField(value) {
    setLabelQr(true, value)
  }

  function applyLabelTemplate(templateId) {
    const template = LABEL_TEMPLATES.find((candidate) => candidate.id === templateId)
    if (!template) return
    const nameField = findLabelFieldByPattern(availableLabelFields, /nome|name/i)
    const companyField = findLabelFieldByPattern(availableLabelFields, /empresa|company|organiza|institui/i)
    const phoneField = availableLabelFields.find((field) => String(field.dataType || '').toLowerCase() === 'phone')
      || findLabelFieldByPattern(availableLabelFields, /telefone|celular|whats|phone/i)
    const emailField = findLabelFieldByPattern(availableLabelFields, /e-?mail/i)
    const picks = templateId === 'nome'
      ? [nameField]
      : templateId === 'completa'
        ? [nameField, companyField, phoneField || emailField]
        : [nameField, companyField]
    const showLabels = templateId === 'completa'
    const fields = picks
      .filter(Boolean)
      .filter((field, index, list) => list.findIndex((other) => getLabelFieldIdentity(other) === getLabelFieldIdentity(field)) === index)
      .map((field, index) => ({
        fieldId: field.fieldId || undefined,
        key: field.key,
        label: field.label,
        source: 'form',
        dataType: field.dataType,
        role: index === 0 ? 'primary' : 'secondary',
        visible: true,
        optional: !field.required,
        showLabel: showLabels && index > 0,
        labelPosition: 'above',
        order: index + 1
      }))
    const useQr = template.qr && Boolean(phoneField)

    setDraft((current) => ({
      ...current,
      labelConfigJson: {
        ...current.labelConfigJson,
        header: { showLogo: template.header, showEventName: template.header },
        showFieldLabels: showLabels,
        fields,
        printWhatsAppQrCode: useQr,
        qr: {
          ...resolveWhatsappQrConfig(current.labelConfigJson, availableLabelFields),
          enabled: useQr,
          type: 'whatsapp',
          ...(useQr ? { phoneFieldId: phoneField.fieldId || '', phoneFieldKey: phoneField.key || '', defaultCountryCode: '55' } : {})
        },
        printLayoutMode: 'LEGACY',
        editorLayout: { ...EMPTY_EDITOR_LAYOUT }
      }
    }))
    setLabelFieldsAdjusted(false)
    add({
      type: 'success',
      message: !nameField
        ? 'Modelo aplicado, mas não achamos um campo de nome no formulário. Adicione os campos no passo 4.'
        : template.qr && !phoneField
          ? 'Modelo aplicado. O formulário não tem telefone, então o QR Code ficou desligado.'
          : `Modelo "${template.label}" aplicado. Confira a prévia ao lado.`
    })
  }

  function setSelectedLabelFields(updater) {
    setDraft((current) => {
      const fields = Array.isArray(current.labelConfigJson?.fields) ? current.labelConfigJson.fields : []
      const nextFields = updater(fields).map((field, index) => ({ ...field, order: index + 1 }))
      return {
        ...current,
        labelConfigJson: { ...current.labelConfigJson, fields: nextFields }
      }
    })
  }

  function addSelectedField(formField) {
    setSelectedLabelFields((current) => {
      if (current.some((field) => getLabelFieldIdentity(field) === getLabelFieldIdentity(formField))) return current
      if (current.length >= 5) {
        add({ type: 'warning', message: 'Você pode selecionar no máximo 5 campos para a etiqueta.' })
        return current
      }
      return [...current, {
        fieldId: formField.fieldId || undefined,
        key: formField.key,
        label: formField.label,
        source: 'form',
        dataType: formField.dataType,
        role: current.length ? 'secondary' : 'primary',
        visible: true,
        optional: !formField.required,
        showLabel: draft.labelConfigJson?.showFieldLabels !== false,
        labelPosition: 'above'
      }]
    })
  }

  function removeSelectedField(formField) {
    const identity = getLabelFieldIdentity(formField)
    setSelectedLabelFields((current) => current.filter((field) => getLabelFieldIdentity(field) !== identity))
  }

  function toggleLabelField(formField, checked) {
    if (checked) addSelectedField(formField)
    else removeSelectedField(formField)
  }

  function updateSelectedFieldShowLabel(formField, checked) {
    const identity = getLabelFieldIdentity(formField)
    setSelectedLabelFields((current) => current.map((field) => (
      getLabelFieldIdentity(field) === identity
        ? { ...field, showLabel: Boolean(checked) }
        : field
    )))
  }

  function updateAllSelectedFieldLabels(checked) {
    const nextValue = Boolean(checked)

    setDraft((current) => ({
      ...current,
      labelConfigJson: {
        ...current.labelConfigJson,
        showFieldLabels: nextValue,
        fields: (Array.isArray(current.labelConfigJson?.fields) ? current.labelConfigJson.fields : [])
          .map((field) => ({
            ...field,
            showLabel: nextValue
          }))
      }
    }))
  }

  function updateLabelHeader(field, checked) {
    setDraft((current) => ({
      ...current,
      labelConfigJson: {
        ...current.labelConfigJson,
        header: {
          showLogo: current.labelConfigJson?.header?.showLogo !== false,
          showEventName: current.labelConfigJson?.header?.showEventName !== false,
          [field]: Boolean(checked)
        }
      }
    }))
  }

  function moveSelectedLabelField(formField, direction) {
    const identity = getLabelFieldIdentity(formField)
    setSelectedLabelFields((current) => {
      const ordered = [...current].sort((left, right) => Number(left.order || 0) - Number(right.order || 0))
      const currentIndex = ordered.findIndex((field) => getLabelFieldIdentity(field) === identity)
      const targetIndex = currentIndex + direction
      if (currentIndex < 0 || targetIndex < 0 || targetIndex >= ordered.length) return current
      const [moved] = ordered.splice(currentIndex, 1)
      ordered.splice(targetIndex, 0, moved)
      return ordered.map((field, index) => ({
        ...field,
        role: index === 0 ? 'primary' : (field.role === 'metadata' ? 'metadata' : 'secondary')
      }))
    })
  }

  function handleRestoreDefaults() {
    const defaults = normalizeSettings(null, selectedEvent, tenant, theme)
    setRuntimePrinterDiagnostics(null)
    setDraft(defaults)
    add({ type: 'info', message: 'O rascunho foi restaurado para o padrao deste evento.' })
  }

  function handleOpenTotem({ fullscreen = false } = {}) {
    if (!selectedTotemUrl) {
      add({ type: 'error', message: 'Selecione um evento para abrir o Totem correspondente.' })
      return
    }

    const nextWindow = window.open(selectedTotemUrl, '_blank', 'noopener,noreferrer')
    if (!nextWindow) {
      add({ type: 'error', message: 'Nao foi possivel abrir o Totem em uma nova aba.' })
      return
    }

    if (fullscreen) {
      add({ type: 'info', message: 'Totem aberto em nova aba. Use F11 no navegador para entrar em tela cheia.' })
    }
  }

  async function handleSaveDefaultLabel() {
    setDefaultLabelSaving(true)

    try {
      const { response, body } = await authorizedJsonFetch('/api/v1/admin/totem/default-label', {
        method: 'PUT',
        body: {
          labelConfigJson: draft.labelConfigJson
        }
      })

      if (isSessionExpiredResponse(response, body)) return
      if (!response.ok) {
        throw new Error(resolveApiErrorMessage(body, 'Nao foi possivel salvar a etiqueta padrão.'))
      }

      setDefaultLabelTemplate(body.data?.labelConfigJson || null)
      add({ type: 'success', message: body?.message || 'Etiqueta padrão salva com sucesso.' })
    } catch (error) {
      add({ type: 'error', message: error.message || 'Erro ao salvar a etiqueta padrão.' })
    } finally {
      setDefaultLabelSaving(false)
    }
  }

  function handleApplyDefaultLabel() {
    if (!defaultLabelTemplate) {
      add({ type: 'info', message: 'Ainda não existe uma etiqueta padrão salva para esta empresa.' })
      return
    }

    const adapted = adaptDefaultLabelConfig(defaultLabelTemplate, availableLabelFields)
    const configuredCount = Array.isArray(defaultLabelTemplate?.fields) ? defaultLabelTemplate.fields.length : 0
    const mappedCount = Array.isArray(adapted?.fields) ? adapted.fields.length : 0

    setDraft((current) => ({
      ...current,
      labelConfigJson: adapted
    }))
    setLabelFieldsAdjusted(mappedCount < configuredCount)

    add({
      type: mappedCount < configuredCount ? 'warning' : 'success',
      message: mappedCount < configuredCount
        ? 'Etiqueta padrão aplicada. Alguns campos não existem neste evento e foram ignorados. Salve o rascunho para confirmar.'
        : 'Etiqueta padrão aplicada ao rascunho deste evento. Salve o rascunho para confirmar.'
    })
  }

  async function handleCopyTotemLink() {
    if (!selectedTotemUrl) {
      add({ type: 'error', message: 'Selecione um evento para copiar o link do Totem.' })
      return
    }

    try {
      const copied = await copyToClipboard(selectedTotemUrl)
      if (!copied) {
        throw new Error('Nao foi possivel copiar o link do Totem.')
      }

      add({ type: 'success', message: 'Link do Totem copiado com sucesso.' })
    } catch (error) {
      add({ type: 'error', message: error.message || 'Nao foi possivel copiar o link do Totem.' })
    }
  }

async function handleSave() {
    if (!selectedEventId) {
      add({ type: 'error', message: 'Selecione um evento antes de salvar o Totem.' })
      return
    }

    setSaving(true)

    try {
      const printerErrors = validatePrinterDraft(draft)
      const firstPrinterError = Object.values(printerErrors)[0]

      if (firstPrinterError) {
        throw new Error(firstPrinterError)
      }

      assertNoBlobAsset(draft.layoutJson.logoUrl, 'A logo do Totem')
      assertNoBlobAsset(draft.layoutJson.faviconUrl, 'O favicon do Totem')
      assertNoBlobAsset(draft.layoutJson.backgroundImageUrl, 'A imagem de fundo do Totem')

      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/totem/eventos/${selectedEventId}`, {
        method: 'PUT',
        body: buildPayload(draft)
      })

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        throw new Error(resolveApiErrorMessage(body, 'Nao foi possivel salvar as configuracoes do Totem.'))
      }

      const normalized = normalizeSettings(body.data?.settings, body.data?.event || selectedEvent, tenant, theme)
      const availableFields = dedupeAvailableFormFields(
        (Array.isArray(body.data?.availableLabelFields) ? body.data.availableLabelFields : [])
          .filter((field) => field.source === 'form')
      )
      const sanitizedFields = sanitizeSelectedFormFields(normalized.labelConfigJson.fields, availableFields)
      const sanitized = {
        ...normalized,
        labelConfigJson: {
          ...normalized.labelConfigJson,
          fields: sanitizedFields,
          qr: resolveWhatsappQrConfig(normalized.labelConfigJson, availableFields)
        }
      }
      setAvailableLabelFields(availableFields)
      setLabelFieldsAdjusted(false)
      setSavedSettings(sanitized)
      setDraft(sanitized)
      setPublication({
        hasDraft: body.data?.publication?.hasDraft === true,
        draftSavedAt: body.data?.publication?.draftSavedAt || null,
        revision: Number(body.data?.publication?.revision || 0),
        publishedRevision: Number(body.data?.publication?.publishedRevision || 0),
        publishedAt: body.data?.publication?.publishedAt || null,
        publishedPrint: body.data?.publication?.publishedPrint || null
      })
      setRuntimePrinterDiagnostics(body.data?.settings?.printerDiagnostics || normalized.printerDiagnostics || null)
      add({ type: 'success', message: `${body?.message || 'Rascunho do Totem salvo com sucesso.'} Clique em Publicar para o Totem usar.` })
    } catch (error) {
      add({ type: 'error', message: error.message || 'Erro ao salvar o Totem.' })
    } finally {
      setSaving(false)
    }
  }

  async function handlePublish() {
    if (!selectedEventId) {
      add({ type: 'error', message: 'Selecione um evento antes de publicar o Totem.' })
      return
    }

    if (hasUnsavedChanges) {
      add({ type: 'warning', message: 'Salve o rascunho antes de publicar.' })
      return
    }

    if (!publication.hasDraft) {
      add({ type: 'info', message: 'Nao existe rascunho salvo para publicar.' })
      return
    }

    setPublishing(true)

    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/totem/eventos/${selectedEventId}/publish`, {
        method: 'POST'
      })

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        throw new Error(resolveApiErrorMessage(body, 'Nao foi possivel publicar as configuracoes do Totem.'))
      }

      const normalized = normalizeSettings(body.data?.settings, body.data?.event || selectedEvent, tenant, theme)
      const availableFields = dedupeAvailableFormFields(
        (Array.isArray(body.data?.availableLabelFields) ? body.data.availableLabelFields : [])
          .filter((field) => field.source === 'form')
      )
      const sanitizedFields = sanitizeSelectedFormFields(normalized.labelConfigJson.fields, availableFields)
      const sanitized = {
        ...normalized,
        labelConfigJson: {
          ...normalized.labelConfigJson,
          fields: sanitizedFields,
          qr: resolveWhatsappQrConfig(normalized.labelConfigJson, availableFields)
        }
      }

      setAvailableLabelFields(availableFields)
      setLabelFieldsAdjusted(false)
      setSavedSettings(sanitized)
      setDraft(sanitized)
      setPublication({
        hasDraft: body.data?.publication?.hasDraft === true,
        draftSavedAt: body.data?.publication?.draftSavedAt || null,
        revision: Number(body.data?.publication?.revision || 0),
        publishedRevision: Number(body.data?.publication?.publishedRevision || 0),
        publishedAt: body.data?.publication?.publishedAt || null,
        publishedPrint: body.data?.publication?.publishedPrint || null
      })
      setRuntimePrinterDiagnostics(body.data?.settings?.printerDiagnostics || normalized.printerDiagnostics || null)
      add({ type: 'success', message: body?.message || 'Totem publicado com sucesso.' })
    } catch (error) {
      add({ type: 'error', message: error.message || 'Erro ao publicar o Totem.' })
    } finally {
      setPublishing(false)
    }
  }

  async function handleLoadPrinters({ silent = false } = {}) {
    setPrintersLoading(true)

    try {
      const result = await listLocalPrinters()
      const discovery = result.data || result
      const printers = discovery.printers || []
      setPrinterDiscovery({ supported: true, printers, strategy: 'local-print-service' })
      if (!silent) add({ type: 'success', message: `${printers.length} impressora(s) encontrada(s) neste computador.` })
    } catch (error) {
      handleHelperPermissionFailure(error)
      if (!silent) add({ type: 'error', message: error.message || 'Erro ao consultar as impressoras.' })
    } finally {
      setPrintersLoading(false)
    }
  }

  async function handleVerifyHelper() {
    setHelperStatus((current) => ({ ...current, checking: true }))
    try {
      const result = await requestLocalHelperAccess()
      const connected = result?.status === 'online' || result?.ok === true || result?.success === true
      setHelperStatus({
        connected,
        checking: false,
        localAccessGranted: connected,
        url: `http://${result?.host || '127.0.0.1'}:${result?.port || 3210}`,
        version: result?.version || '',
        capabilities: result?.capabilities || {},
        checkedAt: new Date().toISOString(),
        errorCode: '',
        errorMessage: ''
      })
      if (connected) {
        startHelperPolling()
      }
      add({ type: connected ? 'success' : 'error', message: connected ? 'Printer Helper conectado.' : 'Printer Helper nao encontrado.' })
    } catch (error) {
      resetLocalHelperAccess()
      stopHelperPolling('permission-request-failed')
      setHelperStatus((current) => ({
        ...current,
        connected: false,
        checking: false,
        localAccessGranted: false,
        version: '',
        checkedAt: new Date().toISOString(),
        errorCode: error?.code || 'LOCAL_PRINT_HELPER_OFFLINE',
        errorMessage: error?.message || 'Printer Helper nao encontrado.'
      }))
      add({ type: 'error', message: error?.message || 'Printer Helper nao encontrado neste computador.' })
    }
  }

  async function handleTestConnection() {
    if (!selectedEventId) {
      add({ type: 'error', message: 'Selecione um evento antes de testar a conexao da impressora.' })
      return
    }

    const printerErrors = validatePrinterDraft({
      ...draft,
      useLabelPrint: true
    })
    const firstPrinterError = Object.values(printerErrors)[0]

    if (firstPrinterError) {
      add({ type: 'error', message: firstPrinterError })
      return
    }

    setTestingConnection(true)
    setRuntimePrinterDiagnostics((current) => ({
      ...(current || resolveDraftPrinterDiagnostics(draft)),
      status: 'connecting',
      message: 'Tentando abrir a conexao TCP com a impressora configurada...'
    }))

    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/totem/eventos/${selectedEventId}/printer/connection-test`, {
        method: 'POST',
        body: {
          printerConfig: buildPrinterTestPayload(draft)
        }
      })

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        const nextError = new Error(resolveApiErrorMessage(body, 'Nao foi possivel validar a comunicacao com a impressora.'))
        nextError.code = body?.code || 'TOTEM_PRINTER_CONNECTION_TEST_FAILED'
        throw nextError
      }

      const localResult = await testLocalPrinter(body.data?.printerConfig || buildPrinterTestPayload(draft))
      const nextDiagnostics = {
        ...(body.data?.diagnostics || resolveDraftPrinterDiagnostics(draft)),
        ...(localResult.data?.diagnostics || localResult.diagnostics || localResult.data || {})
      }
      setRuntimePrinterDiagnostics(nextDiagnostics)
      setDraft((current) => ({
        ...current,
        printerConfigJson: { ...current.printerConfigJson, lastTest: nextDiagnostics.lastTest || current.printerConfigJson.lastTest }
      }))
      add({
        type: localResult.success === false ? 'error' : 'success',
        message: localResult.message || 'Comunicacao realizada com sucesso.'
      })
    } catch (error) {
      handleHelperPermissionFailure(error)
      const fallbackDiagnostics = resolveDraftPrinterDiagnostics({
        ...draft,
        useLabelPrint: true
      })
      setRuntimePrinterDiagnostics(buildRuntimePrinterDiagnostics(error, fallbackDiagnostics))
      add({ type: 'error', message: error.message || 'Erro ao testar a conexao da impressora.' })
    } finally {
      setTestingConnection(false)
    }
  }

  async function handleTestPrint() {
    if (!selectedEventId) {
      add({ type: 'error', message: 'Selecione um evento antes de testar a impressora.' })
      return
    }

    const printerErrors = validatePrinterDraft({
      ...draft,
      useLabelPrint: true
    })
    const firstPrinterError = Object.values(printerErrors)[0]

    if (firstPrinterError) {
      add({ type: 'error', message: firstPrinterError })
      return
    }

    if (helperNeedsUpdateForDriver) {
      add({ type: 'error', message: 'O robô de impressão deste computador está desatualizado e ainda não imprime em impressoras comuns. Baixe e instale a versão nova.' })
      return
    }

    setTestingPrint(true)

    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/totem/eventos/${selectedEventId}/printer/test`, {
        method: 'POST',
        body: {
          printerConfig: buildPrinterTestPayload(draft)
        }
      })

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        throw new Error(resolveApiErrorMessage(body, 'Nao foi possivel imprimir a etiqueta de teste.'))
      }

      const localResult = await printLocalJob(body.data?.printJob, { source: 'admin-test' })
      const sentSpec = body.data?.printJob?.renderSpec || null
      const sentElements = sentSpec?.elements || []
      const qrStatus = sentSpec?.diagnostics?.qrStatus
      const qrNotes = []
      if (!sentElements.some((element) => element?.type === 'qr') && !String(localResult.message || '').includes('QR Code')) {
        if (qrStatus === 'disabled' || draft.labelConfigJson?.printWhatsAppQrCode === false) {
          qrNotes.push('O QR Code não saiu porque está desligado: na aba Etiqueta, ligue “Adicionar QR Code do WhatsApp”, salve e publique.')
        } else if (sentSpec) {
          qrNotes.push('O QR Code não saiu: confira na aba Etiqueta qual campo de telefone ele usa.')
        }
      }
      if (qrNotes.length && hasUnsavedChanges) {
        qrNotes.push('Atenção: o teste usa a etiqueta salva. Salve o rascunho para testar as mudanças feitas agora.')
      }
      if (qrNotes.length) localResult.message = [localResult.message, ...qrNotes].filter(Boolean).join(' ')
      setRuntimePrinterDiagnostics({
        ...(body.data?.diagnostics || resolveDraftPrinterDiagnostics(draft)),
        ...(localResult.data?.diagnostics || localResult.diagnostics || {}),
        status: 'connected',
        message: localResult.message || 'Etiqueta de teste impressa localmente.'
      })
      add({ type: 'success', message: localResult.message || 'Etiqueta de teste impressa localmente.' })
    } catch (error) {
      handleHelperPermissionFailure(error)
      const fallbackDiagnostics = resolveDraftPrinterDiagnostics({
        ...draft,
        useLabelPrint: true
      })
      setRuntimePrinterDiagnostics(buildRuntimePrinterDiagnostics(error, fallbackDiagnostics))
      add({ type: 'error', message: error.message || 'Erro ao imprimir a etiqueta de teste.' })
    } finally {
      setTestingPrint(false)
    }
  }

  const normalizedConnectionType = normalizePrinterConnectionType(draft.printerConfigJson?.connectionType)

  useEffect(() => {
    if (helperStatus.connected && !printerDiscovery.printers?.length) {
      handleLoadPrinters({ silent: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [helperStatus.connected])

  // Cartoes de impressora: todas as impressoras do Windows, com a linguagem reconhecida pelo driver.
  const printerCards = useMemo(() => {
    const selectedName = String(draft.printerConfigJson?.printerName || '').trim()
    return (Array.isArray(printerDiscovery.printers) ? printerDiscovery.printers : [])
      .filter((printer) => printer?.name)
      .map((printer) => {
        const value = printer.sharePath || printer.name
        const detection = detectPrinterLanguage({ name: printer.name, driverName: printer.driverName, portName: printer.portName })
        return {
          value,
          source: printer,
          name: printer.name,
          detail: [printer.shared ? 'Compartilhada' : 'Neste computador', printer.portName, printer.driverName].filter(Boolean).join(' · '),
          language: detection.language,
          notLabelPrinter: detection.notLabelPrinter,
          regularPrinter: Boolean(detection.regularPrinter),
          selected: normalizedConnectionType !== 'ip' && selectedName === value
        }
      })
      .sort((left, right) => printerCardRank(right) - printerCardRank(left))
  }, [printerDiscovery.printers, draft.printerConfigJson?.printerName, normalizedConnectionType])

  const printerValidationErrors = validatePrinterDraft(draft)
  const printerDiagnostics = resolveDraftPrinterDiagnostics(
    draft,
    runtimePrinterDiagnostics
  )
  const showIpFields = normalizedConnectionType === 'ip'
  const canTestConnection = Boolean(helperStatus.connected && !Object.keys(validatePrinterDraft({
    ...draft,
    useLabelPrint: true
  })).length)
  const canTestPrint = Boolean(canTestConnection)
  const customPrintLayoutReady = Boolean(
    draft.labelConfigJson?.editorLayout?.enabled
    && Array.isArray(draft.labelConfigJson?.editorLayout?.elements)
    && draft.labelConfigJson.editorLayout.elements.length > 0
  )
  const printLayoutMode = String(draft.labelConfigJson?.printLayoutMode || 'LEGACY').toUpperCase() === 'FREE'
    ? 'FREE'
    : 'LEGACY'

  const labelSize = resolveLabelSize(draft.printerConfigJson)
  const labelSizeIsCustom = labelSizeCustomOpen || !LABEL_SIZE_PRESETS.some((preset) => preset.width === labelSize.labelWidth && preset.height === labelSize.labelHeight)
  const labelCanCustomize = !['ZPL', 'EPL', 'ESCPOS'].includes(normalizePrinterLanguage(draft.printerConfigJson?.printerLanguage))

  const selectedLabelFields = (Array.isArray(draft.labelConfigJson?.fields)
    ? draft.labelConfigJson.fields
    : [])
  const identificationMode = normalizeIdentificationMode(draft.layoutJson?.identificationMode)
  const scannerModeEnabled = identificationMode !== 'SEARCH'
  const searchModeEnabled = identificationMode !== 'SCANNER'
  const numericSearchFields = availableLabelFields.filter(isNumericSearchField)
  const configuredSearchFields = Array.isArray(draft.layoutJson?.searchFields) && draft.layoutJson.searchFields.length
    ? draft.layoutJson.searchFields
    : (draft.layoutJson?.searchFieldId || draft.layoutJson?.searchFieldKey
        ? [{
            fieldId: draft.layoutJson.searchFieldId || '',
            fieldKey: draft.layoutJson.searchFieldKey || '',
            label: draft.layoutJson.searchFieldLabel || '',
            dataType: draft.layoutJson.searchFieldDataType || ''
          }]
        : [])
  const selectedSearchFieldValues = new Set(configuredSearchFields.map((field) => (
    field?.fieldId ? `id:${field.fieldId}` : `key:${field?.fieldKey || field?.key || ''}`
  )))
  const selectedSearchFields = numericSearchFields.filter((field) => selectedSearchFieldValues.has(getSearchFieldValue(field)))
  const searchFieldSummary = selectedSearchFields.length
    ? selectedSearchFields.map((field) => field.label || field.key).join(', ')
    : 'nenhum campo selecionado'
  const whatsappPhoneFieldOptions = availableLabelFields
    .filter((field) => String(field.dataType || '').toLowerCase() === 'phone')
    .map((field) => ({
      value: field.fieldId ? `id:${field.fieldId}` : `key:${field.key}`,
      label: field.label || field.key
    }))
  const selectedWhatsappPhoneField = draft.labelConfigJson?.qr?.phoneFieldId
    ? `id:${draft.labelConfigJson.qr.phoneFieldId}`
    : (draft.labelConfigJson?.qr?.phoneFieldKey
        ? `key:${draft.labelConfigJson.qr.phoneFieldKey}`
        : '')
  const hasUnsavedChanges = useMemo(() => {
    try {
      return JSON.stringify(buildPayload(draft)) !== JSON.stringify(buildPayload(savedSettings))
    } catch {
      return false
    }
  }, [draft, savedSettings])

  const helperNeedsUpdateForDriver = Boolean(
    helperStatus.connected
    && String(draft.printerConfigJson?.printerLanguage || '').toUpperCase() === 'DRIVER'
    && !helperStatus.capabilities?.driverImagePrint
  )
  const neverPublished = Boolean(selectedEventId && !settingsLoading && publication.publishedRevision === 0)
  const publishState = hasUnsavedChanges
    ? { tone: 'amber', title: 'Alterações não salvas', detail: 'Salve o rascunho para não perder as mudanças.' }
    : publication.hasDraft
      ? { tone: 'blue', title: 'Rascunho pronto para publicar', detail: `Salvo em ${formatTimestamp(publication.draftSavedAt)}. O Totem ainda usa a versão anterior.` }
      : neverPublished
        ? { tone: 'amber', title: 'Ainda não publicado', detail: 'Salve o rascunho e clique em Publicar para o Totem usar esta configuração.' }
        : { tone: 'green', title: 'Publicado', detail: `Publicado em ${formatTimestamp(publication.publishedAt)}. Edite qualquer etapa para começar uma nova versão.` }
  const draftPrinterLabel = describePrinterTarget(draft.useLabelPrint, draft.printerConfigJson)
  const publishedPrinterLabel = publication.publishedPrint
    ? describePrinterTarget(publication.publishedPrint.useLabelPrint, publication.publishedPrint)
    : ''
  const printerPendingPublish = Boolean(selectedEventId && !settingsLoading && (
    neverPublished || (publication.publishedPrint && draftPrinterLabel !== publishedPrinterLabel)
  ))

  const readinessItems = [
    {
      key: 'identification',
      label: 'Check-in',
      ok: !searchModeEnabled || selectedSearchFields.length > 0,
      detail: !searchModeEnabled || selectedSearchFields.length > 0
        ? (IDENTIFICATION_MODE_OPTIONS.find((option) => option.value === identificationMode)?.short || 'Configurado')
        : 'Escolha o campo da busca'
    },
    {
      key: 'label',
      label: 'Etiqueta',
      ok: !draft.useLabelPrint || selectedLabelFields.length > 0,
      neutral: !draft.useLabelPrint,
      detail: !draft.useLabelPrint ? 'Desligada' : selectedLabelFields.length ? `${selectedLabelFields.length} campo(s)` : 'Escolha os campos'
    },
    ...(draft.useLabelPrint ? [{
      key: 'printer',
      label: 'Impressora',
      ok: Boolean(helperStatus.connected),
      detail: helperStatus.connected ? 'Robô conectado' : 'Robô não encontrado'
    }] : []),
    {
      key: 'publish',
      label: 'Totem',
      ok: publishState.tone === 'green',
      detail: publishState.tone === 'green' ? 'Publicado' : 'Falta publicar'
    }
  ]
  const readinessPending = readinessItems.filter((item) => !item.ok).length

  useEffect(() => {
    setEventSwitchGuard(
      hasUnsavedChanges,
      'Existem alteracoes nao salvas no Totem. Deseja trocar de evento e descartar essas alteracoes?'
    )

    return () => setEventSwitchGuard(false)
  }, [hasUnsavedChanges, setEventSwitchGuard])

  return (
    <Layout
      title={route.title}
      breadcrumb={route.breadcrumb}
      activeKey={activeKey}
      onNavigate={navigateTo}
      onLogout={onLogout}
      hideTopbarPageMeta
    >
      {eventsLoading ? (
        <TotemPageSkeleton />
      ) : (
        <section className="totem-page cp-page">
          <header className="cp-head">
            <div className="cp-head__copy">
              <p className="cp-eyebrow">Autoatendimento</p>
              <h1>Totem</h1>
              <p className="cp-head__sub">
                {selectedEvent
                  ? <>Configure o terminal de check-in e a etiqueta de <strong>{selectedEvent.name}</strong>.</>
                  : 'Configure o terminal de check-in e a etiqueta do evento.'}
              </p>
            </div>

            {selectedEvent && selectedTotemUrl ? (
              <div className="cp-head__links">
                <button type="button" className="cp-btn cp-btn--ghost" onClick={handleCopyTotemLink}>
                  <CredIcon name="copy" />
                  Copiar link
                </button>
                <button type="button" className="cp-btn cp-btn--ghost" onClick={() => handleOpenTotem()}>
                  <CredIcon name="external" />
                  Abrir Totem
                </button>
                <button type="button" className="cp-btn cp-btn--ghost" onClick={() => handleOpenTotem({ fullscreen: true })} title="Abre o Totem em tela cheia">
                  <CredIcon name="expand" />
                  <span className="cp-hide-sm">Tela cheia</span>
                </button>
              </div>
            ) : null}
          </header>

          {(loadError || eventsError) ? (
            <Card className="totem-shell-card">
              <div className="totem-error-state">
                <strong>Nao foi possivel carregar o modulo Totem.</strong>
                <p>{loadError || eventsError}</p>
                <Button variant="secondary" onClick={() => window.location.reload()}>Tentar novamente</Button>
              </div>
            </Card>
          ) : null}

          {!events.length ? (
            <Card className="totem-shell-card">
              <EmptyState
                title="Nenhum evento encontrado"
                description="Crie pelo menos um evento antes de configurar o terminal de autoatendimento."
                action={<Button onClick={() => navigateTo('/eventos')}>Abrir Eventos</Button>}
              />
            </Card>
          ) : null}

          {events.length && !selectedEventId ? (
            <Card className="totem-shell-card">
              <EmptyState
                title="Selecione um evento"
                description="Cada evento tem a própria tela de Totem, etiqueta e impressora."
              />
            </Card>
          ) : null}

          {selectedEventId && selectedEvent ? (
            <div className="totem-workspace">
              <div className={`cp-bar cp-bar--${publishState.tone}`}>
                <div className="cp-bar__state">
                  <span className="cp-bar__dot" aria-hidden="true" />
                  <div>
                    <strong>{publishState.title}</strong>
                    <span>{publishState.detail}</span>
                  </div>
                </div>

                <div className="cp-bar__actions">
                  <button
                    type="button"
                    className="cp-btn cp-btn--quiet"
                    onClick={handleRestoreDefaults}
                    disabled={saving || publishing || settingsLoading}
                    title="Volta para a configuração padrão do Totem"
                  >
                    <CredIcon name="undo" />
                    <span className="cp-hide-sm">Restaurar padrão</span>
                  </button>
                  <button
                    type="button"
                    className="cp-btn cp-btn--ghost"
                    onClick={handleSave}
                    disabled={!(hasUnsavedChanges || (neverPublished && !publication.hasDraft)) || saving || publishing || settingsLoading}
                  >
                    <CredIcon name="save" />
                    {saving ? 'Salvando...' : 'Salvar rascunho'}
                  </button>
                  <button
                    type="button"
                    className="cp-btn cp-btn--primary"
                    onClick={handlePublish}
                    disabled={hasUnsavedChanges || !publication.hasDraft || saving || publishing || settingsLoading}
                    title={hasUnsavedChanges ? 'Salve o rascunho antes de publicar' : !publication.hasDraft ? 'Nada novo para publicar' : 'Publicar no Totem'}
                  >
                    <CredIcon name="send" />
                    {publishing ? 'Publicando...' : 'Publicar'}
                  </button>
                </div>
              </div>

              <div className={`totem-ready ${readinessPending ? '' : 'is-ready'}`}>
                <strong className="totem-ready__title">
                  {readinessPending ? `Falta ${readinessPending} ${readinessPending === 1 ? 'passo' : 'passos'} para o Totem ficar pronto` : 'Totem pronto para usar'}
                </strong>
                <div className="totem-ready__items">
                  {readinessItems.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={`totem-ready__item ${item.ok ? (item.neutral ? 'is-neutral' : 'is-ok') : 'is-pending'}`}
                      onClick={() => { if (item.key !== 'publish') setActiveEditorSection(item.key) }}
                      disabled={item.key === 'publish'}
                    >
                      <span className="totem-ready__mark" aria-hidden="true">{item.ok ? '✓' : '!'}</span>
                      <span>{item.label}: <b>{item.detail}</b></span>
                    </button>
                  ))}
                </div>
              </div>

              <nav className="cp-tabs totem-tabs" role="tablist" aria-label="Etapas de configuração do Totem">
                {TOTEM_EDITOR_SECTIONS.map((section) => (
                  <button
                    key={section.key}
                    type="button"
                    role="tab"
                    aria-selected={activeEditorSection === section.key}
                    className={`cp-tab ${activeEditorSection === section.key ? 'is-active' : ''}`}
                    onClick={() => setActiveEditorSection(section.key)}
                  >
                    <span className="cp-tab__icon"><CredIcon name={section.icon} /></span>
                    <span className="cp-tab__text">
                      <strong>{section.label}</strong>
                      <small>{section.hint}</small>
                    </span>
                  </button>
                ))}
              </nav>

              <div className={`totem-editor-layout ${activeEditorSection === 'label' ? 'is-label-studio' : ''}`}>
                <div className="totem-editor-main">
                  {activeEditorSection === 'experience' ? (
                    <Card className="totem-shell-card totem-experience-editor">
                      <div className="totem-section-head totem-section-head--compact">
                        <span className="totem-section-head__eyebrow">Experiência</span>
                        <h2>O que o participante lê</h2>
                        <p>Os textos já vêm prontos. Mude só se quiser.</p>
                      </div>

                      <section className="totem-experience-section">
                        <div className="totem-experience-section__head">
                          <span>01</span>
                          <div>
                            <strong>Tela inicial</strong>
                            <small>O que aparece quando ninguém está usando o Totem.</small>
                          </div>
                        </div>

                        <div className="totem-form-grid totem-form-grid--two">
                          <Input label="Texto pequeno acima do título" value={draft.layoutJson.welcomeLabel} onChange={(event) => updateLayout('welcomeLabel', event.target.value)} placeholder="Autoatendimento" />
                          <Input label="Título principal" value={draft.layoutJson.welcomeTitle} onChange={(event) => updateLayout('welcomeTitle', event.target.value)} placeholder="Escaneie seu QR Code" />
                        </div>

                        <div className="totem-experience-intro-grid">
                          <Textarea label="Instrução" value={draft.layoutJson.welcomeDescription} onChange={(event) => updateLayout('welcomeDescription', event.target.value)} placeholder="Aponte o QR Code gerado no credenciamento para registrar sua entrada." rows={3} />
                          <Input label="Texto do botão de busca" value={draft.layoutJson.actionButtonLabel} onChange={(event) => updateLayout('actionButtonLabel', event.target.value)} placeholder="Buscar" />
                        </div>
                      </section>

                      <div className="totem-experience-divider" />

                      <section className="totem-experience-section">
                        <div className="totem-experience-section__head">
                          <span>02</span>
                          <div>
                            <strong>Mensagens depois da leitura</strong>
                            <small>Aparecem por alguns segundos, conforme o resultado.</small>
                          </div>
                        </div>

                        <div className="totem-experience-feedback-grid">
                          <label className="totem-experience-feedback-field">
                            <span className="totem-experience-feedback-field__type is-processing">Enquanto procura</span>
                            <Input label="Mensagem" value={draft.layoutJson.processingMessage} onChange={(event) => updateLayout('processingMessage', event.target.value)} placeholder="Processando leitura..." />
                          </label>

                          <label className="totem-experience-feedback-field">
                            <span className="totem-experience-feedback-field__type is-success">Deu certo</span>
                            <Input label="Mensagem" value={draft.layoutJson.successMessage} onChange={(event) => updateLayout('successMessage', event.target.value)} placeholder="Entrada registrada com sucesso." />
                          </label>

                          <label className="totem-experience-feedback-field">
                            <span className="totem-experience-feedback-field__type is-duplicate">Já tinha entrado</span>
                            <Input label="Mensagem" value={draft.layoutJson.alreadyCheckedInMessage} onChange={(event) => updateLayout('alreadyCheckedInMessage', event.target.value)} placeholder="Participante já realizou entrada." />
                          </label>

                          <label className="totem-experience-feedback-field">
                            <span className="totem-experience-feedback-field__type is-error">Não encontrado</span>
                            <Input label="Mensagem" value={draft.layoutJson.invalidQrMessage} onChange={(event) => updateLayout('invalidQrMessage', event.target.value)} placeholder="QR Code não encontrado." />
                          </label>
                        </div>
                      </section>

                      <div className="totem-experience-divider" />

                      <section className="totem-experience-section totem-experience-section--footer">
                        <div className="totem-experience-section__head">
                          <span>03</span>
                          <div>
                            <strong>Rodapé (opcional)</strong>
                            <small>Uma linha no fim da tela, como um aviso ou site.</small>
                          </div>
                        </div>

                        <div className="totem-experience-footer-grid">
                          <Textarea label="Texto do rodapé" value={draft.layoutJson.footerText} onChange={(event) => updateLayout('footerText', event.target.value)} placeholder="Texto opcional do rodapé" rows={2} />

                          <div className="totem-experience-footer-toggle">
                            <CheckboxField
                              label="Exibir rodapé"
                              description="Desligado, o rodapé não aparece no Totem."
                              checked={Boolean(draft.layoutJson.showFooter)}
                              onChange={(checked) => updateLayout('showFooter', checked)}
                            />
                          </div>
                        </div>
                      </section>
                    </Card>
                  ) : null}

                  {activeEditorSection === 'appearance' ? (
                    <Card className="totem-shell-card totem-appearance-editor">
                      <div className="totem-section-head totem-section-head--compact">
                        <span className="totem-section-head__eyebrow">Aparência</span>
                        <h2>Identidade visual do Totem</h2>
                        <p>Defina nomes, marca, imagens e cores. A pré-visualização acompanha as alterações enquanto você edita.</p>
                      </div>

                      <section className="totem-appearance-section">
                        <div className="totem-appearance-section__head">
                          <span>01</span>
                          <div>
                            <strong>Identificação exibida</strong>
                            <small>Os nomes que aparecem no cabeçalho do terminal.</small>
                          </div>
                        </div>

                        <div className="totem-form-grid totem-form-grid--two">
                          <Input label="Nome da empresa" value={draft.layoutJson.companyDisplayName} onChange={(event) => updateLayout('companyDisplayName', event.target.value)} placeholder={tenant?.settings?.brandingSettings?.companyName || tenant?.name || 'Empresa Teste'} />
                          <Input label="Nome do evento" value={draft.layoutJson.eventDisplayName} onChange={(event) => updateLayout('eventDisplayName', event.target.value)} placeholder={selectedEvent?.name || 'Nome do evento'} />
                        </div>

                        <div className="totem-header-style-editor">
                          <div className="totem-header-style-editor__head">
                            <div>
                              <strong>Estilo do cabeçalho</strong>
                              <small>Escolha como a marca aparece na faixa superior do Totem.</small>
                            </div>
                            <span>Prévia imediata</span>
                          </div>

                          <div className="totem-header-style-editor__modes" role="group" aria-label="Estilo do cabeçalho">
                            {HEADER_STYLE_OPTIONS.map((option) => {
                              const selected = (draft.layoutJson.headerStyle || 'minimal') === option.value
                              return (
                                <button
                                  key={option.value}
                                  type="button"
                                  className={`totem-header-style-card ${selected ? 'is-current' : ''}`}
                                  aria-pressed={selected}
                                  onClick={() => updateLayout('headerStyle', option.value)}
                                >
                                  <span className="totem-header-style-card__mark" />
                                  <span>
                                    <strong>{option.label}</strong>
                                    <small>{option.description}</small>
                                  </span>
                                  {selected ? <b>Selecionado</b> : null}
                                </button>
                              )
                            })}
                          </div>

                          {(draft.layoutJson.headerStyle || 'minimal') === 'logo-highlight' ? (
                            <div className="totem-header-logo-size">
                              <div>
                                <strong>Tamanho da logo</strong>
                                <small>Escolha um tamanho fixo. O cabeçalho ajusta a altura automaticamente.</small>
                              </div>

                              <div className="totem-header-logo-size__options" role="group" aria-label="Tamanho da logo em destaque">
                                {HEADER_LOGO_SIZE_OPTIONS.map((option) => {
                                  const selected = (draft.layoutJson.headerLogoSize || 'medium') === option.value
                                  return (
                                    <button
                                      key={option.value}
                                      type="button"
                                      className={selected ? 'is-current' : ''}
                                      aria-pressed={selected}
                                      onClick={() => updateLayout('headerLogoSize', option.value)}
                                    >
                                      <strong>{option.label}</strong>
                                      <small>{option.description}</small>
                                    </button>
                                  )
                                })}
                              </div>

                              {!sanitizeAssetUrl(draft.layoutJson.logoUrl) ? (
                                <p className="totem-header-logo-size__warning">
                                  Envie uma logo em “Marca e imagens”. Sem logo, o Totem volta automaticamente para o cabeçalho Minimalista.
                                </p>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </section>

                      <div className="totem-appearance-divider" />

                      <section className="totem-appearance-section">
                        <div className="totem-appearance-section__head">
                          <span>02</span>
                          <div>
                            <strong>Marca e imagens</strong>
                            <small>Arquivos usados no cabeçalho, navegador e fundo do Totem.</small>
                          </div>
                        </div>

                        <div className="totem-appearance-assets">
                          <div className="totem-appearance-assets__item">
                            <Upload label="Logo do evento" description="PNG ou SVG com fundo transparente recomendado." value={draft.layoutJson.logoUrl} onChange={(value) => updateLayout('logoUrl', value)} helperText="Exibida no topo do terminal." />
                          </div>

                          <div className="totem-appearance-assets__item">
                            <Upload label="Ícone do navegador" description="ICO, PNG ou SVG." value={draft.layoutJson.faviconUrl} onChange={(value) => updateLayout('faviconUrl', value)} helperText="Usado na aba quando o Totem estiver aberto." />
                          </div>

                          <div className="totem-appearance-assets__item totem-appearance-assets__item--wide">
                            <Upload label="Imagem de fundo" description="Opcional. Use uma imagem horizontal com boa resolução." value={draft.layoutJson.backgroundImageUrl} onChange={(value) => updateLayout('backgroundImageUrl', value)} helperText="Sem imagem, o Totem utiliza apenas as cores configuradas abaixo." />
                          </div>
                        </div>
                      </section>

                      <div className="totem-appearance-divider" />

                      <section className="totem-appearance-section">
                        <div className="totem-appearance-section__head">
                          <span>03</span>
                          <div>
                            <strong>Cores do terminal</strong>
                            <small>Escolha um tema pronto. Se quiser, ajuste cada cor depois.</small>
                          </div>
                        </div>

                        <div className="ap-themes" role="radiogroup" aria-label="Temas prontos">
                          {TOTEM_THEME_PRESETS.map((preset) => {
                            const active = Object.entries(preset.colors).every(([key, value]) => String(draft.layoutJson[key] || '').toUpperCase() === value)
                            return (
                              <button key={preset.id} type="button" role="radio" aria-checked={active} className={`ap-theme ${active ? 'is-active' : ''}`} onClick={() => applyThemePreset(preset)}>
                                <span className="ap-theme__swatch" style={{ background: preset.colors.backgroundColor }}>
                                  <i style={{ background: preset.colors.primaryColor }} />
                                  <i style={{ background: preset.colors.scannerColor }} />
                                  <i style={{ background: preset.colors.keypadKeyColor }} />
                                </span>
                                <strong>{preset.label}</strong>
                              </button>
                            )
                          })}
                        </div>

                        <details className="ls-more ap-colors-more">
                          <summary>Ajustar cada cor</summary>
                        <div className="totem-appearance-color-columns">
                          <div className="totem-appearance-color-group">
                            <div className="totem-appearance-color-group__head">
                              <strong>Base</strong>
                              <small>Estrutura e fundo.</small>
                            </div>
                            <div className="totem-appearance-color-group__fields">
                              <ColorPicker label="Principal" value={draft.layoutJson.primaryColor} onChange={(value) => updateLayout('primaryColor', value)} />
                              <ColorPicker label="Secundária" value={draft.layoutJson.secondaryColor} onChange={(value) => updateLayout('secondaryColor', value)} />
                              <ColorPicker label="Fundo" value={draft.layoutJson.backgroundColor} onChange={(value) => updateLayout('backgroundColor', value)} />
                              <Input label="Opacidade da imagem" type="number" min="0" max="1" step="0.05" value={draft.layoutJson.overlayOpacity} onChange={(event) => updateLayout('overlayOpacity', event.target.value)} placeholder="0.82" />
                            </div>
                          </div>

                          <div className="totem-appearance-color-group">
                            <div className="totem-appearance-color-group__head">
                              <strong>Interface</strong>
                              <small>Leitura e ações principais.</small>
                            </div>
                            <div className="totem-appearance-color-group__fields">
                              <ColorPicker label="Botão" value={draft.layoutJson.buttonColor} onChange={(value) => updateLayout('buttonColor', value)} />
                              <ColorPicker label="Texto" value={draft.layoutJson.textColor} onChange={(value) => updateLayout('textColor', value)} />
                              <ColorPicker label="Cabeçalho" value={draft.layoutJson.headerColor} onChange={(value) => updateLayout('headerColor', value)} />
                            </div>
                          </div>

                          <div className="totem-appearance-color-group">
                            <div className="totem-appearance-color-group__head">
                              <strong>Operação</strong>
                              <small>Scanner e estado do terminal.</small>
                            </div>
                            <div className="totem-appearance-color-group__fields">
                              <ColorPicker label="Scanner" value={draft.layoutJson.scannerColor} onChange={(value) => updateLayout('scannerColor', value)} />
                              <ColorPicker label="Status online" value={draft.layoutJson.onlineStatusColor} onChange={(value) => updateLayout('onlineStatusColor', value)} />
                            </div>
                          </div>
                        </div>

                        <div className="totem-appearance-search-colors">
                          <div className="totem-appearance-search-colors__head">
                            <div>
                              <strong>Busca e teclado</strong>
                              <small>Personalize os elementos usados nos modos Busca e Híbrido.</small>
                            </div>
                            <span>Aplicação imediata no preview</span>
                          </div>

                          <div className="totem-appearance-search-colors__grid">
                            <ColorPicker label="Fundo do campo" value={draft.layoutJson.searchInputBackgroundColor} onChange={(value) => updateLayout('searchInputBackgroundColor', value)} />
                            <ColorPicker label="Texto do campo" value={draft.layoutJson.searchInputTextColor} onChange={(value) => updateLayout('searchInputTextColor', value)} />
                            <ColorPicker label="Fundo das teclas" value={draft.layoutJson.keypadKeyColor} onChange={(value) => updateLayout('keypadKeyColor', value)} />
                            <ColorPicker label="Texto das teclas" value={draft.layoutJson.keypadKeyTextColor} onChange={(value) => updateLayout('keypadKeyTextColor', value)} />
                            <ColorPicker label="Ações do teclado" value={draft.layoutJson.keypadActionColor} onChange={(value) => updateLayout('keypadActionColor', value)} />
                          </div>
                        </div>
                        </details>
                      </section>
                    </Card>
                  ) : null}

                  {activeEditorSection === 'identification' ? (
                    <Card className="totem-shell-card ls-card id-card">
                      <section className="ls-step">
                        <header className="ls-step__head">
                          <span className="ls-step__num">1</span>
                          <div>
                            <strong>Como o participante faz o check-in?</strong>
                            <small>Escolha uma opção. Dá para mudar quando quiser.</small>
                          </div>
                        </header>
                        <div className="id-modes" role="radiogroup" aria-label="Como o participante faz o check-in">
                          {IDENTIFICATION_MODE_OPTIONS.map((option) => {
                            const selected = identificationMode === option.value
                            return (
                              <button
                                key={option.value}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                className={`id-mode ${selected ? 'is-active' : ''}`}
                                onClick={() => updateIdentificationMode(option.value)}
                              >
                                <span className="id-mode__top">
                                  <span className="id-mode__icon"><CredIcon name={option.icon} /></span>
                                  <span className="id-mode__radio" aria-hidden="true" />
                                </span>
                                <strong>{option.label}{option.recommended ? <span className="id-mode__badge">Recomendado</span> : null}</strong>
                                <small>{option.description}</small>
                              </button>
                            )
                          })}
                        </div>
                      </section>

                      {searchModeEnabled ? (
                        <section className="ls-step">
                          <header className="ls-step__head">
                            <span className="ls-step__num">2</span>
                            <div>
                              <strong>O que o participante digita?</strong>
                              <small>Escolha um ou mais campos do formulário. O Totem procura o número digitado em todos eles.</small>
                            </div>
                          </header>
                          {numericSearchFields.length ? (
                            <>
                              <div className="ls-chips">
                                {numericSearchFields.map((field) => {
                                  const value = getSearchFieldValue(field)
                                  const selected = selectedSearchFieldValues.has(value)
                                  return (
                                    <button
                                      key={value}
                                      type="button"
                                      className={`ls-chip ${selected ? 'is-active' : ''}`}
                                      onClick={() => toggleSearchField(field)}
                                      aria-pressed={selected}
                                    >
                                      <span className="ls-chip__check" aria-hidden="true">{selected ? '✓' : ''}</span>
                                      {field.label || field.key}
                                    </button>
                                  )
                                })}
                              </div>
                              {!selectedSearchFields.length ? (
                                <p className="ls-hint is-warning" role="alert">Escolha pelo menos um campo, senão a busca não funciona.</p>
                              ) : null}
                            </>
                          ) : (
                            <p className="ls-hint is-warning">
                              O formulário deste evento não tem nenhum campo de número (CPF, telefone, código…). Adicione um no formulário e publique.
                            </p>
                          )}
                        </section>
                      ) : null}

                      <details className="ls-more">
                        <summary>Mudar os textos desta tela</summary>
                        <div className="id-texts">
                          {scannerModeEnabled ? (
                            <div className="id-texts__group">
                              <strong>Área do QR Code</strong>
                              <div className="totem-form-grid totem-form-grid--two">
                                <Input label="Etiqueta pequena" value={draft.layoutJson.scannerEyebrow} onChange={(event) => updateLayout('scannerEyebrow', event.target.value)} placeholder="Scanner USB" />
                                <Input label="Título" value={draft.layoutJson.scannerHeadline} onChange={(event) => updateLayout('scannerHeadline', event.target.value)} placeholder="Scanner físico ativo" />
                                <Input label="Instrução" value={draft.layoutJson.scannerReadyMessage} onChange={(event) => updateLayout('scannerReadyMessage', event.target.value)} placeholder="Aproxime o QR Code do leitor." />
                                <label className="totem-select-field">
                                  <span>Estilo da moldura</span>
                                  <Select value={draft.layoutJson.scannerStyle} onChange={(value) => updateLayout('scannerStyle', value)} options={SCANNER_STYLE_OPTIONS} placeholder="" />
                                </label>
                              </div>
                            </div>
                          ) : null}

                          {searchModeEnabled ? (
                            <div className="id-texts__group">
                              <strong>Área de digitar</strong>
                              <small>Escreva <code>{'{campos}'}</code> para mostrar o nome dos campos escolhidos, como "Telefone".</small>
                              <div className="totem-form-grid totem-form-grid--two">
                                {identificationMode === 'SEARCH' ? (
                                  <>
                                    <Input label="Título principal" value={draft.layoutJson.welcomeTitle} onChange={(event) => updateLayout('welcomeTitle', event.target.value)} placeholder="Digite sua identificação" />
                                    <Input label="Texto acima do campo" value={draft.layoutJson.searchSectionLabel} onChange={(event) => updateLayout('searchSectionLabel', event.target.value)} placeholder="Busca por {campos}" />
                                    <div style={{ gridColumn: '1 / -1' }}>
                                      <Textarea label="Texto abaixo do título" value={draft.layoutJson.searchDescription} onChange={(event) => updateLayout('searchDescription', event.target.value)} placeholder="Use o teclado abaixo. A busca será feita por {campos}." rows={2} />
                                    </div>
                                  </>
                                ) : (
                                  <div style={{ gridColumn: '1 / -1' }}>
                                    <Input label="Texto acima da busca" value={draft.layoutJson.manualSearchLabel} onChange={(event) => updateLayout('manualSearchLabel', event.target.value)} placeholder="Ou use a busca manual" />
                                  </div>
                                )}
                                <Input label="Texto dentro do campo" value={draft.layoutJson.manualSearchPlaceholder} onChange={(event) => updateLayout('manualSearchPlaceholder', event.target.value)} placeholder="Digite CPF, telefone ou código" />
                                <Input label="Texto abaixo do teclado" value={draft.layoutJson.searchHint} onChange={(event) => updateLayout('searchHint', event.target.value)} placeholder="Busca por {campos}. Somente números." />
                              </div>
                            </div>
                          ) : null}
                        </div>
                      </details>
                    </Card>
                  ) : null}

                  {activeEditorSection === 'label' ? (
                    <div className="totem-label-studio">
                      <section className={`ls-switch ${draft.useLabelPrint ? 'is-on' : ''}`}>
                        <span className="ls-switch__icon"><CredIcon name="printer" /></span>
                        <div className="ls-switch__copy">
                          <strong>Imprimir etiqueta no check-in</strong>
                          <small>{draft.useLabelPrint
                            ? 'Ligado: depois de cada entrada, a etiqueta sai na impressora do Totem.'
                            : 'Desligado: o Totem só registra a entrada, sem imprimir.'}</small>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(draft.useLabelPrint)}
                          className={`ls-toggle ${draft.useLabelPrint ? 'is-on' : ''}`}
                          onClick={() => {
                            setRuntimePrinterDiagnostics(null)
                            setDraft((current) => ({ ...current, useLabelPrint: !current.useLabelPrint }))
                          }}
                        >
                          <span />
                        </button>
                      </section>

                      <Card className="totem-shell-card ls-card">
                        <section className="ls-step">
                          <header className="ls-step__head">
                            <span className="ls-step__num">1</span>
                            <div>
                              <strong>Tamanho da etiqueta</strong>
                              <small>Largura × altura em milímetros. Está escrito na caixa do rolo.</small>
                            </div>
                          </header>
                          <div className="ls-chips" role="radiogroup" aria-label="Tamanho da etiqueta">
                            {LABEL_SIZE_PRESETS.map((preset) => {
                              const active = !labelSizeCustomOpen && labelSize.labelWidth === preset.width && labelSize.labelHeight === preset.height
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  role="radio"
                                  aria-checked={active}
                                  className={`ls-chip ${active ? 'is-active' : ''}`}
                                  onClick={() => { setLabelSizeCustomOpen(false); applyLabelSize(preset.width, preset.height) }}
                                >
                                  {preset.width} × {preset.height}
                                  {preset.hint ? <small>{preset.hint}</small> : null}
                                </button>
                              )
                            })}
                            <button
                              type="button"
                              role="radio"
                              aria-checked={labelSizeIsCustom}
                              className={`ls-chip ${labelSizeIsCustom ? 'is-active' : ''}`}
                              onClick={() => setLabelSizeCustomOpen(true)}
                            >
                              Outro tamanho
                            </button>
                          </div>
                          {labelSizeIsCustom ? (
                            <div className="ls-size-custom">
                              <label>
                                <span>Largura</span>
                                <input type="number" min="20" max="220" step="1" defaultValue={labelSize.labelWidth} key={`w-${labelSize.labelWidth}`} onBlur={(event) => applyLabelSize(event.target.value, labelSize.labelHeight)} />
                                <b>mm</b>
                              </label>
                              <span aria-hidden="true">×</span>
                              <label>
                                <span>Altura</span>
                                <input type="number" min="15" max="300" step="1" defaultValue={labelSize.labelHeight} key={`h-${labelSize.labelHeight}`} onBlur={(event) => applyLabelSize(labelSize.labelWidth, event.target.value)} />
                                <b>mm</b>
                              </label>
                            </div>
                          ) : null}
                        </section>

                        <section className="ls-step">
                          <header className="ls-step__head">
                            <span className="ls-step__num">2</span>
                            <div>
                              <strong>Escolha um modelo</strong>
                              <small>Um clique monta a etiqueta com os dados do formulário. Depois é só ajustar.</small>
                            </div>
                          </header>
                          <div className="ls-templates">
                            {LABEL_TEMPLATES.map((template) => (
                              <button key={template.id} type="button" className="ls-template" onClick={() => applyLabelTemplate(template.id)}>
                                <span className={`ls-template__thumb is-${template.id}`} aria-hidden="true">
                                  {template.header ? <i className="t-head" /> : null}
                                  <i className="t-name" />
                                  {template.id !== 'nome' ? <i className="t-line" /> : null}
                                  {template.id === 'completa' ? <i className="t-line is-short" /> : null}
                                  {template.qr ? <i className="t-qr" /> : null}
                                </span>
                                <strong>{template.label}</strong>
                                <small>{template.description}</small>
                              </button>
                            ))}
                          </div>
                        </section>

                        <section className="ls-step">
                          <header className="ls-step__head">
                            <span className="ls-step__num">3</span>
                            <div>
                              <strong>O que aparece</strong>
                              <small>Toque para ligar ou desligar.</small>
                            </div>
                          </header>
                          <div className="ls-chips">
                            {[
                              ['logo', 'Logo do evento', draft.labelConfigJson?.header?.showLogo !== false, (next) => updateLabelHeader('showLogo', next)],
                              ['event', 'Nome do evento', draft.labelConfigJson?.header?.showEventName !== false, (next) => updateLabelHeader('showEventName', next)],
                              ['labels', 'Nome de cada campo', draft.labelConfigJson?.showFieldLabels !== false, (next) => updateAllSelectedFieldLabels(next)],
                              ['qr', 'QR Code do WhatsApp', Boolean(draft.labelConfigJson.printWhatsAppQrCode), (next) => setLabelQr(next)]
                            ].map(([id, label, active, onToggle]) => (
                              <button key={id} type="button" aria-pressed={active} className={`ls-chip is-toggle ${active ? 'is-active' : ''}`} onClick={() => onToggle(!active)}>
                                <span className="ls-chip__check" aria-hidden="true">{active ? '✓' : ''}</span>
                                {label}
                              </button>
                            ))}
                          </div>
                          {draft.labelConfigJson.printWhatsAppQrCode ? (
                            <div className="ls-inline-field">
                              <span>O QR Code abre o WhatsApp do telefone:</span>
                              <Select
                                value={selectedWhatsappPhoneField}
                                onChange={(value) => setLabelQrPhoneField(value)}
                                options={whatsappPhoneFieldOptions}
                                placeholder={whatsappPhoneFieldOptions.length ? 'Escolha o campo de telefone' : 'O formulário não tem campo de telefone'}
                              />
                            </div>
                          ) : null}
                        </section>

                        <section className="ls-step">
                          <header className="ls-step__head">
                            <span className="ls-step__num">4</span>
                            <div>
                              <strong>Dados do participante</strong>
                              <small>Até 5 campos, na ordem em que saem na etiqueta. O primeiro fica em destaque.</small>
                            </div>
                            <span className="ls-count">{selectedLabelFields.length}/5</span>
                          </header>

                          {labelFieldsAdjusted ? (
                            <p className="ls-hint" role="status">Carregamos os campos do formulário publicado. Confira e salve.</p>
                          ) : null}

                          {selectedLabelFields.length ? (
                            <ol className="ls-fields">
                              {selectedLabelFields
                                .slice()
                                .sort((left, right) => Number(left.order || 0) - Number(right.order || 0))
                                .map((configured, index, orderedFields) => {
                                  const displayField = availableLabelFields.find((field) => fieldReferenceMatches(configured, field)) || { ...configured, label: configured.label || configured.key }
                                  const labelVisible = draft.labelConfigJson?.showFieldLabels !== false && configured.showLabel !== false
                                  return (
                                    <li key={configured.fieldId || configured.key} className={index === 0 ? 'is-primary' : ''}>
                                      <span className="ls-fields__num">{index + 1}</span>
                                      <span className="ls-fields__label">
                                        <strong>{displayField.label}</strong>
                                        {index === 0 ? <small>Destaque</small> : null}
                                      </span>
                                      <button
                                        type="button"
                                        className={`ls-mini ${labelVisible ? 'is-active' : ''}`}
                                        disabled={draft.labelConfigJson?.showFieldLabels === false}
                                        onClick={() => updateSelectedFieldShowLabel(displayField, !labelVisible)}
                                        title="Mostrar o nome do campo acima do valor"
                                      >
                                        Nome do campo
                                      </button>
                                      <span className="ls-fields__actions">
                                        <button type="button" title="Subir" onClick={() => moveSelectedLabelField(displayField, -1)} disabled={index === 0}>↑</button>
                                        <button type="button" title="Descer" onClick={() => moveSelectedLabelField(displayField, 1)} disabled={index === orderedFields.length - 1}>↓</button>
                                        <button type="button" title="Tirar da etiqueta" className="is-remove" onClick={() => removeSelectedField(displayField)}>×</button>
                                      </span>
                                    </li>
                                  )
                                })}
                            </ol>
                          ) : (
                            <div className="ls-empty">Nenhum dado escolhido. Use um modelo acima ou adicione um campo.</div>
                          )}

                          {availableLabelFields.length ? (
                            selectedLabelFields.length < 5 ? (
                              <div className="ls-add">
                                <Select
                                  value=""
                                  onChange={(value) => {
                                    const field = availableLabelFields.find((candidate) => getLabelFieldIdentity(candidate) === value)
                                    if (field) addSelectedField(field)
                                  }}
                                  options={availableLabelFields
                                    .filter((field) => !selectedLabelFields.some((configured) => fieldReferenceMatches(configured, field)))
                                    .map((field) => ({ value: getLabelFieldIdentity(field), label: field.label || field.key }))}
                                  placeholder="+ Adicionar campo"
                                />
                              </div>
                            ) : null
                          ) : (
                            <p className="ls-hint">O formulário deste evento ainda não tem campos publicados. Publique o formulário em Credenciamento.</p>
                          )}
                        </section>

                        <details className="ls-more">
                          <summary>Usar a mesma etiqueta em outros eventos</summary>
                          <p>Salve esta etiqueta como padrão da empresa e aplique em outro evento com um clique. A impressora não é copiada.</p>
                          <div className="ls-more__actions">
                            <button type="button" className="cp-btn cp-btn--ghost" onClick={handleSaveDefaultLabel} disabled={defaultLabelSaving || settingsLoading}>
                              {defaultLabelSaving ? 'Salvando...' : 'Salvar como padrão'}
                            </button>
                            <button type="button" className="cp-btn cp-btn--ghost" onClick={handleApplyDefaultLabel} disabled={defaultLabelLoading || !defaultLabelTemplate}>
                              {defaultLabelLoading ? 'Carregando...' : 'Aplicar o padrão aqui'}
                            </button>
                          </div>
                          <small>{defaultLabelTemplate ? 'Existe uma etiqueta padrão salva.' : 'Nenhuma etiqueta padrão salva ainda.'}</small>
                        </details>
                      </Card>
                    </div>
                  ) : null}

                  {activeEditorSection === 'printer' ? (
                    <Card className="totem-shell-card totem-printer-editor-card totem-printer-editor-card--clean">
                      <div className="totem-section-head totem-section-head--compact">
                        <span className="totem-section-head__eyebrow">Impressora</span>
                        <h2>Impressão deste Totem</h2>
                        <p>Conecte o robô de impressão, escolha a impressora de etiquetas e imprima um teste. O resto é automático.</p>
                      </div>

                      <HelperSetupCard
                        status={helperStatus}
                        installerAvailable={helperInstallerAvailable}
                        onConnect={handleVerifyHelper}
                      />

                      {!draft.useLabelPrint ? (
                        <div className="totem-printer-publish-warning" role="status">
                          <strong>A impressão de etiquetas está desligada</strong>
                          <span>Com ela desligada, o Totem faz o check-in mas não chama a impressora. Ligue aqui (ou na aba Etiqueta, em “Imprimir etiqueta após o check-in”) e depois salve e publique.</span>
                          <div>
                            <Button
                              variant="secondary"
                              onClick={() => {
                                setRuntimePrinterDiagnostics(null)
                                setDraft((current) => ({ ...current, useLabelPrint: true }))
                              }}
                            >
                              Ligar impressão de etiqueta
                            </Button>
                          </div>
                        </div>
                      ) : null}

                      {printerPendingPublish ? (
                        <div className="totem-printer-publish-warning" role="status">
                          <strong>
                            {neverPublished
                              ? 'O Totem ainda não imprime: falta publicar'
                              : 'Esta impressora ainda não está valendo no Totem'}
                          </strong>
                          <span>
                            {neverPublished
                              ? 'O Totem só usa a configuração depois de publicada. Clique em Salvar rascunho e depois em Publicar, no topo da página.'
                              : `Hoje o Totem imprime em: ${publishedPrinterLabel}. Para passar a usar ${draftPrinterLabel}, clique em Salvar rascunho e depois em Publicar, no topo da página.`}
                          </span>
                        </div>
                      ) : null}

                      {helperNeedsUpdateForDriver ? (
                        <div className="totem-printer-publish-warning" role="alert">
                          <strong>Atualize o robô de impressão deste computador</strong>
                          <span>
                            O robô instalado aqui{helperStatus.version ? ` (versão ${helperStatus.version})` : ''} ainda não imprime em impressoras comuns.
                            Baixe o instalador novo e abra: ele substitui o antigo sozinho. Depois clique em Conectar de novo.
                          </span>
                          <div>
                            <a className="btn btn-primary btn-md" href={HELPER_INSTALLER_URL} download>Baixar robô atualizado</a>
                          </div>
                        </div>
                      ) : null}

                      <section className="totem-printer-simple">
                        <div className="totem-printer-simple__head">
                          <div>
                            <strong>Escolha a impressora</strong>
                            <small>
                              {helperStatus.connected
                                ? 'Estas são as impressoras instaladas neste computador. Pode ser de etiqueta ou comum: clique na que vai usar.'
                                : 'Conecte o robô de impressão para ver as impressoras deste computador.'}
                            </small>
                          </div>
                          {helperStatus.connected ? (
                            <button type="button" className="totem-printer-simple__link" onClick={() => handleLoadPrinters()} disabled={printersLoading}>
                              {printersLoading ? 'Procurando...' : 'Atualizar lista'}
                            </button>
                          ) : null}
                        </div>

                        {helperStatus.connected && printerCards.length ? (
                          <div className="totem-printer-cards" role="radiogroup" aria-label="Impressoras deste computador">
                            {printerCards.map((printer) => (
                              <button
                                key={printer.value}
                                type="button"
                                role="radio"
                                aria-checked={printer.selected}
                                className={`totem-printer-card ${printer.selected ? 'is-selected' : ''} ${printer.notLabelPrinter ? 'is-muted' : ''}`}
                                onClick={() => handleSelectPrinter(printer.source)}
                                disabled={printer.notLabelPrinter && !printer.selected}
                                title={printer.notLabelPrinter ? 'Esta impressora só gera arquivo (PDF/XPS) e não imprime no papel.' : undefined}
                              >
                                <span className="totem-printer-card__check" aria-hidden="true">{printer.selected ? '✓' : ''}</span>
                                <span className="totem-printer-card__body">
                                  <strong>{printer.name}</strong>
                                  <small>{printer.detail}</small>
                                </span>
                                <span className={`totem-printer-card__tag ${printer.language ? 'is-label' : ''}`}>
                                  {printer.language === 'DRIVER'
                                    ? (printer.regularPrinter ? 'Comum · pelo Windows' : 'Pelo Windows')
                                    : printer.language || 'Não imprime'}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : helperStatus.connected && !printersLoading ? (
                          <div className="totem-printer-simple__empty">Nenhuma impressora encontrada. Instale o driver da impressora de etiquetas no Windows e clique em Atualizar lista.</div>
                        ) : null}

                        {draft.printerConfigJson.printerName || showIpFields ? (
                          <div className="totem-printer-simple__chosen">
                            <span>
                              Impressora do Totem: <strong>{showIpFields ? `rede ${draft.printerConfigJson.ip || '(sem IP)'}:${draft.printerConfigJson.port || 9100}` : draft.printerConfigJson.printerName}</strong>
                            </span>
                            <label>
                              <span>Linguagem</span>
                              <select
                                value={draft.printerConfigJson.printerLanguage || ''}
                                onChange={(event) => updatePrinter('printerLanguage', event.target.value)}
                              >
                                <option value="" disabled>Escolha</option>
                                {PRINTER_LANGUAGE_OPTIONS.map((option) => (
                                  <option key={option.value} value={option.value}>{option.label}</option>
                                ))}
                              </select>
                            </label>
                          </div>
                        ) : null}
                        {languageDetection?.printerName === draft.printerConfigJson.printerName ? (
                          languageDetection.notLabelPrinter ? (
                            <small className="totem-language-hint is-warning">{languageDetection.reason} Escolha a impressora de etiquetas.</small>
                          ) : languageDetection.language && !languageDetection.overridden ? (
                            <small className="totem-language-hint is-auto">Linguagem preenchida automaticamente: {languageDetection.reason}.</small>
                          ) : !languageDetection.language ? (
                            <small className="totem-language-hint">{languageDetection.reason} Confira no manual: Zebra usa ZPL; Elgin, TSC e Gprinter usam TSPL.</small>
                          ) : null
                        ) : null}
                        {printerValidationErrors.printerLanguage && draft.printerConfigJson.printerName ? (
                          <small className="totem-language-hint is-warning">{printerValidationErrors.printerLanguage}</small>
                        ) : null}

                        <details className="totem-printer-simple__advanced" open={showIpFields || undefined}>
                          <summary>Impressora de rede (IP) ou digitar o nome</summary>
                          <div className="totem-printer-clean-basics">
                            <label className="totem-select-field">
                              <span>Tipo de conexão</span>
                              <Select
                                value={draft.printerConfigJson.connectionType}
                                onChange={(value) => updatePrinter('connectionType', value)}
                                options={PRINTER_CONNECTION_OPTIONS}
                                placeholder=""
                              />
                            </label>
                            {showIpFields ? (
                              <>
                                <Input
                                  label="IP da impressora"
                                  value={draft.printerConfigJson.ip}
                                  onChange={(event) => updatePrinter('ip', event.target.value)}
                                  placeholder="192.168.0.150"
                                  error={printerValidationErrors.ip}
                                />
                                <Input
                                  label="Porta"
                                  type="number"
                                  value={draft.printerConfigJson.port}
                                  onChange={(event) => updatePrinter('port', event.target.value)}
                                  placeholder="9100"
                                  error={printerValidationErrors.port}
                                />
                              </>
                            ) : (
                              <Input
                                label="Nome da impressora no Windows"
                                value={draft.printerConfigJson.printerName}
                                onChange={(event) => updatePrinter('printerName', event.target.value)}
                                placeholder="Ex.: ELGIN L42 PRO"
                                error={printerValidationErrors.printerName}
                              />
                            )}
                          </div>
                        </details>
                      </section>

                      <section className="totem-printer-simple totem-printer-simple--test">
                        <div className="totem-printer-simple__head">
                          <div>
                            <strong>Imprima uma etiqueta de teste</strong>
                            <small>
                              {canTestPrint
                                ? 'Se a etiqueta sair certinha, salve e publique. Pronto.'
                                : helperStatus.connected
                                  ? 'Escolha a impressora acima para liberar o teste.'
                                  : 'Conecte o robô de impressão para liberar o teste.'}
                            </small>
                          </div>
                          <div className="totem-printer-simple__actions">
                            <Button variant="secondary" onClick={handleTestConnection} disabled={testingConnection || !canTestConnection}>
                              {testingConnection ? 'Verificando...' : 'Verificar conexão'}
                            </Button>
                            <Button onClick={handleTestPrint} disabled={testingPrint || !canTestPrint}>
                              {testingPrint ? 'Imprimindo...' : 'Imprimir teste'}
                            </Button>
                          </div>
                        </div>
                        {runtimePrinterDiagnostics?.message ? (
                          <p className={`totem-printer-simple__result is-${getPrinterDiagnosticTone(runtimePrinterDiagnostics.status)}`}>
                            {runtimePrinterDiagnostics.message}
                          </p>
                        ) : null}
                        <details className="totem-printer-clean-details">
                          <summary>Ver informações técnicas</summary>

                          <div className="totem-printer-clean-technical">
                            <div>
                              <strong>URL local</strong>
                              <span>{helperStatus.url}</span>
                            </div>
                            <div>
                              <strong>Estratégia</strong>
                              <span>{printerDiscovery.strategy || 'ip-network-first'}</span>
                            </div>
                            <div>
                              <strong>Descoberta</strong>
                              <span>{printerDiscovery.supported ? 'Disponível neste host' : 'Não disponível neste host'}</span>
                            </div>
                            <div>
                              <strong>Configuração salva</strong>
                              <span>{formatTimestamp(savedSettings?.updatedAt)}</span>
                            </div>
                            <div>
                              <strong>Origem do teste</strong>
                              <span>{printerDiagnostics?.executionOrigin?.message || 'Backend atual'}</span>
                            </div>
                          </div>

                          {printerDiagnostics ? (
                            <div className="totem-printer-diagnostics totem-printer-diagnostics--inside-details">
                              <div className="totem-printer-diagnostics__head">
                                <div>
                                  <strong>Diagnóstico da impressora</strong>
                                  <span>{printerDiagnostics.message || 'Sem mensagem de diagnóstico.'}</span>
                                </div>
                                <Badge tone={getPrinterDiagnosticTone(printerDiagnostics.status)}>
                                  {getPrinterDiagnosticLabel(printerDiagnostics.status)}
                                </Badge>
                              </div>

                              <div className="totem-printer-diagnostics__grid">
                                <div>
                                  <strong>Conexão</strong>
                                  <span>{printerDiagnostics.connectionType || 'Não informado'}</span>
                                </div>
                                <div>
                                  <strong>IP / host</strong>
                                  <span>{printerDiagnostics.host || 'Não informado'}</span>
                                </div>
                                <div>
                                  <strong>Porta</strong>
                                  <span>{printerDiagnostics.port || 'Não informada'}</span>
                                </div>
                                <div>
                                  <strong>Linguagem</strong>
                                  <span>{printerDiagnostics.printerLanguage || printerDiagnostics.model || 'Não informada'}</span>
                                </div>
                                <div>
                                  <strong>Host executor</strong>
                                  <span>{printerDiagnostics.executionOrigin?.hostname || 'Host atual'}</span>
                                </div>
                              </div>

                              {Array.isArray(printerDiagnostics.checks) ? (
                                <div className="totem-printer-diagnostics__messages">
                                  <strong>Teste de comunicação</strong>
                                  {printerDiagnostics.checks.map((check) => (
                                    <span key={check.key}>
                                      {check.status === 'success' ? '✓' : check.status === 'error' ? '✕' : '•'} {check.label}
                                    </span>
                                  ))}
                                </div>
                              ) : null}

                              {(printerDiagnostics.lastTest || draft.printerConfigJson?.lastTest) ? (
                                <div className="totem-printer-diagnostics__messages">
                                  <strong>Último teste</strong>
                                  <span>{formatTimestamp((printerDiagnostics.lastTest || draft.printerConfigJson.lastTest).testedAt)}</span>
                                  <span>Resultado: {(printerDiagnostics.lastTest || draft.printerConfigJson.lastTest).success ? 'Sucesso' : 'Falha'}</span>
                                  <span>{(printerDiagnostics.lastTest || draft.printerConfigJson.lastTest).message || ''}</span>
                                </div>
                              ) : null}

                              {Array.isArray(printerDiagnostics.issues) && printerDiagnostics.issues.length ? (
                                <div className="totem-printer-diagnostics__messages is-error">
                                  {printerDiagnostics.issues.map((issue) => (
                                    <span key={issue}>{issue}</span>
                                  ))}
                                </div>
                              ) : null}

                              {Array.isArray(printerDiagnostics.warnings) && printerDiagnostics.warnings.length ? (
                                <div className="totem-printer-diagnostics__messages is-warning">
                                  {printerDiagnostics.warnings.map((warning) => (
                                    <span key={warning}>{warning}</span>
                                  ))}
                                </div>
                              ) : null}

                              {(printerDiagnostics.status === 'timeout' || printerDiagnostics.status === 'unreachable') ? (
                                <div className="totem-printer-diagnostics__messages is-guide">
                                  {getTimeoutGuidance().map((hint) => (
                                    <span key={hint}>- {hint}</span>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </details>
                      </section>
                    </Card>
                  ) : null}

                </div>

                <aside className="totem-editor-preview">
                  {settingsLoading ? (
                    <Card className="totem-shell-card">
                      <Skeleton width="30%" height={12} />
                      <Skeleton width="58%" height={28} />
                      <Skeleton width="86%" height={14} />
                      <Skeleton height={520} />
                    </Card>
                  ) : activeEditorSection === 'label' ? (
                    <>
                      <LabelPreviewCard
                        tenant={tenant}
                        event={selectedEvent}
                        settings={draft}
                        availableFields={availableLabelFields}
                        onEditorLayoutChange={(editorLayout) => setDraft((current) => ({
                          ...current,
                          labelConfigJson: { ...current.labelConfigJson, editorLayout, printLayoutMode: 'FREE' }
                        }))}
                        printLayoutMode={printLayoutMode}
                        canCustomize={labelCanCustomize}
                        onResetLayout={resetLabelLayoutToAuto}
                        onFinishLayoutEdit={() => { if (hasUnsavedChanges) handleSave() }}
                      />

                    </>
                  ) : (
                    <TotemPreview tenant={tenant} event={selectedEvent} settings={draft} />
                  )}

                  {activeEditorSection !== 'label' ? (
                    <p className="totem-editor-preview__note">A prévia mostra o rascunho, antes de salvar.</p>
                  ) : null}
                </aside>
              </div>
            </div>
          ) : null}
        </section>
      )}
    </Layout>
  )
}
