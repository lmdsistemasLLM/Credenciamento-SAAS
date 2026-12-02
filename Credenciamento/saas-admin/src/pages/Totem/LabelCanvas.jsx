import React, { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { Badge, Card } from '../../components/ui'
import { sanitizeAssetUrl } from '../../utils/assetUrl'
import { normalizeTotemSettings } from '../../../../shared/totem/normalizeTotemSettings'

const MM_TO_PX = 3.7795275591
const MAX_PREVIEW_WIDTH = 520

function toSafeString(value, fallback = '') {
  if (value === undefined || value === null) {
    return fallback
  }

  const safeValue = String(value).trim()
  return safeValue || fallback
}

function toPositiveNumber(value, fallback) {
  const numericValue = Number(value)
  return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : fallback
}

function getInitials(value) {
  const safeValue = toSafeString(value, 'EV')
  return safeValue
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

function buildQrMatrix(value) {
  const qr = QRCode.create(toSafeString(value), { errorCorrectionLevel: 'H' })
  const quietZoneModules = 4
  const size = qr.modules.size + (quietZoneModules * 2)
  const cells = Array.from({ length: size * size }, (_, index) => {
    const x = (index % size) - quietZoneModules
    const y = Math.floor(index / size) - quietZoneModules
    return (
      x >= 0
      && y >= 0
      && x < qr.modules.size
      && y < qr.modules.size
      && qr.modules.get(y, x)
    )
  })

  return { cells, size }
}

function getRenderableFields(fields) {
  return (Array.isArray(fields) ? fields : [])
    .map((field, index) => (
      field && typeof field === 'object'
        ? field
        : { key: String(field || ''), order: index }
    ))
    .filter((field) => field.visible !== false)
    .sort((left, right) => Number(left.order || 0) - Number(right.order || 0))
}

function normalizePhone(value) {
  return String(value ?? '').replace(/\D/g, '')
}

function buildWhatsAppUrl(phone) {
  let digits = normalizePhone(phone)

  if (!digits) {
    return null
  }

  if (!digits.startsWith('55')) {
    digits = `55${digits}`
  }

  return `https://wa.me/${digits}`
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

function getRecommendedFieldLimit({ heightMm, showQrCode }) {
  if (heightMm <= 40) {
    return showQrCode ? 4 : 5
  }

  if (heightMm <= 50) {
    return showQrCode ? 5 : 6
  }

  if (heightMm <= 65) {
    return showQrCode ? 6 : 7
  }

  return showQrCode ? 7 : 8
}


const EDITOR_SAFE_MARGIN_MM = 2
const EDITOR_SNAP_MM = 1
const EDITOR_MIN_SIZE_MM = 4

function roundMm(value, step = EDITOR_SNAP_MM) {
  const numericValue = Number(value)
  if (!Number.isFinite(numericValue)) {
    return 0
  }

  return Math.round(numericValue / step) * step
}

function clampMm(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function buildFreeEditorElements(previewModel) {
  const { normalizedSettings, visibleFields, showQrCode } = previewModel
  const width = normalizedSettings.width
  const height = normalizedSettings.height
  const safe = EDITOR_SAFE_MARGIN_MM
  const qrSizeMm = showQrCode
    ? clampMm(Math.min(height - (safe * 2), 18), 12, 18)
    : 0
  const contentRight = showQrCode
    ? width - safe - qrSizeMm - 2
    : width - safe
  const contentWidth = Math.max(EDITOR_MIN_SIZE_MM, contentRight - safe)
  const titleX = Math.min(safe + 14, Math.max(safe, contentRight - 24))
  const titleWidth = Math.max(EDITOR_MIN_SIZE_MM, contentRight - titleX)
  const fieldStartY = Math.min(height - safe - 6, safe + 14)
  const availableFieldHeight = Math.max(
    6,
    height - safe - fieldStartY
  )
  const fieldCount = Math.max(1, visibleFields.length)
  const fieldHeight = clampMm(
    Math.min(7, availableFieldHeight / fieldCount),
    EDITOR_MIN_SIZE_MM,
    7
  )

  const elements = [
    {
      id: 'logo',
      type: 'logo',
      label: 'Logo',
      x: safe,
      y: safe,
      width: Math.min(12, Math.max(EDITOR_MIN_SIZE_MM, contentRight - safe)),
      height: Math.min(10, Math.max(EDITOR_MIN_SIZE_MM, height - (safe * 2)))
    },
    {
      id: 'event-title',
      type: 'title',
      label: 'Nome do evento',
      x: titleX,
      y: safe,
      width: titleWidth,
      height: Math.min(9, Math.max(EDITOR_MIN_SIZE_MM, height - (safe * 2))),
      fontSizeMm: 2.8,
      alignY: 'center'
    }
  ]

  visibleFields.forEach((field, index) => {
    const y = clampMm(
      fieldStartY + (index * fieldHeight),
      safe,
      height - safe - fieldHeight
    )

    elements.push({
      id: `field:${field.key}`,
      type: 'field',
      label: field.label || field.key || `Campo ${index + 1}`,
      fieldKey: field.key,
      x: safe,
      y,
      width: contentWidth,
      height: fieldHeight,
      fontSizeMm: 2.2,
      alignY: 'start'
    })
  })

  if (showQrCode) {
    elements.push({
      id: 'qr',
      type: 'qr',
      label: 'QR Code',
      x: width - safe - qrSizeMm,
      y: clampMm((height - qrSizeMm) / 2, safe, height - safe - qrSizeMm),
      width: qrSizeMm,
      height: qrSizeMm
    })
  }

  return elements.map((element) => ({
    ...element,
    x: roundMm(element.x),
    y: roundMm(element.y),
    width: roundMm(element.width),
    height: roundMm(element.height)
  }))
}

function clampEditorElement(element, normalizedSettings, snapEnabled = true) {
  const safe = EDITOR_SAFE_MARGIN_MM
  const width = normalizedSettings.width
  const height = normalizedSettings.height
  const snap = snapEnabled ? EDITOR_SNAP_MM : 0.1
  const maxWidth = Math.max(EDITOR_MIN_SIZE_MM, width - (safe * 2))
  const maxHeight = Math.max(EDITOR_MIN_SIZE_MM, height - (safe * 2))
  const nextWidth = clampMm(
    roundMm(element.width, snap),
    EDITOR_MIN_SIZE_MM,
    maxWidth
  )
  const nextHeight = clampMm(
    roundMm(element.height, snap),
    EDITOR_MIN_SIZE_MM,
    maxHeight
  )
  const nextX = clampMm(
    roundMm(element.x, snap),
    safe,
    width - safe - nextWidth
  )
  const nextY = clampMm(
    roundMm(element.y, snap),
    safe,
    height - safe - nextHeight
  )

  return {
    ...element,
    x: Number(nextX.toFixed(1)),
    y: Number(nextY.toFixed(1)),
    width: Number(nextWidth.toFixed(1)),
    height: Number(nextHeight.toFixed(1))
  }
}


function buildEditorSizePresets(element, normalizedSettings) {
  if (!element) {
    return []
  }

  const safeWidth = Math.max(
    EDITOR_MIN_SIZE_MM,
    normalizedSettings.width - (EDITOR_SAFE_MARGIN_MM * 2)
  )
  const safeHeight = Math.max(
    EDITOR_MIN_SIZE_MM,
    normalizedSettings.height - (EDITOR_SAFE_MARGIN_MM * 2)
  )

  const fitPreset = (preset) => ({
    ...preset,
    width: Math.min(preset.width, safeWidth),
    height: Math.min(preset.height, safeHeight)
  })

  let presets = []

  if (element.type === 'qr') {
    presets = [
      { id: 'qr-small', label: 'Pequeno', width: 14, height: 14 },
      { id: 'qr-medium', label: 'Médio', width: 18, height: 18 },
      { id: 'qr-large', label: 'Grande', width: 22, height: 22 },
      { id: 'qr-xlarge', label: 'Extra grande', width: 26, height: 26 },
      { id: 'qr-max', label: 'Máximo', width: 30, height: 30 }
    ]
  } else if (element.type === 'logo') {
    presets = [
      { id: 'logo-small', label: 'Pequeno', width: 8, height: 8 },
      { id: 'logo-medium', label: 'Médio', width: 10, height: 9 },
      { id: 'logo-large', label: 'Grande', width: 12, height: 10 },
      { id: 'logo-xlarge', label: 'Extra grande', width: 16, height: 13 }
    ]
  } else if (element.type === 'title') {
    presets = [
      { id: 'title-small', label: 'Compacto', width: safeWidth * 0.38, height: 6 },
      { id: 'title-medium', label: 'Médio', width: safeWidth * 0.52, height: 7 },
      { id: 'title-large', label: 'Grande', width: safeWidth * 0.7, height: 8 },
      { id: 'title-full', label: 'Largura maior', width: safeWidth * 0.88, height: 9 }
    ]
  } else {
    presets = [
      { id: 'field-small', label: 'Compacto', width: safeWidth * 0.5, height: 5 },
      { id: 'field-medium', label: 'Médio', width: safeWidth * 0.68, height: 6 },
      { id: 'field-large', label: 'Grande', width: safeWidth * 0.84, height: 7 },
      { id: 'field-full', label: 'Largura total', width: safeWidth, height: 8 }
    ]
  }

  const unique = new Map()

  presets
    .map(fitPreset)
    .map((preset) => ({
      ...preset,
      width: Number(roundMm(preset.width).toFixed(1)),
      height: Number(roundMm(preset.height).toFixed(1))
    }))
    .forEach((preset) => {
      const key = `${preset.width}x${preset.height}`
      if (!unique.has(key)) {
        unique.set(key, preset)
      }
    })

  return Array.from(unique.values())
}

function resolveEditorSizePreset(element, normalizedSettings) {
  if (!element) {
    return ''
  }

  const preset = buildEditorSizePresets(element, normalizedSettings).find((candidate) => (
    Number(candidate.width) === Number(element.width)
    && Number(candidate.height) === Number(element.height)
  ))

  return preset?.id || ''
}


function isEditorTextElement(element) {
  return element?.type === 'title' || element?.type === 'field'
}

function buildEditorFontPresets(element) {
  if (!isEditorTextElement(element)) {
    return []
  }

  if (element.type === 'title') {
    return [
      { id: 'title-font-small', label: 'Pequena', fontSizeMm: 2.2 },
      { id: 'title-font-medium', label: 'Média', fontSizeMm: 2.8 },
      { id: 'title-font-large', label: 'Grande', fontSizeMm: 3.4 },
      { id: 'title-font-xlarge', label: 'Extra grande', fontSizeMm: 4.0 },
      { id: 'title-font-max', label: 'Máxima', fontSizeMm: 4.6 },
      { id: 'title-font-giant', label: 'Gigante', fontSizeMm: 5.5 },
      { id: 'title-font-huge', label: 'Muito grande', fontSizeMm: 6.5 },
      { id: 'title-font-ultra', label: 'Ultra', fontSizeMm: 7.5 }
    ]
  }

  return [
    { id: 'field-font-small', label: 'Pequena', fontSizeMm: 1.8 },
    { id: 'field-font-medium', label: 'Média', fontSizeMm: 2.2 },
    { id: 'field-font-large', label: 'Grande', fontSizeMm: 2.7 },
    { id: 'field-font-xlarge', label: 'Extra grande', fontSizeMm: 3.2 },
    { id: 'field-font-max', label: 'Máxima', fontSizeMm: 3.7 },
    { id: 'field-font-giant', label: 'Gigante', fontSizeMm: 4.5 },
    { id: 'field-font-huge', label: 'Muito grande', fontSizeMm: 5.5 },
    { id: 'field-font-ultra', label: 'Ultra', fontSizeMm: 6.5 }
  ]
}

function resolveEditorFontPreset(element) {
  if (!isEditorTextElement(element)) {
    return ''
  }

  const preset = buildEditorFontPresets(element).find((candidate) => (
    Number(candidate.fontSizeMm) === Number(element.fontSizeMm)
  ))

  return preset?.id || ''
}

function resolveEditorContentAlignment(alignY = 'center') {
  if (alignY === 'start') {
    return 'flex-start'
  }

  if (alignY === 'end') {
    return 'flex-end'
  }

  return 'center'
}

function resolveEditorTextAlignment(alignX = 'start') {
  if (alignX === 'center') {
    return 'center'
  }

  if (alignX === 'end') {
    return 'right'
  }

  return 'left'
}

function buildTitleLogoAlignmentPatch(mode, titleElement, logoElement) {
  if (!titleElement || !logoElement) {
    return null
  }

  const titleHeight = Number(titleElement.height || EDITOR_MIN_SIZE_MM)
  const logoTop = Number(logoElement.y || EDITOR_SAFE_MARGIN_MM)
  const logoHeight = Number(logoElement.height || EDITOR_MIN_SIZE_MM)

  if (mode === 'top') {
    return {
      y: logoTop,
      alignY: 'start'
    }
  }

  if (mode === 'bottom') {
    return {
      y: logoTop + logoHeight - titleHeight,
      alignY: 'end'
    }
  }

  return {
    y: logoTop + ((logoHeight - titleHeight) / 2),
    alignY: 'center'
  }
}


function serializeEditorElement(element) {
  const next = {
    id: String(element.id || ''),
    type: String(element.type || ''),
    label: String(element.label || ''),
    x: Number(element.x),
    y: Number(element.y),
    width: Number(element.width),
    height: Number(element.height)
  }

  if (element.fieldKey) {
    next.fieldKey = String(element.fieldKey)
  }

  if (Number.isFinite(Number(element.fontSizeMm))) {
    next.fontSizeMm = Number(element.fontSizeMm)
  }

  if (element.alignY) {
    next.alignY = String(element.alignY)
  }

  if (element.alignX) {
    next.alignX = String(element.alignX)
  }

  return next
}

function buildPersistedEditorLayout(elements, snapEnabled) {
  return {
    version: 1,
    enabled: true,
    safeMarginMm: EDITOR_SAFE_MARGIN_MM,
    snapMm: snapEnabled ? EDITOR_SNAP_MM : 0.1,
    elements: (Array.isArray(elements) ? elements : []).map(serializeEditorElement)
  }
}


const AUTO_TEXT_QR_GAP_MM = 2
const AUTO_TEXT_BLOCK_GAP_MM = 0.8
const AUTO_TEXT_MIN_WIDTH_MM = 18
const AUTO_TEXT_PADDING_MM = 0.8

function rangesOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB
}

function rectanglesOverlap(a, b, gap = 0) {
  return (
    rangesOverlap(a.x, a.x + a.width, b.x - gap, b.x + b.width + gap)
    && rangesOverlap(a.y, a.y + a.height, b.y - gap, b.y + b.height + gap)
  )
}

function estimateWrappedLineCount(text, widthMm, fontSizeMm) {
  const normalizedText = String(text || '').trim()
  if (!normalizedText) return 1

  const usableWidth = Math.max(4, Number(widthMm) - (AUTO_TEXT_PADDING_MM * 2))
  const averageCharacterWidth = Math.max(0.72, Number(fontSizeMm || 2.2) * 0.64)
  const maxUnitsPerLine = Math.max(4, Math.floor(usableWidth / averageCharacterWidth))
  const words = normalizedText.split(/\s+/).filter(Boolean)

  if (!words.length) return 1

  let lines = 1
  let currentUnits = 0

  words.forEach((word) => {
    const wordUnits = Math.max(1, word.length)
    const separator = currentUnits > 0 ? 1 : 0

    if (currentUnits > 0 && currentUnits + separator + wordUnits > maxUnitsPerLine) {
      lines += 1
      currentUnits = wordUnits
      return
    }

    if (wordUnits > maxUnitsPerLine) {
      const extraLines = Math.max(0, Math.ceil(wordUnits / maxUnitsPerLine) - 1)
      lines += extraLines
      currentUnits = wordUnits % maxUnitsPerLine
      return
    }

    currentUnits += separator + wordUnits
  })

  return Math.max(1, lines)
}

function estimateAutoTextHeight(element, field, widthMm) {
  const fontSizeMm = Number(element?.fontSizeMm || (element?.type === 'title' ? 2.8 : 2.2))
  const lineHeightMm = fontSizeMm * 1.16

  if (element?.type === 'title') {
    const lines = estimateWrappedLineCount(
      field?.value || field?.label || '',
      widthMm,
      fontSizeMm
    )

    return Math.max(
      Number(element.height || EDITOR_MIN_SIZE_MM),
      (lines * lineHeightMm) + (AUTO_TEXT_PADDING_MM * 2)
    )
  }

  const value = field?.value || element?.label || ''
  const label = field?.label || ''
  const valueLines = estimateWrappedLineCount(value, widthMm, fontSizeMm)
  const labelSizeMm = Math.max(1.2, fontSizeMm * 0.58)
  const labelHeightMm = label ? labelSizeMm * 1.05 : 0
  const spacingMm = label ? 0.35 : 0

  return Math.max(
    Number(element.height || EDITOR_MIN_SIZE_MM),
    labelHeightMm
      + spacingMm
      + (valueLines * lineHeightMm)
      + (AUTO_TEXT_PADDING_MM * 2)
  )
}

function buildAutoFlowEditorElements({
  elements,
  normalizedSettings,
  visibleFieldsByKey,
  sampleData
}) {
  const source = Array.isArray(elements) ? elements : []
  if (!source.length) {
    return []
  }

  const safe = EDITOR_SAFE_MARGIN_MM
  const safeBottom = normalizedSettings.height - safe
  const qr = source.find((element) => element.type === 'qr') || null
  const resolvedTextElements = []

  return source.map((baseElement) => {
    if (!['title', 'field'].includes(baseElement.type)) {
      return {
        ...baseElement,
        autoAdjusted: false,
        autoOverflow: false
      }
    }

    const field = baseElement.type === 'field'
      ? visibleFieldsByKey.get(String(baseElement.fieldKey))
      : {
          label: baseElement.label,
          value: sampleData.eventName
        }

    let next = {
      ...baseElement,
      autoAdjusted: false,
      autoOverflow: false
    }

    let nextWidth = Number(baseElement.width)
    let nextY = Number(baseElement.y)
    let nextHeight = estimateAutoTextHeight(next, field, nextWidth)

    if (qr) {
      const qrTop = qr.y - AUTO_TEXT_QR_GAP_MM
      const qrBottom = qr.y + qr.height + AUTO_TEXT_QR_GAP_MM
      const verticalQrOverlap = rangesOverlap(
        nextY,
        nextY + nextHeight,
        qrTop,
        qrBottom
      )
      const horizontalQrOverlap = rangesOverlap(
        next.x,
        next.x + nextWidth,
        qr.x - AUTO_TEXT_QR_GAP_MM,
        qr.x + qr.width + AUTO_TEXT_QR_GAP_MM
      )

      if (verticalQrOverlap && horizontalQrOverlap) {
        const widthBeforeQr = qr.x - AUTO_TEXT_QR_GAP_MM - next.x

        if (widthBeforeQr >= AUTO_TEXT_MIN_WIDTH_MM) {
          nextWidth = Math.min(nextWidth, widthBeforeQr)
          nextHeight = estimateAutoTextHeight(next, field, nextWidth)
        } else {
          nextY = Math.max(nextY, qrBottom)
        }
      }
    }

    resolvedTextElements.forEach((previous) => {
      const nextRect = {
        x: next.x,
        y: nextY,
        width: nextWidth,
        height: nextHeight
      }

      if (rectanglesOverlap(nextRect, previous, AUTO_TEXT_BLOCK_GAP_MM)) {
        nextY = previous.y + previous.height + AUTO_TEXT_BLOCK_GAP_MM
      }
    })

    if (qr) {
      const nextRect = {
        x: next.x,
        y: nextY,
        width: nextWidth,
        height: nextHeight
      }

      if (rectanglesOverlap(nextRect, qr, AUTO_TEXT_QR_GAP_MM)) {
        const widthBeforeQr = qr.x - AUTO_TEXT_QR_GAP_MM - next.x

        if (widthBeforeQr >= AUTO_TEXT_MIN_WIDTH_MM) {
          nextWidth = Math.min(nextWidth, widthBeforeQr)
          nextHeight = estimateAutoTextHeight(next, field, nextWidth)
        } else {
          nextY = qr.y + qr.height + AUTO_TEXT_QR_GAP_MM
        }
      }
    }

    const overflow = nextY + nextHeight > safeBottom
    if (overflow) {
      nextY = Math.max(safe, safeBottom - nextHeight)
    }

    const changed = (
      Math.abs(nextWidth - Number(baseElement.width)) > 0.05
      || Math.abs(nextY - Number(baseElement.y)) > 0.05
      || Math.abs(nextHeight - Number(baseElement.height)) > 0.05
    )

    next = {
      ...next,
      width: Number(nextWidth.toFixed(1)),
      y: Number(nextY.toFixed(1)),
      height: Number(nextHeight.toFixed(1)),
      autoAdjusted: changed,
      autoOverflow: overflow
    }

    resolvedTextElements.push({
      x: next.x,
      y: next.y,
      width: next.width,
      height: next.height
    })

    return next
  })
}

function mergeStoredEditorElements(previewModel, storedLayout, snapEnabled) {
  const defaults = buildFreeEditorElements(previewModel)
  const storedElements = Array.isArray(storedLayout?.elements)
    ? storedLayout.elements
    : []
  const storedById = new Map(
    storedElements
      .filter((element) => element?.id)
      .map((element) => [String(element.id), element])
  )

  return defaults.map((defaultElement) => {
    const stored = storedById.get(String(defaultElement.id))
    const merged = stored
      ? {
          ...defaultElement,
          ...stored,
          id: defaultElement.id,
          type: defaultElement.type,
          label: defaultElement.label,
          fieldKey: defaultElement.fieldKey || stored.fieldKey
        }
      : defaultElement

    return clampEditorElement(
      merged,
      previewModel.normalizedSettings,
      snapEnabled
    )
  })
}

function PseudoQr({ value }) {
  const matrix = useMemo(() => buildQrMatrix(value), [value])

  return (
    <div
      className="totem-label-canvas__qr-grid"
      aria-hidden="true"
      style={{ gridTemplateColumns: `repeat(${matrix.size}, 1fr)` }}
    >
      {matrix.cells.map((filled, index) => (
        <span key={index} className={filled ? 'is-filled' : ''} />
      ))}
    </div>
  )
}

function buildSampleLabelData({ tenant, event, settings }) {
  const normalized = normalizeTotemSettings({ tenant, event, settings })
  const eventName = toSafeString(normalized.eventName || event?.name, 'Nome do evento')

  return {
    phone: '(11) 91234-5678',
    eventName,
    qrValue: buildWhatsAppUrl('(11) 91234-5678'),
    logoUrl: sanitizeAssetUrl(normalized.logoUrl),
    logoFallback: getInitials(eventName)
  }
}

function normalizeLabelPreviewSettings(settings) {
  const labelConfig = settings?.labelConfigJson || {}
  const printerConfig = settings?.printerConfigJson || {}
  const fields = Array.isArray(labelConfig.fields) ? labelConfig.fields : []
  const width = toPositiveNumber(printerConfig.labelWidth, 100)
  const height = toPositiveNumber(printerConfig.labelHeight, 40)
  const copies = toPositiveNumber(printerConfig.copies, 1)
  const dpi = toPositiveNumber(printerConfig.dpi, 203)

  return {
    enabled: Boolean(settings?.useLabelPrint),
    fields,
    header: {
      showLogo: labelConfig?.header?.showLogo !== false,
      showEventName: labelConfig?.header?.showEventName !== false
    },
    showFieldLabels: labelConfig?.showFieldLabels !== false,
    printWhatsAppQrCode: resolvePrintWhatsAppQrCode(labelConfig),
    width,
    height,
    copies,
    dpi,
    model: toSafeString(printerConfig.printerLanguage || printerConfig.model, 'TSPL'),
    orientation: width >= height ? 'landscape' : 'portrait',
    backgroundColor: '#ffffff',
    textColor: '#111111'
  }
}

function buildLabelPreviewModel({ settings, data, availableFields = [] }) {
  const normalizedSettings = normalizeLabelPreviewSettings({ useLabelPrint: true, ...settings })
  const sampleData = {
    phone: toSafeString(data?.phone, '(32) 99999-9999'),
    eventName: toSafeString(data?.eventName, 'Nome do evento'),
    qrValue: toSafeString(data?.qrValue),
    logoUrl: sanitizeAssetUrl(data?.logoUrl),
    logoFallback: toSafeString(data?.logoFallback, 'EV')
  }

  const realWidthPx = normalizedSettings.width * MM_TO_PX
  const realHeightPx = normalizedSettings.height * MM_TO_PX
  const showQrCode = normalizedSettings.printWhatsAppQrCode === true && Boolean(sampleData.qrValue)
  const qrSize = showQrCode
    ? Math.min(64, Math.max(56, realHeightPx - 58))
    : 0
  const qrColumnWidth = showQrCode
    ? 66
    : 0
  const renderableFields = getRenderableFields(normalizedSettings.fields)
  const recommendedFieldLimit = getRecommendedFieldLimit({
    heightMm: normalizedSettings.height,
    showQrCode
  })
  const visibleFields = renderableFields
    .slice(0, recommendedFieldLimit)
    .map((field) => {
      const metadata = availableFields.find((available) => (
        (field.fieldId && available.fieldId === field.fieldId)
        || (field.key && available.key === field.key)
      ))
      const label = field.label || metadata?.label || field.key
      return {
        key: field.fieldId || field.key,
        label: (
          normalizedSettings.showFieldLabels === false
          || field.showLabel === false
        ) ? '' : label,
        value: `Prévia: ${label}`,
        role: field.role || 'secondary',
        labelPosition: field.labelPosition || 'above',
        column: field.column || null
      }
    })
  const hiddenFieldCount = Math.max(0, renderableFields.length - visibleFields.length)

  return {
    normalizedSettings,
    sampleData,
    showLogo: normalizedSettings.header?.showLogo !== false,
    showEventName: normalizedSettings.header?.showEventName !== false,
    showQrCode,
    qrSize,
    qrColumnWidth,
    realWidthPx,
    realHeightPx,
    visibleFields,
    hiddenFieldCount,
    recommendedFieldLimit
  }
}

export function LabelCanvas({
  settings,
  data,
  availableFields = [],
  mode = 'preview',
  showGuides = false,
  editorElements = [],
  selectedElementId = '',
  snapEnabled = true,
  onSelectElement,
  onChangeElement
}) {
  const {
    normalizedSettings,
    sampleData,
    showLogo,
    showEventName,
    showQrCode,
    qrSize,
    qrColumnWidth,
    realWidthPx,
    realHeightPx,
    visibleFields
  } = useMemo(() => buildLabelPreviewModel({ settings, data, availableFields }), [settings, data, availableFields])
  const canvasRef = useRef(null)
  const dragRef = useRef(null)
  const freeLayoutEnabled = ['editor', 'free-preview'].includes(mode)
    && Array.isArray(editorElements)
    && editorElements.length > 0
  const freeEditorEnabled = mode === 'editor' && freeLayoutEnabled

  const visibleFieldsByKey = useMemo(() => (
    new Map(visibleFields.map((field) => [String(field.key), field]))
  ), [visibleFields])

  const displayEditorElements = useMemo(() => {
    if (!freeLayoutEnabled) {
      return []
    }

    const visibleEditorElements = editorElements.filter((element) => {
      if (element.type === 'logo' && !showLogo) return false
      if (element.type === 'title' && !showEventName) return false
      return true
    })

    return buildAutoFlowEditorElements({
      elements: visibleEditorElements,
      normalizedSettings,
      visibleFieldsByKey,
      sampleData
    })
  }, [
    freeLayoutEnabled,
    editorElements,
    normalizedSettings,
    visibleFieldsByKey,
    sampleData,
    showLogo,
    showEventName
  ])

  function handleEditorPointerDown(event, element) {
    if (!freeEditorEnabled || typeof onChangeElement !== 'function') {
      return
    }

    const canvas = canvasRef.current
    if (!canvas) {
      return
    }

    event.preventDefault()
    event.stopPropagation()

    const rect = canvas.getBoundingClientRect()
    const pointerX = ((event.clientX - rect.left) / rect.width) * normalizedSettings.width
    const pointerY = ((event.clientY - rect.top) / rect.height) * normalizedSettings.height

    dragRef.current = {
      pointerId: event.pointerId,
      offsetX: pointerX - element.x,
      offsetY: pointerY - element.y
    }

    event.currentTarget.setPointerCapture?.(event.pointerId)
    onSelectElement?.(element.id)
  }

  function handleEditorPointerMove(event, element) {
    const drag = dragRef.current
    const canvas = canvasRef.current

    if (!freeEditorEnabled || !drag || drag.pointerId !== event.pointerId || !canvas) {
      return
    }

    const rect = canvas.getBoundingClientRect()
    const pointerX = ((event.clientX - rect.left) / rect.width) * normalizedSettings.width
    const pointerY = ((event.clientY - rect.top) / rect.height) * normalizedSettings.height

    onChangeElement?.(
      element.id,
      clampEditorElement(
        {
          ...element,
          x: pointerX - drag.offsetX,
          y: pointerY - drag.offsetY
        },
        normalizedSettings,
        snapEnabled
      )
    )
  }

  function handleEditorPointerUp(event) {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null
      event.currentTarget.releasePointerCapture?.(event.pointerId)
    }
  }

  return (
    <article
      ref={canvasRef}
      className={`totem-label-canvas is-${normalizedSettings.orientation} ${showQrCode ? 'has-qr' : 'has-no-qr'} is-${mode} ${freeLayoutEnabled ? 'has-free-layout' : ''} ${freeEditorEnabled ? 'has-free-editor' : ''}`}
      style={{
        '--totem-label-background': normalizedSettings.backgroundColor,
        '--totem-label-text': normalizedSettings.textColor,
        '--totem-label-qr-column': `${qrColumnWidth}px`,
        '--totem-label-qr-size': `${qrSize}px`,
        '--totem-label-grid-step': `${5 * MM_TO_PX}px`,
        '--totem-label-safe-inset': `${2 * MM_TO_PX}px`,
        width: `${realWidthPx}px`,
        height: `${realHeightPx}px`,
        aspectRatio: `${normalizedSettings.width} / ${normalizedSettings.height}`
      }}
    >
      {showGuides ? (
        <div className="totem-label-canvas__physical-guides" aria-hidden="true">
          <div className="totem-label-canvas__safe-area" />
          <span className="totem-label-canvas__guide-label is-origin">0 mm</span>
          <span className="totem-label-canvas__guide-label is-size">
            {normalizedSettings.width} × {normalizedSettings.height} mm
          </span>
          <span className="totem-label-canvas__guide-label is-safe">Margem segura 2 mm</span>
        </div>
      ) : null}

      {freeLayoutEnabled ? (
        <div className="totem-label-canvas__free-layer">
          {displayEditorElements.map((element) => {
            const field = element.type === 'field'
              ? visibleFieldsByKey.get(String(element.fieldKey))
              : null
            const sourceElement = editorElements.find((candidate) => candidate.id === element.id) || element

            return (
              <button
                key={element.id}
                type="button"
                className={`totem-label-editor-element is-${element.type} ${element.autoAdjusted ? 'is-auto-adjusted' : ''} ${element.autoOverflow ? 'has-auto-overflow' : ''} ${freeEditorEnabled && selectedElementId === element.id ? 'is-selected' : ''}`}
                style={{
                  left: `${element.x * MM_TO_PX}px`,
                  top: `${element.y * MM_TO_PX}px`,
                  width: `${element.width * MM_TO_PX}px`,
                  height: `${element.height * MM_TO_PX}px`,
                  alignItems: ['title', 'field'].includes(element.type)
                    ? resolveEditorContentAlignment(
                        element.alignY || (element.type === 'title' ? 'center' : 'start')
                      )
                    : undefined,
                  justifyContent: ['title', 'field'].includes(element.type)
                    ? 'flex-start'
                    : undefined
                }}
                onPointerDown={(event) => handleEditorPointerDown(event, sourceElement)}
                onPointerMove={(event) => handleEditorPointerMove(event, sourceElement)}
                onPointerUp={handleEditorPointerUp}
                onPointerCancel={handleEditorPointerUp}
                onClick={(event) => {
                  if (!freeEditorEnabled) return
                  event.preventDefault()
                  event.stopPropagation()
                  onSelectElement?.(element.id)
                }}
                tabIndex={freeEditorEnabled ? 0 : -1}
                aria-disabled={!freeEditorEnabled}
                title={`${element.label} · X ${element.x} mm · Y ${element.y} mm`}
              >
                {element.type === 'logo' ? (
                  <span className="totem-label-editor-element__logo">
                    {sampleData.logoUrl ? (
                      <img src={sampleData.logoUrl} alt="" />
                    ) : (
                      sampleData.logoFallback
                    )}
                  </span>
                ) : null}

                {element.type === 'title' ? (
                  <strong
                    className="totem-label-editor-element__title"
                    style={{
                      fontSize: `${(element.fontSizeMm || 2.8) * MM_TO_PX}px`,
                      textAlign: resolveEditorTextAlignment(element.alignX || 'start'),
                      whiteSpace: 'normal',
                      overflowWrap: 'break-word',
                      wordBreak: 'normal'
                    }}
                  >
                    {sampleData.eventName}
                  </strong>
                ) : null}

                {element.type === 'field' ? (
                  <span
                    className="totem-label-editor-element__field"
                    style={{
                      '--editor-field-font-size': `${(element.fontSizeMm || 2.2) * MM_TO_PX}px`,
                      '--editor-field-label-size': `${Math.max(1.2, (element.fontSizeMm || 2.2) * 0.58) * MM_TO_PX}px`,
                      textAlign: resolveEditorTextAlignment(element.alignX || 'start'),
                      whiteSpace: 'normal',
                      overflowWrap: 'break-word',
                      wordBreak: 'normal'
                    }}
                  >
                    {field?.label ? <small>{field.label}</small> : null}
                    <strong>{field?.value || element.label}</strong>
                  </span>
                ) : null}

                {element.type === 'qr' ? (
                  <span className="totem-label-editor-element__qr">
                    <PseudoQr value={sampleData.qrValue} />
                  </span>
                ) : null}

                {freeEditorEnabled && selectedElementId === element.id ? (
                  <span className={`totem-label-editor-element__badge ${element.autoAdjusted ? 'is-auto' : ''}`}>
                    {element.autoAdjusted ? 'AUTO · ' : ''}{element.x}, {element.y} mm
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      ) : (
        <>
          <div className="totem-label-canvas__main">
            <header className="totem-label-canvas__header">
              {showLogo ? (
                <div className="totem-label-canvas__logo">
                  {sampleData.logoUrl ? (
                    <img src={sampleData.logoUrl} alt={sampleData.eventName} />
                  ) : (
                    <span>{sampleData.logoFallback}</span>
                  )}
                </div>
              ) : null}

              {showEventName ? (
                <div className="totem-label-canvas__title">
                  <strong>{sampleData.eventName}</strong>
                </div>
              ) : null}
            </header>

            <div className="totem-label-canvas__fields">
              {visibleFields.length ? visibleFields.map((field) => (
                <div key={field.key} className={`totem-label-canvas__field is-${field.role} is-label-${field.labelPosition}`}>
                  {field.label ? <span>{field.label}</span> : null}
                  <strong>{field.value}</strong>
                </div>
              )) : (
                <div className="totem-label-canvas__field is-empty">
                  <span>Campos</span>
                  <strong>Selecione os campos que devem aparecer na etiqueta.</strong>
                </div>
              )}
            </div>
          </div>

          {showQrCode ? (
            <aside className="totem-label-canvas__qr-panel">
              <PseudoQr value={sampleData.qrValue} />
            </aside>
          ) : null}
        </>
      )}
    </article>
  )
}

export default function LabelPreviewCard({
  tenant,
  event,
  settings,
  availableFields = [],
  onEditorLayoutChange
}) {
  const wrapperRef = useRef(null)
  const [availableWidth, setAvailableWidth] = useState(0)
  const [showPhysicalGuides, setShowPhysicalGuides] = useState(true)
  const [freeEditorEnabled, setFreeEditorEnabled] = useState(true)
  const [snapEnabled, setSnapEnabled] = useState(() => (
    Number(settings?.labelConfigJson?.editorLayout?.snapMm || 1) >= 1
  ))
  const [editorElements, setEditorElements] = useState([])
  const [selectedElementId, setSelectedElementId] = useState('')
  const sampleData = useMemo(() => buildSampleLabelData({ tenant, event, settings }), [tenant, event, settings])
  const previewModel = useMemo(() => buildLabelPreviewModel({ settings, data: sampleData, availableFields }), [settings, sampleData, availableFields])
  const editorSignature = useMemo(() => (
    JSON.stringify({
      eventId: event?.id || event?.publicId || '',
      width: previewModel.normalizedSettings.width,
      height: previewModel.normalizedSettings.height,
      showQrCode: previewModel.showQrCode,
      fields: previewModel.visibleFields.map((field) => field.key)
    })
  ), [
    previewModel.normalizedSettings.width,
    previewModel.normalizedSettings.height,
    previewModel.showQrCode,
    previewModel.visibleFields
  ])

  useEffect(() => {
    const node = wrapperRef.current

    if (!node) {
      return undefined
    }

    const updateWidth = () => {
      setAvailableWidth(node.clientWidth || 0)
    }

    updateWidth()

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth)
      return () => window.removeEventListener('resize', updateWidth)
    }

    const observer = new ResizeObserver(updateWidth)
    observer.observe(node)

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const storedLayout = settings?.labelConfigJson?.editorLayout
    const storedSnapEnabled = Number(storedLayout?.snapMm || 1) >= 1
    const nextElements = mergeStoredEditorElements(
      previewModel,
      storedLayout,
      storedSnapEnabled
    )

    setSnapEnabled(storedSnapEnabled)
    setEditorElements(nextElements)
    setSelectedElementId((current) => (
      nextElements.some((element) => element.id === current)
        ? current
        : (nextElements[0]?.id || '')
    ))
  }, [editorSignature])

  const selectedElement = editorElements.find((element) => element.id === selectedElementId) || null
  const hasCustomLayout = editorElements.length > 0

  function persistEditorLayout(nextElements, nextSnapEnabled = snapEnabled) {
    onEditorLayoutChange?.(
      buildPersistedEditorLayout(nextElements, nextSnapEnabled)
    )
  }

  function updateEditorElement(elementId, nextElement) {
    setEditorElements((current) => {
      const nextElements = current.map((element) => (
        element.id === elementId
          ? clampEditorElement(
              { ...element, ...nextElement },
              previewModel.normalizedSettings,
              snapEnabled
            )
          : element
      ))

      persistEditorLayout(nextElements)
      return nextElements
    })
  }

  function centerSelectedTextOnLabel() {
    if (!selectedElement || !isEditorTextElement(selectedElement)) {
      return
    }

    const safe = EDITOR_SAFE_MARGIN_MM
    const labelWidth = Number(previewModel.normalizedSettings.width || 100)
    const fullPrintableWidth = Math.max(
      EDITOR_MIN_SIZE_MM,
      labelWidth - (safe * 2)
    )

    updateEditorElement(selectedElement.id, {
      x: safe,
      width: fullPrintableWidth,
      alignX: 'center'
    })
  }

  function handleSnapChange(checked) {
    const nextSnapEnabled = Boolean(checked)

    setSnapEnabled(nextSnapEnabled)
    setEditorElements((current) => {
      const nextElements = current.map((element) => (
        clampEditorElement(
          element,
          previewModel.normalizedSettings,
          nextSnapEnabled
        )
      ))

      persistEditorLayout(nextElements, nextSnapEnabled)
      return nextElements
    })
  }

  function handleEditorModeToggle() {
    if (freeEditorEnabled) {
      persistEditorLayout(editorElements)
      setFreeEditorEnabled(false)
      return
    }

    setFreeEditorEnabled(true)
  }

  function updateSelectedMetric(metric, value) {
    if (!selectedElement) {
      return
    }

    const numericValue = Number(value)
    if (!Number.isFinite(numericValue)) {
      return
    }

    updateEditorElement(selectedElement.id, { [metric]: numericValue })
  }

  function applySelectedSizePreset(presetId) {
    if (!selectedElement || !presetId) {
      return
    }

    const preset = buildEditorSizePresets(
      selectedElement,
      previewModel.normalizedSettings
    ).find((candidate) => candidate.id === presetId)

    if (!preset) {
      return
    }

    updateEditorElement(selectedElement.id, {
      width: preset.width,
      height: preset.height
    })
  }

  function getTextElementMinimumHeightMm(element, fontSizeMm) {
    const fontSize = Math.max(1.2, Number(fontSizeMm || 2.2))

    if (element?.type === 'title') {
      return Math.min(18, Math.max(5, fontSize * 1.45))
    }

    const labelSize = Math.max(1.2, fontSize * 0.58)
    const physicalGap = 0.85
    return Math.min(20, Math.max(6, (labelSize * 1.18) + physicalGap + (fontSize * 1.25)))
  }

  function applyFontSizeMm(fontSizeMm) {
    if (!selectedElement || !isEditorTextElement(selectedElement)) {
      return
    }

    const parsed = Number(fontSizeMm)

    if (!Number.isFinite(parsed)) {
      return
    }

    const nextFontSize = Math.min(8, Math.max(1.2, parsed))
    const minimumHeight = getTextElementMinimumHeightMm(selectedElement, nextFontSize)

    updateEditorElement(selectedElement.id, {
      fontSizeMm: Number(nextFontSize.toFixed(1)),
      height: Math.max(Number(selectedElement.height || 0), minimumHeight)
    })
  }

  function applySelectedFontPreset(presetId) {
    if (!selectedElement || !presetId) {
      return
    }

    const preset = buildEditorFontPresets(selectedElement)
      .find((candidate) => candidate.id === presetId)

    if (!preset) {
      return
    }

    applyFontSizeMm(preset.fontSizeMm)
  }

  function alignSelectedTitleWithLogo(mode = 'center') {
    if (!selectedElement || selectedElement.type !== 'title') {
      return
    }

    const logoElement = editorElements.find((element) => element.type === 'logo')
    const patch = buildTitleLogoAlignmentPatch(mode, selectedElement, logoElement)

    if (!patch) {
      return
    }

    updateEditorElement(selectedElement.id, patch)
  }

  function resetEditorElements() {
    const nextElements = buildFreeEditorElements(previewModel)
      .map((element) => clampEditorElement(element, previewModel.normalizedSettings, snapEnabled))

    setEditorElements(nextElements)
    setSelectedElementId(nextElements[0]?.id || '')
    persistEditorLayout(nextElements)
  }

  const previewWidthLimit = availableWidth > 0
    ? Math.min(MAX_PREVIEW_WIDTH, availableWidth)
    : MAX_PREVIEW_WIDTH
  const previewScale = Math.min(1, previewWidthLimit / previewModel.realWidthPx)
  const previewViewportWidth = previewModel.realWidthPx * previewScale
  const previewViewportHeight = previewModel.realHeightPx * previewScale

  return (
    <Card className="totem-preview-card totem-label-preview-card">
      <div className="totem-section-head">
        <span className="totem-section-head__eyebrow">Etiqueta</span>
        <h2>Preview da etiqueta</h2>
        <p>Use este modelo visual para revisar campos, proporcao e leitura antes de salvar ou imprimir.</p>
      </div>

      <div className="totem-label-preview-card__toolbar">
        <div className="totem-label-preview-card__meta">
          <Badge tone={previewModel.normalizedSettings.enabled ? 'primary' : 'warning'}>
            {previewModel.normalizedSettings.enabled ? 'Emissao ativa' : 'Emissao desativada'}
          </Badge>
          <Badge tone="neutral">{previewModel.normalizedSettings.width} x {previewModel.normalizedSettings.height} mm</Badge>
          <Badge tone="neutral">{previewModel.normalizedSettings.model}</Badge>
          <Badge tone="neutral">{previewModel.normalizedSettings.copies} copia(s)</Badge>
        </div>

        <div className="totem-label-preview-card__toolbar-actions">
          <button
            type="button"
            className={`totem-label-guides-toggle ${showPhysicalGuides ? 'is-active' : ''}`}
            onClick={() => setShowPhysicalGuides((current) => !current)}
            aria-pressed={showPhysicalGuides}
          >
            {showPhysicalGuides ? 'Ocultar guias' : 'Mostrar guias'}
          </button>

          <button
            type="button"
            className={`totem-label-guides-toggle ${freeEditorEnabled ? 'is-active' : ''}`}
            onClick={handleEditorModeToggle}
            aria-pressed={freeEditorEnabled}
          >
            {freeEditorEnabled ? 'Sair do editor' : 'Editar posições'}
          </button>
        </div>
      </div>

      {!previewModel.normalizedSettings.enabled ? (
        <div className="totem-label-preview-card__notice">
          <strong>Emissao de etiquetas desativada</strong>
          <span>O preview continua disponivel para edicao. Ao ativar a impressao, este modelo sera usado como referencia visual.</span>
        </div>
      ) : null}

      {previewModel.hiddenFieldCount > 0 ? (
        <div className="totem-label-preview-card__warning">
          <strong>A quantidade de campos selecionada pode nao caber nesta etiqueta.</strong>
          <span>O preview exibira ate {previewModel.recommendedFieldLimit} campo(s). Aumente a altura ou remova alguns campos para evitar cortes.</span>
        </div>
      ) : null}

      <div className="totem-label-preview-wrapper" ref={wrapperRef}>
        <div
          className="totem-label-preview-viewport"
          style={{
            width: `${previewViewportWidth}px`,
            height: `${previewViewportHeight}px`
          }}
        >
          <div
            className="totem-label-preview-scale"
            style={{
              width: `${previewModel.realWidthPx}px`,
              height: `${previewModel.realHeightPx}px`,
              transform: `scale(${previewScale})`,
              transformOrigin: 'top left'
            }}
          >
            <LabelCanvas
              settings={settings}
              data={sampleData}
              availableFields={availableFields}
              mode={freeEditorEnabled ? 'editor' : (hasCustomLayout ? 'free-preview' : 'preview')}
              showGuides={showPhysicalGuides}
              editorElements={editorElements}
              selectedElementId={selectedElementId}
              snapEnabled={snapEnabled}
              onSelectElement={setSelectedElementId}
              onChangeElement={updateEditorElement}
            />
          </div>
        </div>

        <div className="totem-label-preview-card__legend">
          <span>Os dados acima sao exemplos visuais. A etiqueta real usara o participante lido no check-in deste evento.</span>
          {showPhysicalGuides ? <small>As guias em milimetros servem apenas para edicao e nao sao impressas.</small> : null}
          {hasCustomLayout ? (
            <small>
              Layout personalizado no rascunho. Textos longos quebram linha e respeitam automaticamente a área do QR. A impressão real ainda usa o modo homologado.
            </small>
          ) : null}
        </div>
      </div>

      {freeEditorEnabled ? (
        <section className="totem-label-position-editor">
          <div className="totem-label-position-editor__head">
            <div>
              <strong>Editor de posição</strong>
              <small>Selecione um elemento no preview e arraste. As coordenadas abaixo usam milímetros reais.</small>
            </div>

            <div className="totem-label-position-editor__actions">
              <label className="totem-label-snap-toggle">
                <input
                  type="checkbox"
                  checked={snapEnabled}
                  onChange={(event) => handleSnapChange(event.target.checked)}
                />
                <span>Snap de 1 mm</span>
              </label>

              <button type="button" onClick={resetEditorElements}>
                Restaurar posições
              </button>
            </div>
          </div>

          <div className="totem-label-position-editor__body">
            <label className="totem-label-position-editor__select">
              <span>Elemento selecionado</span>
              <select
                value={selectedElementId}
                onChange={(event) => setSelectedElementId(event.target.value)}
              >
                {editorElements.map((element) => (
                  <option key={element.id} value={element.id}>{element.label}</option>
                ))}
              </select>
            </label>

            {selectedElement ? (
              <div className="totem-label-position-editor__metrics is-preset-size">
                {[
                  ['x', 'X', 0.1],
                  ['y', 'Y', 0.1]
                ].map(([metric, label, step]) => (
                  <label key={metric}>
                    <span>{label}</span>
                    <div>
                      <input
                        type="number"
                        min={EDITOR_SAFE_MARGIN_MM}
                        step={step}
                        value={selectedElement[metric]}
                        onChange={(event) => updateSelectedMetric(metric, event.target.value)}
                      />
                      <b>mm</b>
                    </div>
                  </label>
                ))}

                {isEditorTextElement(selectedElement) ? (
                  <>
                    <label className="totem-label-position-editor__size-preset is-font-preset">
                      <span>Fonte</span>
                      <select
                        value={resolveEditorFontPreset(selectedElement)}
                        onChange={(event) => applySelectedFontPreset(event.target.value)}
                      >
                        <option value="">Escolha o tamanho da fonte</option>
                        {buildEditorFontPresets(selectedElement).map((preset) => (
                          <option key={preset.id} value={preset.id}>
                            {preset.label} · {preset.fontSizeMm} mm
                          </option>
                        ))}
                      </select>
                      <small>
                        Fonte atual: {selectedElement.fontSizeMm || (selectedElement.type === 'title' ? 2.8 : 2.2)} mm
                      </small>

                      <div className="totem-label-position-editor__font-custom">
                        <span>Ajuste livre</span>
                        <div>
                          <input
                            type="number"
                            min="1.2"
                            max="8"
                            step="0.1"
                            value={selectedElement.fontSizeMm || (selectedElement.type === 'title' ? 2.8 : 2.2)}
                            onChange={(event) => applyFontSizeMm(event.target.value)}
                          />
                          <b>mm</b>
                        </div>
                      </div>

                      <small className="totem-label-position-editor__font-hint">
                        Você pode usar qualquer tamanho entre 1,2 e 8,0 mm. Ao aumentar a fonte, a altura do bloco cresce automaticamente para evitar corte.
                      </small>
                    </label>


                  </>
                ) : (
                  <label className="totem-label-position-editor__size-preset">
                    <span>Tamanho</span>
                    <select
                      value={resolveEditorSizePreset(selectedElement, previewModel.normalizedSettings)}
                      onChange={(event) => applySelectedSizePreset(event.target.value)}
                    >
                      <option value="">Escolha um tamanho</option>
                      {buildEditorSizePresets(selectedElement, previewModel.normalizedSettings).map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label} · {preset.width} × {preset.height} mm
                        </option>
                      ))}
                    </select>
                    <small>
                      Atual: {selectedElement.width} × {selectedElement.height} mm
                    </small>
                  </label>
                )}
              </div>
            ) : null}

            {isEditorTextElement(selectedElement) ? (
              <div className="totem-label-text-alignment">
                <div className="totem-label-text-alignment__copy">
                  <strong>Alinhamento do texto</strong>
                  <small>Controle a posição do conteúdo dentro do bloco selecionado.</small>
                </div>

                <div className="totem-label-text-alignment__row">
                  <span>No bloco</span>
                  <div role="group" aria-label="Alinhamento horizontal do texto">
                    <button
                      type="button"
                      className={(selectedElement.alignX || 'start') === 'start' ? 'is-current' : ''}
                      onClick={() => updateEditorElement(selectedElement.id, { alignX: 'start' })}
                    >
                      Esquerda
                    </button>
                    <button
                      type="button"
                      className={selectedElement.alignX === 'center' ? 'is-current' : ''}
                      onClick={() => updateEditorElement(selectedElement.id, { alignX: 'center' })}
                    >
                      Centro
                    </button>
                    <button
                      type="button"
                      className={selectedElement.alignX === 'end' ? 'is-current' : ''}
                      onClick={() => updateEditorElement(selectedElement.id, { alignX: 'end' })}
                    >
                      Direita
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="totem-label-text-alignment__full-center"
                  onClick={centerSelectedTextOnLabel}
                >
                  Centralizar na etiqueta
                </button>
                <small className="totem-label-text-alignment__full-center-hint">
                  Este botão ocupa toda a largura útil da etiqueta e centraliza o texto de verdade no papel.
                </small>

                <div className="totem-label-text-alignment__row">
                  <span>Vertical</span>
                  <div role="group" aria-label="Alinhamento vertical do texto">
                    <button
                      type="button"
                      className={(selectedElement.alignY || (selectedElement.type === 'title' ? 'center' : 'start')) === 'start' ? 'is-current' : ''}
                      onClick={() => updateEditorElement(selectedElement.id, { alignY: 'start' })}
                    >
                      Superior
                    </button>
                    <button
                      type="button"
                      className={(selectedElement.alignY || (selectedElement.type === 'title' ? 'center' : 'start')) === 'center' ? 'is-current' : ''}
                      onClick={() => updateEditorElement(selectedElement.id, { alignY: 'center' })}
                    >
                      Centro
                    </button>
                    <button
                      type="button"
                      className={selectedElement.alignY === 'end' ? 'is-current' : ''}
                      onClick={() => updateEditorElement(selectedElement.id, { alignY: 'end' })}
                    >
                      Inferior
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {selectedElement?.type === 'title' ? (
              <div className="totem-label-title-alignment">
                <div className="totem-label-title-alignment__copy">
                  <strong>Alinhamento do nome do evento</strong>
                  <small>Alinhe o título usando a posição da logo como referência.</small>
                </div>

                <div className="totem-label-title-alignment__actions" role="group" aria-label="Alinhamento do nome do evento com a logo">
                  <button type="button" onClick={() => alignSelectedTitleWithLogo('top')}>
                    Superior
                  </button>
                  <button type="button" className="is-primary" onClick={() => alignSelectedTitleWithLogo('center')}>
                    Centralizar com a logo
                  </button>
                  <button type="button" onClick={() => alignSelectedTitleWithLogo('bottom')}>
                    Inferior
                  </button>
                </div>
              </div>
            ) : null}

            <div className="totem-label-position-editor__status">
              <span>Área segura: 2 mm</span>
              <span>Grade visual: 5 mm</span>
              <span>Snap: {snapEnabled ? '1 mm' : 'livre'}</span>
              <span>Texto: quebra automática</span>
              <span>Proteção QR: automática</span>
              <span>Refluxo vertical: automático</span>
              <span>QR/Logo: tamanho pré-definido</span>
              <span>Texto: alinhamento horizontal e vertical</span>
              <span>Texto longo: quebra automática em até 3 linhas</span>
              <span>Título: alinhamento com a logo</span>
              <span>Persistência: rascunho do evento</span>
            </div>
          </div>
        </section>
      ) : null}
    </Card>
  )
}
