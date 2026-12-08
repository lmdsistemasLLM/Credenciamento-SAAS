const os = require('node:os');
const crypto = require('node:crypto');
const auditService = require('./auditService');
const eventRepository = require('../repositories/eventRepository');
const registrantRepository = require('../repositories/registrantRepository');
const checkinRepository = require('../repositories/checkinRepository');
const totemSettingRepository = require('../repositories/totemSettingRepository');
const tenantSettingRepository = require('../repositories/tenantSettingRepository');
const totemFormRepository = require('../repositories/totemFormRepository');
const { toEventDto, toPublicEventDto } = require('../dtos/eventDto');
const { NotFoundError, ValidationError, BusinessRuleError } = require('../../shared/errors');
const { emitDomainEvent } = require('../../shared/events/domainEvents');
const {
  DEFAULT_BACKGROUND_COLOR,
  DEFAULT_LOGO_BACKGROUND_COLOR,
  DEFAULT_ONLINE_STATUS_COLOR,
  DEFAULT_SCANNER_COLOR,
  DEFAULT_SEARCH_INPUT_BACKGROUND_COLOR,
  DEFAULT_SEARCH_INPUT_TEXT_COLOR,
  DEFAULT_KEYPAD_KEY_COLOR,
  DEFAULT_KEYPAD_KEY_TEXT_COLOR,
  DEFAULT_KEYPAD_ACTION_COLOR,
  DEFAULT_SECONDARY_COLOR,
  DEFAULT_TEXT_COLOR,
  createDefaultTotemSettings,
  resolveTenantDisplayName
} = require('../totem/totemDefaults');
const {
  normalizePayload
} = require('../totem/qrPayload');
const {
  buildLabelModel,
  buildFreeHelperRenderSpec,
  buildDriverHelperRenderSpec,
  buildWhatsAppUrl,
  normalizePublicQrUrl,
  resolveConfiguredLabelFields
} = require('../totem/labelBuilder');
const printerLanguages = require('../totem/languages');
const { normalizeDigits } = require('../utils/registrantData');
const { sanitizeAssetReference } = require('../utils/tenantSettingsSanitizer');
const { resolveAvailableLabelFields } = require('../totem/labelFieldCatalog');

const FIXED_LABEL_WIDTH = 100;
const FIXED_LABEL_HEIGHT = 40;
const FIXED_PROFILE_SPEED = 4;
const FIXED_PRINTER_PROFILE = Object.freeze({
  transportMode: 'raw',
  timeoutMs: 5000,
  labelWidth: FIXED_LABEL_WIDTH,
  labelHeight: FIXED_LABEL_HEIGHT,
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
});
const SUPPORTED_PRINT_CONNECTION_TYPES = new Set(['ip', 'windows', 'windows-share', 'usb']);
const SUPPORTED_TRANSPORT_MODES = new Set(['raw']);
const SUPPORTED_PRINTER_LANGUAGES = new Set(['AUTO', ...printerLanguages.providers.keys()]);

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cloneObject(value, fallback = {}) {
  if (!isObject(value)) {
    return { ...fallback };
  }

  return JSON.parse(JSON.stringify(value));
}

// 12C - Os credenciados atuais armazenam respostas em dataJson.fields[].
// O labelBuilder ja sabe consultar customFields por chave/ID, entao criamos
// aliases somente em memoria antes de montar a etiqueta. Nada e gravado no banco.
function buildLabelRegistrant(registrant) {
  if (!registrant || typeof registrant !== 'object') {
    return registrant;
  }

  const structuredFields = Array.isArray(registrant?.dataJson?.fields)
    ? registrant.dataJson.fields.filter(Boolean)
    : [];

  if (!structuredFields.length) {
    return registrant;
  }

  const labelAliases = {};

  structuredFields.forEach((field) => {
    if (!field || typeof field !== 'object') return;

    const value = field.value;
    const aliases = [
      field.fieldId,
      field.id,
      field.fieldKey,
      field.key,
      field.label,
      field.title
    ];

    aliases.forEach((alias) => {
      const safeAlias = String(alias || '').trim();
      if (!safeAlias) return;
      labelAliases[safeAlias] = value;
    });
  });

  if (!Object.keys(labelAliases).length) {
    return registrant;
  }

  return {
    ...registrant,
    customFields: {
      ...(registrant.customFields && typeof registrant.customFields === 'object' && !Array.isArray(registrant.customFields)
        ? registrant.customFields
        : {}),
      ...labelAliases
    }
  };
}

function resolvePrintWhatsAppQrCode(labelConfig = {}) {
  if (typeof labelConfig?.printWhatsAppQrCode === 'boolean') {
    return labelConfig.printWhatsAppQrCode;
  }

  if (typeof labelConfig?.generateWhatsAppQrCode === 'boolean') {
    return labelConfig.generateWhatsAppQrCode;
  }

  if (typeof labelConfig?.generateWhatsappQrcode === 'boolean') {
    return labelConfig.generateWhatsappQrcode;
  }

  if (typeof labelConfig?.printQrcode === 'boolean') {
    return labelConfig.printQrcode;
  }

  if (typeof labelConfig?.showQrCode === 'boolean') {
    return labelConfig.showQrCode;
  }

  if (typeof labelConfig?.qrCodeWhatsApp === 'boolean') {
    return labelConfig.qrCodeWhatsApp;
  }

  return false;
}

function normalizeLabelConfig(labelConfig = {}, defaults = {}) {
  const nextLabelConfig = cloneObject(labelConfig);

  return {
    ...nextLabelConfig,
    fields: Array.isArray(nextLabelConfig?.fields)
      ? nextLabelConfig.fields.filter((field) => (
          typeof field === 'string'
            ? field !== 'whatsappQrcode'
            : field?.key !== 'whatsappQrcode'
        ))
      : (Array.isArray(defaults?.fields) ? defaults.fields : []),
    printWhatsAppQrCode: resolvePrintWhatsAppQrCode(nextLabelConfig),
    printLayoutMode: String(nextLabelConfig.printLayoutMode || defaults?.printLayoutMode || 'LEGACY').trim().toUpperCase() === 'FREE'
      ? 'FREE'
      : 'LEGACY'
  };
}

function assertFreePrintLayoutConfiguration(settings) {
  const labelConfig = settings?.labelConfigJson || {};
  if (String(labelConfig.printLayoutMode || 'LEGACY').toUpperCase() !== 'FREE') {
    return;
  }

  const editorLayout = labelConfig.editorLayout;
  const elements = Array.isArray(editorLayout?.elements) ? editorLayout.elements : [];
  if (editorLayout?.enabled !== true || !elements.length) {
    throw new BusinessRuleError(
      'Organize e salve o layout personalizado da etiqueta antes de usa-lo na impressao.',
      [],
      { code: 'TOTEM_FREE_LABEL_LAYOUT_NOT_READY' }
    );
  }

  const languageResolution = printerLanguages.resolve({
    ...settings.printerConfigJson,
    ...FIXED_PRINTER_PROFILE,
    ...resolveLabelSize(settings.printerConfigJson)
  });
  // TSPL recebe o layout como bitmap; DRIVER imprime a mesma imagem pelo Windows.
  if (languageResolution.language && !['TSPL', 'DRIVER'].includes(languageResolution.language)) {
    throw new BusinessRuleError(
      `O layout personalizado ainda nao sai em ${languageResolution.language}. Na aba Impressora, escolha a linguagem "Qualquer impressora (pelo Windows)" ou TSPL.`,
      [],
      { code: 'TOTEM_FREE_LABEL_TSPL_REQUIRED' }
    );
  }
}

// Tamanho da etiqueta escolhido no painel (mm). Fora da faixa, volta para 100 x 40.
function resolveLabelSize(config = {}) {
  const width = Number(config?.labelWidth);
  const height = Number(config?.labelHeight);
  const validWidth = Number.isFinite(width) && width >= 20 && width <= 220;
  const validHeight = Number.isFinite(height) && height >= 15 && height <= 300;
  return {
    labelWidth: validWidth ? Math.round(width * 10) / 10 : FIXED_LABEL_WIDTH,
    labelHeight: validHeight ? Math.round(height * 10) / 10 : FIXED_LABEL_HEIGHT
  };
}

function normalizeHexColor(value, fallback) {
  const safeValue = String(value || '').trim();

  if (!safeValue) {
    return fallback;
  }

  const prefixedValue = safeValue.startsWith('#') ? safeValue : `#${safeValue}`;
  return /^#[0-9a-f]{6}$/i.test(prefixedValue) ? prefixedValue.toLowerCase() : fallback;
}

function normalizeOpacity(value, fallback = 0.82) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return fallback;
  }

  return Math.min(1, Math.max(0, Number(numericValue.toFixed(2))));
}


const IDENTIFICATION_MODES = new Set(['SCANNER', 'SEARCH', 'HYBRID']);
const SEARCH_ENABLED_MODES = new Set(['SEARCH', 'HYBRID']);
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
]);

function normalizeIdentificationMode(value) {
  const normalized = String(value || 'HYBRID').trim().toUpperCase();
  return IDENTIFICATION_MODES.has(normalized) ? normalized : 'HYBRID';
}

function normalizeSearchHint(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function isNumericSearchField(field) {
  if (typeof field?.numericOnly === 'boolean') {
    return field.numericOnly;
  }

  const dataType = normalizeSearchHint(field?.dataType);
  if (NUMERIC_SEARCH_FIELD_TYPES.has(dataType)) {
    return true;
  }

  const hint = normalizeSearchHint(`${field?.key || ''} ${field?.label || ''}`);
  return /(cpf|cnpj|telefone|celular|whatsapp|phone|documento|document|codigo|numero|matricula|inscricao|registro)/.test(hint);
}

function normalizeFormFieldIdentity(field) {
  const key = String(field?.key || '').trim().toLowerCase();
  if (key) return `key:${key}`;

  const fieldId = String(field?.fieldId || field?.id || '').trim();
  return fieldId ? `id:${fieldId}` : '';
}

function dedupeFormFields(fields = []) {
  const seen = new Set();

  return (Array.isArray(fields) ? fields : []).filter((field) => {
    const identity = normalizeFormFieldIdentity(field);
    if (!identity || seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

function extractEventFormFields(event) {
  return dedupeFormFields(
    resolveAvailableLabelFields({
      event,
      forms: event?.forms || [],
      registration: null
    }).filter((field) => field.source === 'form')
  );
}

async function hydrateTotemEventForms(event, tenantId) {
  if (!event) return event;

  if (Array.isArray(event.forms) && event.forms.length) {
    return {
      ...event,
      forms: event.forms
    };
  }

  const forms = await totemFormRepository.findByEventIdAndTenantId(event.id, tenantId);

  return {
    ...event,
    forms
  };
}

function buildAvailableLabelFields({ event, registration }) {
  return dedupeFormFields(
    resolveAvailableLabelFields({
      event,
      forms: event?.forms || [],
      registration
    }).filter((field) => field.source === 'form')
  );
}

function normalizeConfiguredSearchFields(layout = {}) {
  const configured = Array.isArray(layout?.searchFields)
    ? layout.searchFields
    : [];
  const seen = new Set();

  const normalized = configured
    .map((field) => ({
      fieldId: String(field?.fieldId || '').trim(),
      fieldKey: String(field?.fieldKey || field?.key || '').trim(),
      label: String(field?.label || '').trim(),
      dataType: String(field?.dataType || '').trim()
    }))
    .filter((field) => {
      const identity = field.fieldId
        ? `id:${field.fieldId.toLowerCase()}`
        : `key:${field.fieldKey.toLowerCase()}`;

      if ((!field.fieldId && !field.fieldKey) || seen.has(identity)) {
        return false;
      }

      seen.add(identity);
      return true;
    });

  if (normalized.length) {
    return normalized;
  }

  const legacyFieldId = String(layout?.searchFieldId || '').trim();
  const legacyFieldKey = String(layout?.searchFieldKey || '').trim();

  if (!legacyFieldId && !legacyFieldKey) {
    return [];
  }

  return [{
    fieldId: legacyFieldId,
    fieldKey: legacyFieldKey,
    label: String(layout?.searchFieldLabel || '').trim(),
    dataType: String(layout?.searchFieldDataType || '').trim()
  }];
}

function matchSearchFieldCandidate(candidates, requested) {
  return candidates.find((field) => (
    requested?.fieldId
    && field.fieldId
    && String(field.fieldId).trim() === String(requested.fieldId).trim()
  )) || candidates.find((field) => (
    requested?.fieldKey
    && field.key
    && String(field.key).trim().toLowerCase() === String(requested.fieldKey).trim().toLowerCase()
  )) || null;
}

function resolveSearchFieldsForEvent(layout, event) {
  const candidates = extractEventFormFields(event)
    .filter(isNumericSearchField);
  const requested = normalizeConfiguredSearchFields(layout);
  const seen = new Set();
  const selected = requested
    .map((field) => matchSearchFieldCandidate(candidates, field))
    .filter(Boolean)
    .filter((field) => {
      const identity = normalizeFormFieldIdentity(field);
      if (!identity || seen.has(identity)) return false;
      seen.add(identity);
      return true;
    });

  if (!selected.length && !requested.length && candidates[0]) {
    selected.push(candidates[0]);
  }

  return { selected, candidates, requested };
}

function buildConfiguredSearchFields(layout = {}) {
  return normalizeConfiguredSearchFields(layout);
}

function serializeSearchFields(fields = []) {
  return (Array.isArray(fields) ? fields : []).map((field) => ({
    fieldId: String(field?.fieldId || '').trim(),
    fieldKey: String(field?.key || field?.fieldKey || '').trim(),
    label: String(field?.label || field?.key || field?.fieldKey || 'Identificacao').trim(),
    dataType: String(field?.dataType || '').trim(),
    numericOnly: typeof field?.numericOnly === 'boolean' ? field.numericOnly : undefined
  }));
}

function formatSearchFieldLabels(fields = []) {
  const labels = (Array.isArray(fields) ? fields : [])
    .map((field) => String(field?.label || field?.key || field?.fieldKey || '').trim())
    .filter(Boolean);

  if (!labels.length) return '';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} ou ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} ou ${labels[labels.length - 1]}`;
}

function modeAllowsSearch(mode) {
  return SEARCH_ENABLED_MODES.has(normalizeIdentificationMode(mode));
}

function normalizeTotemLayout(layout, event, tenant) {
  const baseLayout = createDefaultTotemSettings(event, tenant).layoutJson;
  const nextLayout = {
    ...baseLayout,
    ...cloneObject(layout)
  };
  const companyDisplayName = nextLayout.companyDisplayName
    || nextLayout.displayCompanyName
    || resolveTenantDisplayName(tenant);
  const eventDisplayName = nextLayout.eventDisplayName
    || nextLayout.displayEventName
    || event?.name
    || '';
  const scannerColor = nextLayout.scannerColor || nextLayout.scannerFrameColor || DEFAULT_SCANNER_COLOR;

  return {
    ...nextLayout,
    logoUrl: sanitizeAssetReference(nextLayout.logoUrl) || '',
    faviconUrl: sanitizeAssetReference(nextLayout.faviconUrl) || tenant?.settings?.faviconUrl || '',
    bannerUrl: sanitizeAssetReference(nextLayout.bannerUrl) || '',
    backgroundImageUrl: sanitizeAssetReference(nextLayout.backgroundImageUrl) || '',
    primaryColor: normalizeHexColor(nextLayout.primaryColor, baseLayout.primaryColor),
    secondaryColor: normalizeHexColor(nextLayout.secondaryColor, baseLayout.secondaryColor),
    backgroundColor: normalizeHexColor(nextLayout.backgroundColor, DEFAULT_BACKGROUND_COLOR),
    buttonColor: normalizeHexColor(nextLayout.buttonColor, nextLayout.primaryColor || baseLayout.buttonColor),
    textColor: normalizeHexColor(nextLayout.textColor, DEFAULT_TEXT_COLOR),
    headerColor: normalizeHexColor(nextLayout.headerColor, DEFAULT_SECONDARY_COLOR),
    scannerColor: normalizeHexColor(scannerColor, DEFAULT_SCANNER_COLOR),
    scannerFrameColor: normalizeHexColor(scannerColor, DEFAULT_SCANNER_COLOR),
    onlineStatusColor: normalizeHexColor(nextLayout.onlineStatusColor, DEFAULT_ONLINE_STATUS_COLOR),
    logoBackgroundColor: normalizeHexColor(nextLayout.logoBackgroundColor, DEFAULT_LOGO_BACKGROUND_COLOR),
    searchInputBackgroundColor: normalizeHexColor(nextLayout.searchInputBackgroundColor, DEFAULT_SEARCH_INPUT_BACKGROUND_COLOR),
    searchInputTextColor: normalizeHexColor(nextLayout.searchInputTextColor, DEFAULT_SEARCH_INPUT_TEXT_COLOR),
    keypadKeyColor: normalizeHexColor(nextLayout.keypadKeyColor, DEFAULT_KEYPAD_KEY_COLOR),
    keypadKeyTextColor: normalizeHexColor(nextLayout.keypadKeyTextColor, DEFAULT_KEYPAD_KEY_TEXT_COLOR),
    keypadActionColor: normalizeHexColor(nextLayout.keypadActionColor, nextLayout.buttonColor || DEFAULT_KEYPAD_ACTION_COLOR),
    overlayOpacity: normalizeOpacity(nextLayout.overlayOpacity, baseLayout.overlayOpacity),
    identificationMode: normalizeIdentificationMode(nextLayout.identificationMode),
    searchFields: normalizeConfiguredSearchFields(nextLayout),
    searchFieldId: String(nextLayout.searchFieldId || ''),
    searchFieldKey: String(nextLayout.searchFieldKey || ''),
    searchFieldLabel: String(nextLayout.searchFieldLabel || ''),
    searchFieldDataType: String(nextLayout.searchFieldDataType || ''),
    companyDisplayName,
    displayCompanyName: companyDisplayName,
    eventDisplayName,
    displayEventName: eventDisplayName,
    showFooter: nextLayout.showFooter !== undefined ? Boolean(nextLayout.showFooter) : Boolean(baseLayout.showFooter),
    footerText: nextLayout.footerText || baseLayout.footerText
  };
}

function buildPublicBrandingPayload({ tenant, event, settings }) {
  const layout = settings?.layoutJson || {};
  const footerText = layout.footerText || '';

  return {
    companyDisplayName: layout.companyDisplayName
      || layout.displayCompanyName
      || tenant?.settings?.brandingSettings?.companyName
      || tenant?.name
      || '',
    eventName: layout.eventDisplayName || layout.displayEventName || event?.name || '',
    logoUrl: layout.logoUrl || tenant?.settings?.logoUrl || '',
    faviconUrl: layout.faviconUrl || tenant?.settings?.faviconUrl || '',
    backgroundImageUrl: String(layout.backgroundImageUrl || '').trim(),
    welcomeLabel: layout.welcomeLabel || 'Autoatendimento',
    welcomeTitle: layout.welcomeTitle || 'Escaneie seu QR Code',
    welcomeDescription: layout.welcomeDescription || 'Aponte o QR Code gerado no credenciamento para registrar sua entrada.',
    scannerEyebrow: layout.scannerEyebrow || 'Scanner USB',
    identificationMode: normalizeIdentificationMode(layout.identificationMode),
    searchFields: buildConfiguredSearchFields(layout),
    searchFieldId: layout.searchFieldId || '',
    searchFieldKey: layout.searchFieldKey || '',
    searchFieldLabel: layout.searchFieldLabel || '',
    searchFieldDataType: layout.searchFieldDataType || '',
    manualSearchLabel: layout.manualSearchLabel || 'Ou use a busca manual',
    manualSearchPlaceholder: layout.manualSearchPlaceholder || 'Digite CPF, CNPJ, telefone ou código',
    searchDescription: layout.searchDescription || 'Use o teclado numérico abaixo. A busca será feita por {campos}.',
    searchSectionLabel: layout.searchSectionLabel || 'Busca por {campos}',
    searchHint: layout.searchHint || 'Busca exata no banco por {campos}. Somente números.',
    scannerHeadline: layout.scannerHeadline || 'Scanner físico ativo',
    scannerReadyMessage: layout.scannerReadyMessage || 'Aproxime o QR Code do leitor.',
    showFooter: layout.showFooter === true && Boolean(String(footerText).trim()),
    footerText,
    colors: {
      primary: layout.primaryColor,
      secondary: layout.secondaryColor,
      background: layout.backgroundColor,
      header: layout.headerColor,
      text: layout.textColor,
      scanner: layout.scannerColor || layout.scannerFrameColor,
      button: layout.buttonColor,
      onlineStatus: layout.onlineStatusColor,
      logoBackground: layout.logoBackgroundColor,
      searchInputBackground: layout.searchInputBackgroundColor,
      searchInputText: layout.searchInputTextColor,
      keypadKey: layout.keypadKeyColor,
      keypadKeyText: layout.keypadKeyTextColor,
      keypadAction: layout.keypadActionColor
    },
    updatedAt: settings?.updatedAt || event?.updatedAt || tenant?.updatedAt || null
  };
}

function mergeTotemSettings(baseSettings, persistedSettings, event, tenant) {
  const mergedPrinterConfig = {
    ...cloneObject(baseSettings.printerConfigJson),
    ...cloneObject(persistedSettings?.printerConfigJson)
  };
  const printerLanguage = normalizePrinterLanguage(
    mergedPrinterConfig.printerLanguage || mergedPrinterConfig.model
  );
  const connectionType = normalizePrinterConnectionType(mergedPrinterConfig.connectionType);
  const printerName = String(mergedPrinterConfig.printerName || '').trim();
  const printerHost = connectionType === 'ip'
    ? String(mergedPrinterConfig.ip || '').trim()
    : '';
  const printerPort = normalizePrinterPort(mergedPrinterConfig.port || 9100);

  return {
    ...cloneObject(baseSettings),
    ...cloneObject(persistedSettings),
    layoutJson: normalizeTotemLayout({
      ...cloneObject(baseSettings.layoutJson),
      ...cloneObject(persistedSettings?.layoutJson)
    }, event, tenant),
    labelConfigJson: normalizeLabelConfig(
      persistedSettings?.labelConfigJson,
      baseSettings.labelConfigJson
    ),
    printerConfigJson: {
      ...mergedPrinterConfig,
      ...FIXED_PRINTER_PROFILE,
      ...resolveLabelSize(mergedPrinterConfig),
      printerLanguage,
      model: printerLanguage,
      destination: {
        ...cloneObject(mergedPrinterConfig.destination),
        type: connectionType === 'ip' ? 'network' : connectionType,
        printerName: connectionType === 'ip' ? null : printerName,
        host: printerHost || null,
        port: printerPort
      },
      profile: {
        ...cloneObject(mergedPrinterConfig.profile),
        language: printerLanguage,
        dpi: FIXED_PRINTER_PROFILE.dpi,
        widthMm: resolveLabelSize(mergedPrinterConfig).labelWidth,
        heightMm: resolveLabelSize(mergedPrinterConfig).labelHeight,
        gapMm: FIXED_PRINTER_PROFILE.gapMm,
        speed: FIXED_PROFILE_SPEED,
        density: FIXED_PRINTER_PROFILE.density,
        copies: FIXED_PRINTER_PROFILE.copies
      }
    },
    updatedAt: persistedSettings?.updatedAt || baseSettings.updatedAt || null
  };
}

function buildSettingsForEvent(event, tenant, persistedSetting = null) {
  const defaults = createDefaultTotemSettings(event, tenant);

  if (!persistedSetting) {
    return {
      ...defaults,
      layoutJson: normalizeTotemLayout(defaults.layoutJson, event, tenant),
      updatedAt: null
    };
  }

  return mergeTotemSettings(defaults, {
    id: persistedSetting.publicId,
    layoutJson: persistedSetting.layoutJson,
    useLabelPrint: persistedSetting.useLabelPrint,
    labelConfigJson: persistedSetting.labelConfigJson,
    printerConfigJson: persistedSetting.printerConfigJson,
    updatedAt: persistedSetting.updatedAt
  }, event, tenant);
}


const TOTEM_PUBLICATION_KEY = '__publication';
const TOTEM_PUBLICATION_SCOPE = 'totem';

function stripTotemPublicationLayout(layout = {}) {
  const nextLayout = cloneObject(layout);
  delete nextLayout[TOTEM_PUBLICATION_KEY];
  return nextLayout;
}

function resolveTotemPublication(persistedSetting = null) {
  const rawPublication = persistedSetting?.layoutJson?.[TOTEM_PUBLICATION_KEY]?.[TOTEM_PUBLICATION_SCOPE];
  const hasPublicationEnvelope = isObject(rawPublication);
  const hasDraft = isObject(rawPublication?.draft);
  const legacyPublished = Boolean(persistedSetting) && !hasPublicationEnvelope;

  return {
    hasDraft,
    draft: hasDraft ? cloneObject(rawPublication.draft) : null,
    draftSavedAt: rawPublication?.draftSavedAt || null,
    revision: Number(rawPublication?.revision || (legacyPublished ? 1 : 0)),
    publishedRevision: Number(rawPublication?.publishedRevision || (legacyPublished ? 1 : 0)),
    publishedAt: rawPublication?.publishedAt || (legacyPublished ? persistedSetting?.updatedAt || null : null),
    legacyPublished
  };
}

function buildPublishedSettingsForEvent(event, tenant, persistedSetting = null) {
  if (!persistedSetting) {
    return buildSettingsForEvent(event, tenant, null);
  }

  return buildSettingsForEvent(event, tenant, {
    ...persistedSetting,
    layoutJson: stripTotemPublicationLayout(persistedSetting.layoutJson)
  });
}

function buildAdminSettingsForEvent(event, tenant, persistedSetting = null) {
  const publication = resolveTotemPublication(persistedSetting);
  if (!publication.hasDraft) {
    return buildPublishedSettingsForEvent(event, tenant, persistedSetting);
  }

  const defaults = createDefaultTotemSettings(event, tenant);
  return mergeTotemSettings(defaults, {
    ...publication.draft,
    id: persistedSetting?.publicId || null,
    updatedAt: publication.draftSavedAt || persistedSetting?.updatedAt || null
  }, event, tenant);
}

function buildTotemPublicationDto(persistedSetting = null) {
  const publication = resolveTotemPublication(persistedSetting);

  return {
    hasDraft: publication.hasDraft,
    draftSavedAt: publication.draftSavedAt,
    revision: publication.revision,
    publishedRevision: publication.publishedRevision,
    publishedAt: publication.publishedAt,
    // O que o Totem publico usa hoje para imprimir (o rascunho so vale depois de publicar).
    publishedPrint: publication.publishedRevision > 0 && persistedSetting
      ? {
          useLabelPrint: Boolean(persistedSetting.useLabelPrint),
          connectionType: String(persistedSetting.printerConfigJson?.connectionType || ''),
          printerName: String(persistedSetting.printerConfigJson?.printerName || '').trim(),
          ip: String(persistedSetting.printerConfigJson?.ip || '').trim(),
          port: persistedSetting.printerConfigJson?.port || null
        }
      : null
  };
}

function buildTotemDraftSnapshot(settings) {
  return {
    layoutJson: stripTotemPublicationLayout(settings?.layoutJson),
    useLabelPrint: Boolean(settings?.useLabelPrint),
    labelConfigJson: cloneObject(settings?.labelConfigJson),
    printerConfigJson: cloneObject(settings?.printerConfigJson)
  };
}

function buildTotemPublicationLayout(publishedLayout, publication) {
  return {
    ...stripTotemPublicationLayout(publishedLayout),
    [TOTEM_PUBLICATION_KEY]: {
      [TOTEM_PUBLICATION_SCOPE]: publication
    }
  };
}

function buildRegistrantSummary(registrant, labelModel) {
  return {
    id: registrant.publicId,
    name: labelModel.name || 'Participante',
    company: labelModel.company || '',
    city: labelModel.city || '',
    phone: labelModel.phone || '',
    email: labelModel.email || '',
    document: labelModel.document || '',
    ingressType: labelModel.ingressType || 'Credenciado'
  };
}

function buildTenantSummary(tenant) {
  return {
    id: tenant?.publicId || null,
    slug: tenant?.slug || 'empresa-teste',
    name: tenant?.name || 'Empresa Teste',
    displayName: tenant?.settings?.brandingSettings?.companyName || tenant?.name || 'Empresa Teste',
    logoUrl: tenant?.settings?.logoUrl || '',
    faviconUrl: tenant?.settings?.faviconUrl || '',
    settings: tenant?.settings ? {
      brandingSettings: tenant.settings.brandingSettings || null,
      logoUrl: tenant.settings.logoUrl || '',
      faviconUrl: tenant.settings.faviconUrl || '',
      updatedAt: tenant.settings.updatedAt || null
    } : null
  };
}

// A etiqueta usa a mesma logo que o Totem mostra: a do Totem ou, se nao houver, a da empresa.
function withLabelBranding(settings, tenant, event = null) {
  const layout = settings?.layoutJson || {};
  const logoUrl = String(layout.logoUrl || event?.logoUrl || tenant?.settings?.logoUrl || tenant?.logoUrl || '').trim();
  if (!settings || logoUrl === String(layout.logoUrl || '')) return settings;
  return { ...settings, layoutJson: { ...layout, logoUrl } };
}

function buildTestLabelModel(event, settings) {
  const eventName = event?.name || 'Evento de demonstracao';
  const labelConfig = settings?.labelConfigJson || {};
  const qrConfig = labelConfig.qr && typeof labelConfig.qr === 'object'
    ? labelConfig.qr
    : {};
  const qrEnabled = typeof qrConfig.enabled === 'boolean'
    ? qrConfig.enabled
    : Boolean(
        labelConfig.printWhatsAppQrCode
        || labelConfig.generateWhatsAppQrCode
        || labelConfig.printQrcode
        || labelConfig.showQrCode
      );
  const configuredQrUrl = qrEnabled
    ? buildWhatsAppUrl('(11) 91234-5678', qrConfig.defaultCountryCode || '55')
    : '';
  const publishedFormFields = extractEventFormFields(event);
  const syntheticData = Object.fromEntries(
    publishedFormFields.map((field, index) => [
      field.key,
      index === 0 ? 'PARTICIPANTE TESTE' : `VALOR DE TESTE ${index + 1}`
    ])
  );
  const configuredFields = Array.isArray(settings?.labelConfigJson?.fields)
    ? settings.labelConfigJson.fields
    : [];
  const visibleFields = resolveConfiguredLabelFields({
    fieldConfig: configuredFields,
    participantData: syntheticData,
    formFields: publishedFormFields
  });

  return {
    name: visibleFields[0]?.value || '',
    company: '',
    city: '',
    event: eventName,
    logoUrl: settings?.layoutJson?.logoUrl || '',
    logoFallback: String(eventName).split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'EV',
    visibleFields,
    activeQrcodeValue: configuredQrUrl,
    activeQrcodeLabel: configuredQrUrl ? 'QR Code de teste' : '',
    printLayoutMode: String(labelConfig.printLayoutMode || 'LEGACY').trim().toUpperCase() === 'FREE' ? 'FREE' : 'LEGACY',
    editorLayout: labelConfig.editorLayout && typeof labelConfig.editorLayout === 'object'
      ? labelConfig.editorLayout
      : null,
    diagnostic: false,
    labelWidth: Number(settings?.printerConfigJson?.labelWidth || FIXED_LABEL_WIDTH),
    labelHeight: Number(settings?.printerConfigJson?.labelHeight || FIXED_LABEL_HEIGHT)
  };
}

function resolveLanguageProvider(printerConfig) {
  const resolution = printerLanguages.resolve(printerConfig);
  if (!resolution.provider) {
    throw new BusinessRuleError(
      'Nao foi possivel detectar automaticamente a linguagem da impressora. Selecione a linguagem manualmente.',
      [],
      { code: 'TOTEM_PRINTER_LANGUAGE_UNDETECTED' }
    );
  }
  return resolution;
}

function buildLocalPrintJob({ labelModel, printerConfig, kind = 'label' }) {
  const normalizedPrinterConfig = { ...printerConfig, ...FIXED_PRINTER_PROFILE, ...resolveLabelSize(printerConfig) };
  const languageResolution = resolveLanguageProvider(normalizedPrinterConfig);
  const isTspl = languageResolution.language === 'TSPL';
  const isDriver = languageResolution.language === 'DRIVER';
  if (isDriver && normalizePrinterConnectionType(normalizedPrinterConfig.connectionType) === 'ip') {
    throw new BusinessRuleError(
      'Impressoras de rede por IP precisam de uma linguagem de etiqueta (TSPL, ZPL ou EPL). Para imprimir pelo driver, instale a impressora no Windows.',
      [],
      { code: 'TOTEM_DRIVER_REQUIRES_WINDOWS_PRINTER' }
    );
  }
  const payload = languageResolution.provider.buildLabel(labelModel, normalizedPrinterConfig);
  const layoutDiagnostics = payload?.layoutDiagnostics || null;
  if (isTspl && String(labelModel?.printLayoutMode || 'LEGACY').toUpperCase() === 'FREE' && layoutDiagnostics?.renderedMode === 'LEGACY') {
    throw new BusinessRuleError(
      'O layout personalizado nao pode ser convertido para o modo legado durante a impressao.',
      [],
      {
        code: 'TOTEM_FREE_LABEL_RENDER_FALLBACK_BLOCKED',
        reasonCode: layoutDiagnostics?.reasonCode || null,
        reason: layoutDiagnostics?.reason || null
      }
    );
  }
  const helperRenderSpec = isDriver
    ? buildDriverHelperRenderSpec(labelModel, normalizedPrinterConfig)
    : isTspl
      ? buildFreeHelperRenderSpec(labelModel, normalizedPrinterConfig)
      : null;
  const qrDiagnostics = payload?.qrDiagnostics || null;
  const encoding = isTspl ? 'ascii' : 'utf8';
  const contentBuffer = Buffer.isBuffer(payload)
    ? payload
    : Buffer.from(String(payload || ''), encoding);

  if (!contentBuffer.length) {
    throw new BusinessRuleError(
      'Nao foi possivel gerar o conteudo da etiqueta.',
      [],
      { code: 'TOTEM_LABEL_PAYLOAD_EMPTY' }
    );
  }

  const payloadText = contentBuffer.toString(encoding);
  const payloadLines = payloadText.split(/\r\n/).filter(Boolean);
  const printTerminator = Buffer.from('PRINT 1,1\r\n', 'ascii');
  const knownTsplCommands = [
    'SIZE', 'GAP', 'SPEED', 'DENSITY', 'DIRECTION', 'REFERENCE',
    'CLS', 'BOX', 'TEXT', 'BAR', 'BITMAP', 'PRINT'
  ];
  const commands = isTspl
    ? knownTsplCommands.filter((command) => {
        const suffix = command === 'CLS' ? '\r\n' : ' ';
        return contentBuffer.includes(Buffer.from(`${command}${suffix}`, 'ascii'));
      })
    : [...new Set(payloadLines.map((line) => line.trim().split(/\s+/)[0]).filter(Boolean))];
  const payloadDiagnostics = {
    byteLength: contentBuffer.length,
    encoding,
    terminaComCrLf: contentBuffer.length >= 2
      && contentBuffer[contentBuffer.length - 2] === 0x0d
      && contentBuffer[contentBuffer.length - 1] === 0x0a,
    possuiBom: contentBuffer.length >= 3
      && contentBuffer[0] === 0xef
      && contentBuffer[1] === 0xbb
      && contentBuffer[2] === 0xbf,
    possuiPrint: contentBuffer.length >= printTerminator.length
      && contentBuffer.subarray(-printTerminator.length).equals(printTerminator),
    primeiraLinha: payloadLines[0] || '',
    ultimaLinha: payloadLines[payloadLines.length - 1] || '',
    comandosUtilizados: commands
  };
  if (qrDiagnostics) {
    payloadDiagnostics.qr = qrDiagnostics;
  }

  if (isTspl && kind === 'test-label') {
    payloadDiagnostics.etapaTeste = 5;
    payloadDiagnostics.descricaoEtapa = 'Layout TSPL completo';
  }

  if (isTspl) {
    console.log('[TSPL_PAYLOAD_DIAGNOSTICS]', payloadDiagnostics);
  }

  return {
    id: crypto.randomUUID(),
    kind,
    createdAt: new Date().toISOString(),
    dataType: 'RAW',
    language: languageResolution.language,
    detectionMethod: languageResolution.method,
    contentEncoding: 'base64',
    contentBase64: contentBuffer.toString('base64'),
    renderSpec: helperRenderSpec,
    payloadDiagnostics: {
      ...payloadDiagnostics,
      layout: layoutDiagnostics || helperRenderSpec?.diagnostics || null,
      helperRenderMode: helperRenderSpec?.mode || null
    },
    copies: FIXED_PRINTER_PROFILE.copies,
    destination: {
      type: normalizePrinterConnectionType(printerConfig.connectionType) === 'ip' ? 'network' : normalizePrinterConnectionType(printerConfig.connectionType),
      connectionType: normalizePrinterConnectionType(printerConfig.connectionType),
      transportMode: FIXED_PRINTER_PROFILE.transportMode,
      printerName: String(printerConfig.printerName || '').trim(),
      host: String(printerConfig.ip || '').trim(),
      ip: String(printerConfig.ip || '').trim(),
      port: normalizePrinterPort(printerConfig.port || 9100)
    },
    profile: {
      manufacturer: String(printerConfig.manufacturer || '').trim(),
      model: String(printerConfig.printerModel || printerConfig.printerName || '').trim(),
      language: languageResolution.language,
      dpi: FIXED_PRINTER_PROFILE.dpi,
      widthMm: resolveLabelSize(printerConfig).labelWidth,
      heightMm: resolveLabelSize(printerConfig).labelHeight,
      gapMm: FIXED_PRINTER_PROFILE.gapMm,
      speed: FIXED_PROFILE_SPEED,
      density: FIXED_PRINTER_PROFILE.density
    }
  };
}

function normalizePrinterConnectionType(value) {
  const normalizedValue = String(value || 'ip').trim().toLowerCase() || 'ip';

  if (normalizedValue === 'manual' || normalizedValue === 'manual-browser') {
    return 'manual-browser';
  }

  if (normalizedValue === 'port') {
    return 'usb';
  }

  if (normalizedValue === 'network') {
    return 'ip';
  }

  return normalizedValue;
}

function normalizeTransportMode(value) {
  const normalizedValue = String(value || 'raw').trim().toLowerCase();
  return normalizedValue === 'driver' ? 'windows-driver' : normalizedValue;
}

function normalizePrinterLanguage(value) {
  const normalizedValue = String(value || 'TSPL').trim().toUpperCase();
  return normalizedValue && normalizedValue !== 'AUTO' ? normalizedValue : 'TSPL';
}

function normalizePrinterPort(value) {
  const numericValue = Number(value);

  if (!Number.isInteger(numericValue) || numericValue < 1 || numericValue > 65535) {
    return null;
  }

  return numericValue;
}

function normalizePrinterTestConfig(payload = {}) {
  const input = cloneObject(payload?.printerConfig || payload?.printerConfigJson);
  if (!Object.keys(input).length) return {};

  const printerLanguage = normalizePrinterLanguage(input.printerLanguage || input.model);

  return {
    ...input,
    ...FIXED_PRINTER_PROFILE,
    ...resolveLabelSize(input),
    connectionType: normalizePrinterConnectionType(input.connectionType),
    printerLanguage,
    model: printerLanguage,
  };
}

function resolvePrintExecutionOrigin() {
  return {
    hostname: os.hostname(),
    executionMode: 'local-print-service',
    message: 'O backend gera a etiqueta; comunicacao e impressao sao executadas no computador do Totem.'
  };
}

function isPrivateIpv4Address(host) {
  const safeHost = String(host || '').trim();

  if (!safeHost) {
    return false;
  }

  if (/^10\./.test(safeHost) || /^192\.168\./.test(safeHost)) {
    return true;
  }

  const match = safeHost.match(/^172\.(\d{1,3})\./);
  if (!match) {
    return false;
  }

  const secondOctet = Number(match[1]);
  return secondOctet >= 16 && secondOctet <= 31;
}

function resolvePrinterDiagnostics({ settings = null, printerConfig = null } = {}) {
  const configSource = printerConfig || settings?.printerConfigJson || {};
  const config = cloneObject(configSource);
  const enabled = settings ? Boolean(settings.useLabelPrint) : true;
  const connectionType = normalizePrinterConnectionType(config.connectionType);
  const transportMode = normalizeTransportMode(config.transportMode);
  const printerLanguage = normalizePrinterLanguage(config.printerLanguage || config.model);
  const languageResolution = printerLanguages.resolve({ ...config, printerLanguage });
  const host = String(config.ip || '').trim();
  const port = normalizePrinterPort(config.port || 9100);
  const timeoutMs = Number(config.timeoutMs || 5000);
  const agentCode = String(config.agentCode || '').trim();
  const terminalName = String(config.terminalName || '').trim();
  const printerName = String(config.printerName || '').trim();
  const copies = Number(config.copies || 1);
  const labelWidth = Number(config.labelWidth || FIXED_LABEL_WIDTH);
  const labelHeight = Number(config.labelHeight || FIXED_LABEL_HEIGHT);
  const issues = [];
  const warnings = [];
  let status = 'ready';
  let code = null;
  let message = 'Pronto para imprimir pela impressora de rede configurada.';

  if (!enabled) {
    status = 'disabled';
    code = 'TOTEM_LABEL_PRINT_DISABLED';
    message = 'A impressao automatica de etiqueta esta desativada para este evento.';
  } else if (connectionType === 'manual-browser') {
    status = 'manual_ready';
    code = 'TOTEM_MANUAL_BROWSER_READY';
    message = 'A impressao sera concluida manualmente pelo navegador apos o check-in.';
  } else if (connectionType === 'local-agent') {
    if (!agentCode) {
      status = 'invalid';
      code = 'TOTEM_PRINT_AGENT_CODE_MISSING';
      issues.push('Informe o codigo do agente local para vincular a impressao deste evento.');
      message = 'Selecione ou informe um agente local para utilizar impressao fora da rede do backend.';
    } else {
      status = 'agent_pending';
      code = 'TOTEM_PRINT_AGENT_PENDING';
      warnings.push('A fila do agente local ainda nao esta conectada neste ambiente. A configuracao foi preparada para a proxima etapa.');
      message = 'Agente local vinculado. A impressao automatica dependera da fila/agente quando esta etapa for ativada.';
    }
  } else if (connectionType === 'windows' || connectionType === 'windows-share' || connectionType === 'usb') {
    if (!printerName) {
      status = 'invalid';
      code = 'TOTEM_PRINTER_NAME_MISSING';
      issues.push('Informe o nome da impressora instalada no computador do Totem.');
      message = 'Selecione ou informe a impressora instalada no computador do Totem.';
    } else {
      status = 'agent_pending';
      code = 'TOTEM_PRINT_HELPER_PENDING';
      warnings.push('O servico de impressao local precisa estar ativo no computador do Totem.');
      message = 'Impressora configurada. Aguardando o servico de impressao local.';
    }
  } else if (!SUPPORTED_PRINT_CONNECTION_TYPES.has(connectionType)) {
    status = 'unsupported';
    code = 'TOTEM_PRINTER_CONNECTION_UNSUPPORTED';
    issues.push(`O tipo de conexao "${connectionType}" ainda nao possui impressao automatica nesta fase.`);
    message = 'Nesta fase, a impressao automatica esta disponivel apenas para impressoras IP/rede.';
  } else if (!SUPPORTED_TRANSPORT_MODES.has(transportMode)) {
    status = 'unsupported';
    code = 'TOTEM_PRINTER_TRANSPORT_UNSUPPORTED';
    issues.push(`O modo de envio "${transportMode}" nao e compativel com a conexao ${connectionType}.`);
    message = connectionType === 'ip'
      ? 'Impressoras IP/rede recebem os comandos em modo RAW pela porta TCP configurada.'
      : 'O modo Driver do Windows depende do servico de impressao local.';
  } else if (!SUPPORTED_PRINTER_LANGUAGES.has(printerLanguage)) {
    status = 'unsupported';
    code = 'TOTEM_PRINTER_LANGUAGE_UNSUPPORTED';
    issues.push(`A linguagem "${printerLanguage}" ainda nao possui geracao automatica de etiqueta.`);
    message = 'Selecione uma linguagem disponibilizada por um provider de impressao.';
  } else if (!host) {
    status = 'invalid';
    code = 'TOTEM_PRINTER_IP_MISSING';
    issues.push('IP da impressora nao configurado.');
    message = 'Informe o IP da impressora para habilitar a emissao automatica.';
  } else if (port === null) {
    status = 'invalid';
    code = 'TOTEM_PRINTER_PORT_INVALID';
    issues.push('Porta da impressora invalida.');
    message = 'A porta da impressora precisa estar entre 1 e 65535.';
  }

  if (host && isPrivateIpv4Address(host)) {
    warnings.push('IP privado detectado. A comunicacao sera executada pelo servico local no computador do Totem.');
  }

  if (printerLanguage === 'AUTO' && !languageResolution.language) {
    warnings.push('A linguagem nao pode ser identificada pelo nome/modelo. O teste de comunicacao continuara, mas a linguagem devera ser selecionada manualmente antes de imprimir.');
  }

  return {
    enabled,
    automaticPrintingSupported: SUPPORTED_PRINT_CONNECTION_TYPES.has(connectionType)
      && SUPPORTED_TRANSPORT_MODES.has(transportMode)
      && Boolean(languageResolution.provider),
    connectionType,
    transportMode,
    printerLanguage,
    resolvedPrinterLanguage: languageResolution.language,
    languageDetectionMethod: languageResolution.method,
    host,
    port,
    model: printerLanguage,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 5000,
    agentCode,
    terminalName,
    printerName,
    copies: Number.isFinite(copies) && copies > 0 ? copies : 1,
    labelWidth: Number.isFinite(labelWidth) && labelWidth > 0 ? labelWidth : FIXED_LABEL_WIDTH,
    labelHeight: Number.isFinite(labelHeight) && labelHeight > 0 ? labelHeight : FIXED_LABEL_HEIGHT,
    status,
    code,
    message,
    issues,
    warnings,
    executionOrigin: resolvePrintExecutionOrigin()
  };
}

function buildPrintFailureResult({ diagnostics, message, code }) {
  return {
    success: false,
    code: code || diagnostics?.code || 'TOTEM_LABEL_PRINT_FAILED',
    message: message || diagnostics?.message || 'Nao foi possivel imprimir a etiqueta configurada.',
    diagnostics: diagnostics || null,
    reprintAvailable: diagnostics?.connectionType === 'ip'
  };
}

function buildCommunicationChecks(diagnostics, overrides = {}) {
  const language = diagnostics.resolvedPrinterLanguage || null;
  return [
    { key: 'printer', label: 'Impressora encontrada', status: diagnostics.host || diagnostics.printerName ? 'success' : 'error' },
    { key: 'port', label: `Porta ${diagnostics.port || 9100} aberta`, status: overrides.port || 'pending' },
    { key: 'communication', label: 'Comunicacao OK', status: overrides.communication || 'pending' },
    { key: 'language', label: language ? `Linguagem ${language} aceita` : 'Linguagem nao identificada', status: language ? 'success' : 'warning' },
    { key: 'printing', label: 'Impressao disponivel', status: diagnostics.automaticPrintingSupported ? 'success' : 'warning' }
  ];
}

async function persistLastPrinterTest(persistedSetting, printerConfig, test) {
  if (!persistedSetting?.id) return;
  await totemSettingRepository.updatePrinterConfigById(persistedSetting.id, {
    ...cloneObject(persistedSetting.printerConfigJson),
    lastTest: {
      testedAt: new Date().toISOString(),
      ...test
    }
  });
}

async function ensurePrinterTestSetting({ persistedSetting, event, tenant, settings, printerConfig }) {
  if (persistedSetting) return persistedSetting;
  return totemSettingRepository.upsertByEventId({
    eventId: event.id,
    tenantId: tenant.id,
    layoutJson: settings.layoutJson,
    useLabelPrint: settings.useLabelPrint,
    labelConfigJson: settings.labelConfigJson,
    printerConfigJson: printerConfig,
    actorUserId: null
  });
}

function buildManualBrowserPrintResult(diagnostics, message = 'A etiqueta esta pronta para impressao manual no navegador.') {
  return {
    success: true,
    manualRequired: true,
    provider: 'manual-browser',
    code: 'TOTEM_MANUAL_BROWSER_READY',
    message,
    diagnostics: {
      ...diagnostics,
      status: 'manual_ready',
      message
    },
    reprintAvailable: false
  };
}

function buildLocalAgentPendingResult(diagnostics) {
  return {
    success: false,
    queued: false,
    agentRequired: true,
    provider: 'local-agent',
    code: diagnostics?.code || 'TOTEM_PRINT_AGENT_PENDING',
    message: diagnostics?.message || 'O agente local ainda nao esta disponivel para concluir a impressao automatica.',
    diagnostics: diagnostics || null,
    reprintAvailable: false
  };
}

function buildPrinterRuleError(diagnostics, fallbackMessage) {
  return new BusinessRuleError(
    diagnostics?.message || fallbackMessage || 'Nao foi possivel concluir a impressao da etiqueta.',
    [],
    {
      code: diagnostics?.code || 'TOTEM_PRINTER_CONFIG_INVALID'
    }
  );
}

function assertValidPrintConfiguration(settings) {
  const diagnostics = resolvePrinterDiagnostics({ settings });

  if (!settings?.useLabelPrint) {
    return diagnostics;
  }

  if (['invalid', 'unsupported'].includes(diagnostics.status)) {
    throw buildPrinterRuleError(
      diagnostics,
      'Nao foi possivel salvar a configuracao de impressao com os campos atuais.'
    );
  }

  return diagnostics;
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

function logTotemPrint(stage, payload = {}) {
  console.info('[TOTEM_PRINT]', stage, payload);
}

function buildLabelPreview(settings, labelModel, printedLabel = false) {
  const selectedFields = Array.isArray(labelModel?.selectedFields) ? labelModel.selectedFields : [];
  const previewFields = Array.isArray(labelModel?.visibleFields)
    ? labelModel.visibleFields
        .map((field) => ({
          key: field.key,
          label: field.label || field.key,
          value: field.value || ''
        }))
        .filter((entry) => Boolean(entry.value))
    : [];
  const qrValue = labelModel?.printWhatsAppQrCode ? (labelModel?.activeQrcodeValue || '') : '';
  const qrLabel = labelModel?.printWhatsAppQrCode ? (labelModel?.activeQrcodeLabel || '') : '';

  return {
    enabled: Boolean(settings?.useLabelPrint),
    printed: Boolean(printedLabel),
    printLayoutMode: String(settings?.labelConfigJson?.printLayoutMode || 'LEGACY').toUpperCase() === 'FREE' ? 'FREE' : 'LEGACY',
    fields: selectedFields,
    whatsappQrUrl: labelModel?.whatsappQrcode || '',
    qrValue,
    qrLabel,
    previewData: Boolean(settings?.useLabelPrint)
      ? {
          branding: {
            logoUrl: labelModel?.logoUrl || '',
            logoFallback: labelModel?.logoFallback || 'EV'
          },
          participant: {
            name: labelModel?.name || 'Participante',
            company: labelModel?.company || '',
            city: labelModel?.city || '',
            role: labelModel?.role || '',
            document: labelModel?.document || '',
            phone: labelModel?.phone || '',
            email: labelModel?.email || '',
            ingressType: labelModel?.ingressType || ''
          },
          event: {
            name: labelModel?.event || 'Evento'
          },
          printer: {
            width: resolveLabelSize(settings?.printerConfigJson).labelWidth,
            height: resolveLabelSize(settings?.printerConfigJson).labelHeight,
            dpi: Number(settings?.printerConfigJson?.dpi || 203),
            copies: Number(settings?.printerConfigJson?.copies || 1),
            transportMode: normalizeTransportMode(settings?.printerConfigJson?.transportMode),
            printerLanguage: normalizePrinterLanguage(
              settings?.printerConfigJson?.printerLanguage || settings?.printerConfigJson?.model
            ),
            model: normalizePrinterLanguage(
              settings?.printerConfigJson?.printerLanguage || settings?.printerConfigJson?.model
            )
          },
          qr: {
            value: qrValue,
            label: qrLabel || 'QR Code'
          },
          fields: previewFields
        }
      : null
  };
}

function buildPortableDefaultLabelConfig(labelConfig = {}) {
  const next = cloneObject(labelConfig);
  const fields = Array.isArray(next.fields) ? next.fields : [];

  next.fields = fields.map((field) => {
    if (!field || typeof field !== 'object' || Array.isArray(field)) {
      return field;
    }

    const portableField = { ...field };
    delete portableField.fieldId;
    return portableField;
  });

  if (isObject(next.qr)) {
    next.qr = { ...next.qr };
    delete next.qr.phoneFieldId;
  }

  return next;
}

function resolveTenantDefaultLabel(settings) {
  const customSettings = cloneObject(settings?.customSettings);
  const totemSettings = cloneObject(customSettings?.totem);
  const defaultLabelConfig = isObject(totemSettings?.defaultLabelConfig)
    ? cloneObject(totemSettings.defaultLabelConfig)
    : null;

  return {
    configured: Boolean(defaultLabelConfig),
    labelConfigJson: defaultLabelConfig,
    updatedAt: totemSettings?.defaultLabelUpdatedAt || settings?.updatedAt || null
  };
}

class TotemService {
  async getDefaultLabelConfiguration({ tenant }) {
    const settings = await tenantSettingRepository.findByTenantId(tenant.id);
    return resolveTenantDefaultLabel(settings);
  }

  async saveDefaultLabelConfiguration({
    tenant,
    payload,
    actorUser,
    requestContext
  }) {
    const previousSettings = await tenantSettingRepository.findByTenantId(tenant.id);
    const previousCustomSettings = cloneObject(previousSettings?.customSettings);
    const previousTotemSettings = cloneObject(previousCustomSettings?.totem);
    const portableLabelConfig = buildPortableDefaultLabelConfig(payload?.labelConfigJson);
    const now = new Date().toISOString();

    const updatedSettings = await tenantSettingRepository.upsertByTenantId(
      tenant.id,
      {
        customSettings: {
          ...previousCustomSettings,
          totem: {
            ...previousTotemSettings,
            defaultLabelConfig: portableLabelConfig,
            defaultLabelUpdatedAt: now
          }
        }
      },
      actorUser?.id || null
    );

    await auditService.log({
      action: 'TOTEM_DEFAULT_LABEL_UPDATED',
      entityName: 'tenant_settings',
      entityPublicId: updatedSettings.publicId,
      beforeData: resolveTenantDefaultLabel(previousSettings),
      afterData: resolveTenantDefaultLabel(updatedSettings),
      tenantId: tenant.id,
      userId: actorUser?.id || null,
      sessionId: requestContext?.session?.internalId || null,
      requestContext
    });

    return {
      message: 'Etiqueta padrão salva com sucesso.',
      ...resolveTenantDefaultLabel(updatedSettings)
    };
  }

  async getAdminConfiguration({ tenant, eventPublicId }) {
    const eventBase = await eventRepository.findWithConfigByPublicIdAndTenantId(eventPublicId, tenant.id);

    if (!eventBase) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const event = await hydrateTotemEventForms(eventBase, tenant.id);
    const persistedSetting = await totemSettingRepository.findByEventIdAndTenantId(event.id, tenant.id);
    const settings = buildAdminSettingsForEvent(event, tenant, persistedSetting);
    const latestRegistration = await registrantRepository.findLatestByEventIdAndTenantId(event.id, tenant.id);
    const availableLabelFields = buildAvailableLabelFields({
      event,
      registration: latestRegistration
    });

    return {
      event: toPublicEventDto(event),
      tenant: buildTenantSummary(tenant),
      availableLabelFields,
      publication: buildTotemPublicationDto(persistedSetting),
      settings: {
        ...settings,
        printerDiagnostics: resolvePrinterDiagnostics({ settings })
      }
    };
  }

  async saveAdminConfiguration({
    tenant,
    eventPublicId,
    payload,
    actorUser,
    requestContext
  }) {
    const eventBase = await eventRepository.findWithConfigByPublicIdAndTenantId(eventPublicId, tenant.id);

    if (!eventBase) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const event = await hydrateTotemEventForms(eventBase, tenant.id);
    const previousSetting = await totemSettingRepository.findByEventIdAndTenantId(event.id, tenant.id);
    const currentSettings = buildAdminSettingsForEvent(event, tenant, previousSetting);
    const requestedLayout = cloneObject(payload?.layoutJson);
    if (Object.keys(requestedLayout).length) {
      const identificationMode = normalizeIdentificationMode(
        requestedLayout.identificationMode || currentSettings.layoutJson.identificationMode
      );
      const nextLayout = {
        ...requestedLayout,
        identificationMode
      };

      if (modeAllowsSearch(identificationMode)) {
        const { selected, candidates, requested } = resolveSearchFieldsForEvent(nextLayout, event);

        if (!selected.length) {
          throw new ValidationError(
            'A busca do Totem precisa de pelo menos um campo numerico publicado no formulario do evento.',
            [
              {
                field: 'layoutJson.searchFields',
                message: 'Selecione um ou mais campos numericos, como CPF, telefone, codigo ou numero de inscricao.'
              }
            ],
            { code: 'TOTEM_SEARCH_FIELD_REQUIRED' }
          );
        }

        if (requested.length && selected.length !== requested.length) {
          const invalidRequested = requested.filter((field) => !matchSearchFieldCandidate(candidates, field));
          throw new ValidationError(
            'Um dos campos escolhidos para a busca nao esta disponivel como campo numerico neste formulario.',
            [
              {
                field: 'layoutJson.searchFields',
                message: `Revise os campos selecionados: ${invalidRequested.map((field) => field.label || field.fieldKey || field.fieldId).join(', ')}.`
              }
            ],
            { code: 'TOTEM_SEARCH_FIELD_INVALID' }
          );
        }

        const serializedFields = serializeSearchFields(selected);
        const primaryField = serializedFields[0];
        nextLayout.searchFields = serializedFields;
        nextLayout.searchFieldId = primaryField.fieldId || '';
        nextLayout.searchFieldKey = primaryField.fieldKey || '';
        nextLayout.searchFieldLabel = formatSearchFieldLabels(serializedFields) || primaryField.label || 'Identificacao';
        nextLayout.searchFieldDataType = primaryField.dataType || '';
      }

      payload = {
        ...payload,
        layoutJson: nextLayout
      };
    }

    const requestedFields = Array.isArray(payload?.labelConfigJson?.fields)
      ? payload.labelConfigJson.fields
      : [];
    const availableFormFields = extractEventFormFields(event);
    const identities = new Set();
    const orders = new Set();
    const validatedFields = [];

    if (requestedFields.length > 5) {
      throw new BusinessRuleError(
        'A etiqueta aceita no máximo 5 campos.',
        [],
        { code: 'LABEL_FIELDS_LIMIT_EXCEEDED' }
      );
    }

    requestedFields.forEach((field) => {
      const source = field && typeof field === 'object' ? field : { key: field };
      if (source.source && source.source !== 'form') {
        throw new BusinessRuleError(
          'A etiqueta aceita somente campos publicados no formulário deste evento.',
          [],
          { code: 'LABEL_FIELD_SOURCE_INVALID' }
        );
      }
      const matched = availableFormFields.find((available) => (
        (source.fieldId && available.fieldId === source.fieldId)
        || (source.key && available.key === source.key)
        || (
          source.key
          && available.key
          && String(source.key).toLowerCase() === String(available.key).toLowerCase()
        )
      ));
      if (!matched) {
        throw new BusinessRuleError(
          'Um campo selecionado não existe mais no formulário atual.',
          [],
          { code: 'LABEL_FIELD_NOT_AVAILABLE' }
        );
      }
      const identity = matched.fieldId || matched.key.toLowerCase();
      if (identities.has(identity)) {
        throw new BusinessRuleError(
          'A seleção da etiqueta possui campos duplicados.',
          [],
          { code: 'LABEL_FIELD_DUPLICATED' }
        );
      }
      identities.add(identity);
      const order = Number(source.order);
      if (!Number.isInteger(order) || order < 1 || order > requestedFields.length || orders.has(order)) {
        throw new BusinessRuleError(
          'A ordem dos campos da etiqueta é inválida.',
          [],
          { code: 'LABEL_FIELD_ORDER_INVALID' }
        );
      }
      orders.add(order);
      validatedFields.push({
        ...source,
        fieldId: matched.fieldId || undefined,
        key: matched.key,
        label: matched.label,
        source: 'form',
        order,
        visible: true
      });
    });
    payload = {
      ...payload,
      labelConfigJson: {
        ...payload.labelConfigJson,
        fields: validatedFields.sort((left, right) => left.order - right.order)
      }
    };
    const nextSettings = mergeTotemSettings(
      currentSettings,
      payload,
      event,
      tenant
    );

    assertFreePrintLayoutConfiguration(nextSettings);
    const printerDiagnostics = assertValidPrintConfiguration(nextSettings);

    const publishedSettings = buildPublishedSettingsForEvent(event, tenant, previousSetting);
    const previousPublication = resolveTotemPublication(previousSetting);
    const now = new Date().toISOString();
    const revision = Math.max(
      previousPublication.revision,
      previousPublication.publishedRevision
    ) + 1;
    const draftSnapshot = buildTotemDraftSnapshot(nextSettings);
    const publicationEnvelope = {
      draft: draftSnapshot,
      draftSavedAt: now,
      revision,
      publishedRevision: previousPublication.publishedRevision,
      publishedAt: previousPublication.publishedAt
    };

    const savedSetting = await totemSettingRepository.upsertByEventId({
      eventId: event.id,
      tenantId: tenant.id,
      layoutJson: buildTotemPublicationLayout(
        publishedSettings.layoutJson,
        publicationEnvelope
      ),
      useLabelPrint: Boolean(publishedSettings.useLabelPrint),
      labelConfigJson: publishedSettings.labelConfigJson,
      printerConfigJson: publishedSettings.printerConfigJson,
      actorUserId: actorUser?.id || null
    });

    await auditService.log({
      action: 'TOTEM_DRAFT_SAVED',
      entityName: 'totem_setting',
      entityPublicId: savedSetting.publicId,
      beforeData: previousSetting,
      afterData: {
        publication: buildTotemPublicationDto(savedSetting),
        draft: draftSnapshot
      },
      tenantId: tenant.id,
      userId: actorUser?.id || null,
      sessionId: requestContext?.session?.internalId || null,
      requestContext
    });

    emitDomainEvent('totem.draft_saved', {
      tenant,
      event: toPublicEventDto(event),
      setting: savedSetting,
      requestContext
    });

    return {
      message: 'Rascunho do Totem salvo com sucesso.',
      event: toEventDto(event),
      tenant: buildTenantSummary(tenant),
      publication: buildTotemPublicationDto(savedSetting),
      availableLabelFields: buildAvailableLabelFields({
        event,
        registration: await registrantRepository.findLatestByEventIdAndTenantId(event.id, tenant.id)
      }),
      settings: {
        ...buildAdminSettingsForEvent(event, tenant, savedSetting),
        printerDiagnostics
      }
    };
  }

  async publishAdminConfiguration({
    tenant,
    eventPublicId,
    actorUser,
    requestContext
  }) {
    const eventBase = await eventRepository.findWithConfigByPublicIdAndTenantId(eventPublicId, tenant.id);

    if (!eventBase) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const event = await hydrateTotemEventForms(eventBase, tenant.id);
    const previousSetting = await totemSettingRepository.findByEventIdAndTenantId(event.id, tenant.id);
    const publication = resolveTotemPublication(previousSetting);

    if (!publication.hasDraft) {
      throw new BusinessRuleError(
        'Nao existe rascunho do Totem para publicar.',
        [],
        { code: 'TOTEM_DRAFT_NOT_FOUND' }
      );
    }

    const defaults = createDefaultTotemSettings(event, tenant);
    const draftSettings = mergeTotemSettings(
      defaults,
      publication.draft,
      event,
      tenant
    );

    assertFreePrintLayoutConfiguration(draftSettings);
    const printerDiagnostics = assertValidPrintConfiguration(draftSettings);

    const now = new Date().toISOString();
    const publishedRevision = publication.revision || (publication.publishedRevision + 1);
    const publicationEnvelope = {
      draft: null,
      draftSavedAt: null,
      revision: publishedRevision,
      publishedRevision,
      publishedAt: now
    };

    const savedSetting = await totemSettingRepository.upsertByEventId({
      eventId: event.id,
      tenantId: tenant.id,
      layoutJson: buildTotemPublicationLayout(
        draftSettings.layoutJson,
        publicationEnvelope
      ),
      useLabelPrint: Boolean(draftSettings.useLabelPrint),
      labelConfigJson: draftSettings.labelConfigJson,
      printerConfigJson: draftSettings.printerConfigJson,
      actorUserId: actorUser?.id || null
    });

    await auditService.log({
      action: 'TOTEM_SETTINGS_PUBLISHED',
      entityName: 'totem_setting',
      entityPublicId: savedSetting.publicId,
      beforeData: previousSetting,
      afterData: savedSetting,
      tenantId: tenant.id,
      userId: actorUser?.id || null,
      sessionId: requestContext?.session?.internalId || null,
      requestContext
    });

    emitDomainEvent('totem.config_updated', {
      tenant,
      event: toPublicEventDto(event),
      setting: savedSetting,
      requestContext
    });

    return {
      message: 'Totem publicado com sucesso.',
      event: toEventDto(event),
      tenant: buildTenantSummary(tenant),
      publication: buildTotemPublicationDto(savedSetting),
      availableLabelFields: buildAvailableLabelFields({
        event,
        registration: await registrantRepository.findLatestByEventIdAndTenantId(event.id, tenant.id)
      }),
      settings: {
        ...buildPublishedSettingsForEvent(event, tenant, savedSetting),
        printerDiagnostics
      }
    };
  }

  async getPublicConfiguration({ tenant, eventPublicId }) {
    const eventBase = await eventRepository.findWithConfigByPublicIdAndTenantId(eventPublicId, tenant.id);

    if (!eventBase) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const event = await hydrateTotemEventForms(eventBase, tenant.id);
    const persistedSetting = await totemSettingRepository.findByEventIdAndTenantId(event.id, tenant.id);
    const settings = buildPublishedSettingsForEvent(event, tenant, persistedSetting);

    if (modeAllowsSearch(settings.layoutJson.identificationMode)) {
      const { selected } = resolveSearchFieldsForEvent(settings.layoutJson, event);

      if (selected.length) {
        const serializedFields = serializeSearchFields(selected);
        const primaryField = serializedFields[0];
        settings.layoutJson = {
          ...settings.layoutJson,
          searchFields: serializedFields,
          searchFieldId: primaryField.fieldId || '',
          searchFieldKey: primaryField.fieldKey || '',
          searchFieldLabel: formatSearchFieldLabels(serializedFields) || primaryField.label || 'Identificacao',
          searchFieldDataType: primaryField.dataType || ''
        };
      } else {
        settings.layoutJson = {
          ...settings.layoutJson,
          searchFields: [],
          searchFieldId: '',
          searchFieldKey: '',
          searchFieldLabel: '',
          searchFieldDataType: ''
        };
      }
    }

    const brandingPayload = buildPublicBrandingPayload({ tenant, event, settings });

    return {
      configured: Boolean(
        persistedSetting
        && (
          resolveTotemPublication(persistedSetting).legacyPublished
          || resolveTotemPublication(persistedSetting).publishedRevision > 0
        )
      ),
      tenant: buildTenantSummary(tenant),
      event: toEventDto(event),
      settings: {
        layoutJson: settings.layoutJson,
        useLabelPrint: settings.useLabelPrint,
        labelConfigJson: settings.labelConfigJson,
        printerConfigJson: settings.printerConfigJson,
        printerDiagnostics: resolvePrinterDiagnostics({ settings }),
        updatedAt: settings.updatedAt || null
      },
      totemSettings: {
        layoutJson: settings.layoutJson,
        useLabelPrint: settings.useLabelPrint,
        labelConfigJson: settings.labelConfigJson,
        printerConfigJson: settings.printerConfigJson,
        printerDiagnostics: resolvePrinterDiagnostics({ settings }),
        updatedAt: settings.updatedAt || null
      },
      ...brandingPayload
    };
  }

  async previewLabel({ tenant, eventPublicId, payload, useDraft = false }) {
    const event = await eventRepository.findByPublicIdAndTenantId(eventPublicId, tenant.id);

    if (!event) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const persistedSetting = await totemSettingRepository.findByEventIdAndTenantId(event.id, tenant.id);
    const settings = useDraft
      ? buildAdminSettingsForEvent(event, tenant, persistedSetting)
      : buildPublishedSettingsForEvent(event, tenant, persistedSetting);
    const registrant = payload.participantId
      ? await registrantRepository.findByPublicIdAndTenantId(payload.participantId, tenant.id)
      : {
          dataJson: payload.sampleData || {},
          form: {
            structureJson: {
              items: []
            }
          },
          publicId: null
        };

    if (!registrant) {
      throw new NotFoundError(
        'Participante nao encontrado para gerar a etiqueta.',
        [],
        { code: 'TOTEM_PARTICIPANT_NOT_FOUND' }
      );
    }

    const labelModel = buildLabelModel({
      registrant: buildLabelRegistrant(registrant),
      event,
      totemSettings: withLabelBranding(settings, tenant, event)
    });
    const languageResolution = printerLanguages.resolve(settings.printerConfigJson);
    const rawCommandPreview = languageResolution.provider
      ? languageResolution.provider.buildLabel(labelModel, settings.printerConfigJson)
      : null;
    const commandPreview = Buffer.isBuffer(rawCommandPreview)
      ? rawCommandPreview.toString(languageResolution.language === 'TSPL' ? 'ascii' : 'utf8')
      : rawCommandPreview;

    return {
      tenant: buildTenantSummary(tenant),
      event: toEventDto(event),
      label: labelModel,
      printerLanguage: languageResolution.language,
      commandPreview,
      tsplPreview: languageResolution.language === 'TSPL' ? commandPreview : null
    };
  }

  async listAvailablePrinters() {
    return {
      supported: false,
      strategy: 'local-print-helper',
      printers: [],
      message: 'A listagem de impressoras deve ser executada pelo LMD Totem Helper no computador do evento.'
    };
  }

  async savePrinterConfiguration({
    tenant,
    eventPublicId,
    payload,
    actorUser,
    requestContext
  }) {
    const currentConfig = await this.getAdminConfiguration({
      tenant,
      eventPublicId
    });

    return this.saveAdminConfiguration({
      tenant,
      eventPublicId,
      payload: {
        ...currentConfig.settings,
        printerConfigJson: {
          ...cloneObject(currentConfig.settings.printerConfigJson),
          ...cloneObject(payload.printerConfigJson)
        }
      },
      actorUser,
      requestContext
    });
  }

  async testConnection({
    tenant,
    eventPublicId,
    payload
  }) {
    const event = await eventRepository.findByPublicIdAndTenantId(eventPublicId, tenant.id);

    if (!event) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const persistedSetting = await totemSettingRepository.findByEventIdAndTenantId(event.id, tenant.id);
    const currentSettings = buildAdminSettingsForEvent(event, tenant, persistedSetting);
    const printerConfig = {
      ...cloneObject(currentSettings.printerConfigJson),
      ...normalizePrinterTestConfig(payload)
    };
    const testSetting = await ensurePrinterTestSetting({
      persistedSetting, event, tenant, settings: currentSettings, printerConfig
    });
    const printerDiagnostics = resolvePrinterDiagnostics({
      settings: {
        ...currentSettings,
        useLabelPrint: true,
        printerConfigJson: printerConfig
      },
      printerConfig
    });

    if (printerDiagnostics.connectionType === 'manual-browser') {
      const message = 'O teste direto nao esta disponivel para impressao pelo navegador.';
      const lastTest = { success: false, result: 'browser_not_supported', message, checks: [] };
      await persistLastPrinterTest(testSetting, printerConfig, lastTest);
      return { success: false, message, diagnostics: { ...printerDiagnostics, lastTest: { testedAt: new Date().toISOString(), ...lastTest } } };
    }

    if (['invalid', 'unsupported'].includes(printerDiagnostics.status)) {
      const checks = buildCommunicationChecks(printerDiagnostics, { port: 'error', communication: 'error' });
      const lastTest = { success: false, result: printerDiagnostics.code || 'invalid', message: printerDiagnostics.message, checks };
      await persistLastPrinterTest(testSetting, printerConfig, lastTest);
      return { success: false, message: printerDiagnostics.message, diagnostics: { ...printerDiagnostics, checks, lastTest: { testedAt: new Date().toISOString(), ...lastTest } } };
    }

    return {
      success: true,
      localRequired: true,
      operation: 'test-communication',
      printerConfig: {
        connectionType: printerDiagnostics.connectionType,
        transportMode: printerDiagnostics.transportMode,
        printerLanguage: printerDiagnostics.printerLanguage,
        resolvedPrinterLanguage: printerDiagnostics.resolvedPrinterLanguage,
        printerName: printerDiagnostics.printerName,
        ip: printerDiagnostics.host,
        port: printerDiagnostics.port
      },
      message: 'Configuracao validada. O teste sera executado no computador local.',
      diagnostics: {
        ...printerDiagnostics,
        status: 'local_pending',
        message: 'Aguardando teste pelo servico de impressao local.'
      }
    };
  }

  async printTest({
    tenant,
    eventPublicId,
    payload
  }) {
    const event = await eventRepository.findWithConfigByPublicIdAndTenantId(eventPublicId, tenant.id);

    if (!event) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const persistedSetting = await totemSettingRepository.findByEventIdAndTenantId(event.id, tenant.id);
    const currentSettings = buildAdminSettingsForEvent(event, tenant, persistedSetting);
    const printerConfig = {
      ...cloneObject(currentSettings.printerConfigJson),
      ...normalizePrinterTestConfig(payload)
    };
    const testSetting = await ensurePrinterTestSetting({
      persistedSetting, event, tenant, settings: currentSettings, printerConfig
    });
    const printerDiagnostics = resolvePrinterDiagnostics({
      settings: {
        ...currentSettings,
        useLabelPrint: true,
        printerConfigJson: printerConfig
      },
      printerConfig
    });

    logTotemPrint('teste solicitado', {
      tenantId: tenant.publicId,
      eventId: event.publicId,
      useLabelPrint: Boolean(currentSettings.useLabelPrint),
      connectionType: printerDiagnostics.connectionType || null,
      ip: printerDiagnostics.host || null,
      port: printerDiagnostics.port || null,
      diagnostics: printerDiagnostics
    });

    if (printerDiagnostics.connectionType === 'manual-browser') {
      throw new BusinessRuleError(
        'O teste direto nao esta disponivel para impressao pelo navegador.',
        [],
        { code: 'TOTEM_BROWSER_DIRECT_TEST_UNAVAILABLE' }
      );
    }

    if (['invalid', 'unsupported'].includes(printerDiagnostics.status)) {
      logTotemPrint('teste bloqueado: provider nao suportado', {
        tenantId: tenant.publicId,
        eventId: event.publicId,
        connectionType: printerDiagnostics.connectionType || null,
        diagnostics: printerDiagnostics
      });
      throw buildPrinterRuleError(
        printerDiagnostics,
        'Nao foi possivel validar a impressora com a configuracao atual.'
      );
    }

    try {
      const labelModel = buildTestLabelModel(event, withLabelBranding({
        ...currentSettings,
        printerConfigJson: printerConfig
      }, tenant, event));
      const printJob = buildLocalPrintJob({
        labelModel,
        printerConfig,
        kind: 'test-label'
      });
      return {
        success: true,
        queued: true,
        localRequired: true,
        provider: 'local-helper',
        printJob,
        message: 'Etiqueta de teste gerada para impressao no computador local.',
        diagnostics: {
          ...printerDiagnostics,
          status: 'local_pending',
          resolvedPrinterLanguage: printJob.language,
          message: 'Aguardando o servico de impressao local.'
        }
      };
    } catch (error) {
      const checks = buildCommunicationChecks(printerDiagnostics, { port: 'error', communication: 'error' });
      await persistLastPrinterTest(testSetting, printerConfig, {
        success: false,
        result: error.code || 'print_failed',
        message: error.message,
        checks
      });
      logTotemPrint('teste falha', {
        tenantId: tenant.publicId,
        eventId: event.publicId,
        connectionType: printerDiagnostics.connectionType || null,
        ip: printerDiagnostics.host || null,
        port: printerDiagnostics.port || null,
        error: error.message,
        code: error.code || null
      });
      throw new BusinessRuleError(
        error.message || 'Nao foi possivel enviar a etiqueta de teste para a impressora configurada.',
        [],
        { code: error.code || 'TOTEM_PRINTER_TEST_FAILED' }
      );
    }
  }

  async registerCheckin({
    tenant,
    payload,
    requestContext
  }) {
    const normalizedPayload = normalizePayload(payload);
    let event = null;
    let registrant = null;
    let settings = null;

    if (normalizedPayload.type && normalizedPayload.type !== 'checkin') {
      throw new ValidationError(
        'O QR Code informado nao pertence ao fluxo de check-in.',
        [
          {
            field: 'qrCode',
            message: 'O payload precisa ter o tipo "checkin".'
          }
        ],
        { code: 'TOTEM_INVALID_QR_TYPE' }
      );
    }

    if (normalizedPayload.tenantId && tenant?.publicId && normalizedPayload.tenantId !== tenant.publicId) {
      throw new BusinessRuleError(
        'Este QR Code nao pertence a este tenant.',
        [],
        { code: 'TOTEM_INVALID_QR_TENANT' }
      );
    }

    if (normalizedPayload.eventId && !isUuid(normalizedPayload.eventId)) {
      throw new ValidationError(
        'O QR Code informado esta invalido para este evento.',
        [
          {
            field: 'qrCode',
            message: 'O identificador do evento nao possui um formato valido.'
          }
        ],
        { code: 'TOTEM_INVALID_QR_PAYLOAD' }
      );
    }

    if (normalizedPayload.securityToken && !isUuid(normalizedPayload.securityToken)) {
      throw new NotFoundError(
        'QR Code nao encontrado para este evento.',
        [],
        { code: 'TOTEM_QR_NOT_FOUND' }
      );
    }

    if (normalizedPayload.participantId && !isUuid(normalizedPayload.participantId)) {
      throw new NotFoundError(
        'QR Code nao encontrado para este evento.',
        [],
        { code: 'TOTEM_QR_NOT_FOUND' }
      );
    }

    const requestSource = String(payload?.source || '').trim().toLowerCase();
    const requestDevice = String(payload?.device || '').trim().toLowerCase();
    const scannerLookupRequest = Boolean(
      payload.lookup
      && (requestSource.includes('scanner') || requestDevice.includes('scanner'))
    );
    const manualLookupRequest = Boolean(payload.lookup && !scannerLookupRequest);

    if ((!normalizedPayload.participantId || !normalizedPayload.eventId || !normalizedPayload.securityToken) && payload.lookup) {
      event = manualLookupRequest
        ? await eventRepository.findWithConfigByPublicIdAndTenantId(payload.eventId, tenant.id)
        : await eventRepository.findByPublicIdAndTenantId(payload.eventId, tenant.id);

      if (!event) {
        throw new NotFoundError(
          'Evento nao encontrado para este tenant.',
          [],
          { code: 'EVENT_NOT_FOUND' }
        );
      }

      if (manualLookupRequest) {
        event = await hydrateTotemEventForms(event, tenant.id);
      }

      const persistedSetting = await totemSettingRepository.findByEventIdAndTenantId(event.id, tenant.id);
      settings = buildSettingsForEvent(event, tenant, persistedSetting);
      const identificationMode = normalizeIdentificationMode(settings.layoutJson.identificationMode);

      if (manualLookupRequest && identificationMode === 'SCANNER') {
        throw new BusinessRuleError(
          'Este Totem esta configurado somente para leitura por Scanner.',
          [],
          { code: 'TOTEM_SEARCH_DISABLED' }
        );
      }

      if (scannerLookupRequest && identificationMode === 'SEARCH') {
        throw new BusinessRuleError(
          'Este Totem esta configurado somente para busca numerica.',
          [],
          { code: 'TOTEM_SCANNER_DISABLED' }
        );
      }

      const lookupDigits = normalizeDigits(payload.lookup);
      const scannerLookupValue = String(payload.lookup || '').trim();

      if (manualLookupRequest && !lookupDigits) {
        throw new ValidationError(
          'A busca manual aceita somente numeros.',
          [
            {
              field: 'lookup',
              message: 'Digite apenas numeros usando o teclado do Totem.'
            }
          ],
          { code: 'TOTEM_SEARCH_NUMERIC_ONLY' }
        );
      }

      if (scannerLookupRequest && !scannerLookupValue) {
        throw new NotFoundError(
          'QR Code nao encontrado para este evento.',
          [],
          { code: 'TOTEM_QR_NOT_FOUND' }
        );
      }

      let matches = [];

      if (manualLookupRequest) {
        const { selected } = resolveSearchFieldsForEvent(settings.layoutJson, event);
        const configuredSearchFields = serializeSearchFields(selected);

        if (!configuredSearchFields.length) {
          throw new BusinessRuleError(
            'Os campos de busca ainda nao foram configurados para este Totem.',
            [],
            { code: 'TOTEM_SEARCH_FIELD_NOT_CONFIGURED' }
          );
        }

        matches = await registrantRepository.findMatchesByLookupFields({
          eventId: event.id,
          tenantId: tenant.id,
          lookupValue: lookupDigits,
          fields: configuredSearchFields
        });

        console.log('[TOTEM_NUMERIC_SEARCH]', {
          tenantId: tenant.publicId,
          eventId: event.publicId,
          fields: configuredSearchFields.map((field) => field.fieldKey || field.fieldId).filter(Boolean),
          matches: matches.length
        });
      } else {
        // O QR exibido hoje no credenciamento pode conter CPF/documento ou telefone.
        // Mantemos esse contrato homologado para o Scanner e apenas separamos o canal
        // da busca digitada, que usa o campo configurado no Admin.
        matches = await registrantRepository.findMatchesByLookupValue({
          eventId: event.id,
          tenantId: tenant.id,
          lookupValue: scannerLookupValue
        });
      }

      if (!matches.length) {
        throw new NotFoundError(
          'Nao encontramos seu cadastro. Procure a equipe responsavel pelo evento.',
          [],
          { code: scannerLookupRequest ? 'TOTEM_QR_NOT_FOUND' : 'TOTEM_PARTICIPANT_LOOKUP_NOT_FOUND' }
        );
      }

      if (matches.length > 1 && matches[1].score === matches[0].score) {
        throw new BusinessRuleError(
          'Encontramos mais de um participante com esse dado. Procure a equipe responsavel pelo evento.',
          [],
          { code: 'TOTEM_PARTICIPANT_LOOKUP_AMBIGUOUS' }
        );
      }

      registrant = matches[0].registrant;
      normalizedPayload.participantId = registrant.publicId;
      normalizedPayload.eventId = event.publicId;
      normalizedPayload.securityToken = registrant.checkinToken;
    }

    if (!normalizedPayload.eventId || !normalizedPayload.securityToken) {
      throw new ValidationError(
        'Dados insuficientes para validar o QR Code do participante.',
        [
          {
            field: 'qrCode',
            message: 'O QR Code precisa conter ao menos eventId e token de check-in.'
          }
        ],
        { code: 'TOTEM_INVALID_QR_PAYLOAD' }
      );
    }

    if (!event) {
      event = await eventRepository.findByPublicIdAndTenantId(normalizedPayload.eventId, tenant.id);
    }

    if (!event) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    if (!settings) {
      const persistedSetting = await totemSettingRepository.findByEventIdAndTenantId(event.id, tenant.id);
      settings = buildSettingsForEvent(event, tenant, persistedSetting);
    }

    const identificationMode = normalizeIdentificationMode(settings.layoutJson.identificationMode);
    const qrPayloadRequest = Boolean(payload.qrCode || payload.value);

    if (identificationMode === 'SEARCH' && (qrPayloadRequest || scannerLookupRequest)) {
      throw new BusinessRuleError(
        'Este Totem esta configurado somente para busca numerica.',
        [],
        { code: 'TOTEM_SCANNER_DISABLED' }
      );
    }

    if (identificationMode === 'SCANNER' && manualLookupRequest) {
      throw new BusinessRuleError(
        'Este Totem esta configurado somente para leitura por Scanner.',
        [],
        { code: 'TOTEM_SEARCH_DISABLED' }
      );
    }

    if (event.status === 'cancelled') {
      throw new BusinessRuleError(
        'Este evento foi cancelado e nao aceita novos check-ins.',
        [],
        { code: 'TOTEM_EVENT_CANCELLED' }
      );
    }

    if (!registrant) {
      if (normalizedPayload.participantId) {
        registrant = await registrantRepository.findByCheckinCredentials({
          participantPublicId: normalizedPayload.participantId,
          securityToken: normalizedPayload.securityToken,
          eventId: event.id,
          tenantId: tenant.id
        });
      } else {
        registrant = await registrantRepository.findByCheckinToken({
          securityToken: normalizedPayload.securityToken,
          eventId: event.id,
          tenantId: tenant.id
        });
      }
    }

    if (registrant && normalizedPayload.document) {
      const identity = registrantRepository.extractIdentity(registrant);
      const expectedDocument = normalizeDigits(identity.document);
      const informedDocument = normalizeDigits(normalizedPayload.document);

      if (!expectedDocument || !informedDocument || expectedDocument !== informedDocument) {
        registrant = null;
      }
    }

    if (!registrant) {
      throw new NotFoundError(
        'QR Code nao encontrado para este evento.',
        [],
        { code: 'TOTEM_QR_NOT_FOUND' }
      );
    }

    if (!settings) {
      const persistedSetting = await totemSettingRepository.findByEventIdAndTenantId(event.id, tenant.id);
      settings = buildSettingsForEvent(event, tenant, persistedSetting);
    }
    // 11A: leituras repetidas sao permitidas. Cada leitura valida segue o fluxo normal.
const labelModel = buildLabelModel({
      registrant: buildLabelRegistrant(registrant),
      event,
      totemSettings: withLabelBranding(settings, tenant, event)
    });
    const labelPayload = buildLabelPreview(settings, labelModel, false);
    const printerDiagnostics = resolvePrinterDiagnostics({ settings });
    const manualBrowserPrintResult = settings.useLabelPrint && printerDiagnostics.connectionType === 'manual-browser'
      ? buildManualBrowserPrintResult(
        printerDiagnostics,
        'A etiqueta pode ser impressa manualmente no navegador deste terminal.'
      )
      : null;

    // 11A: nao bloquear participante que ja possui check-in.
    // Toda nova leitura/digitacao valida deve imprimir normalmente e registrar outra entrada.
    let printedLabel = false;
    let printResult = null;

    if (settings.useLabelPrint && payload.triggerPrint !== false) {
      const connectionType = printerDiagnostics.connectionType;

      logTotemPrint('impressao habilitada', {
        tenantId: tenant.publicId,
        eventId: event.publicId,
        registrantId: registrant.publicId,
        connectionType: connectionType || null,
        triggerPrint: payload.triggerPrint !== false,
        diagnostics: printerDiagnostics
      });

      try {
        if (connectionType === 'manual-browser') {
          printResult = buildManualBrowserPrintResult(
            printerDiagnostics,
            'Check-in concluido. A etiqueta esta pronta para impressao manual no navegador.'
          );

          logTotemPrint('impressao manual pronta', {
            tenantId: tenant.publicId,
            eventId: event.publicId,
            registrantId: registrant.publicId,
            provider: printResult.provider
          });
        } else if (['invalid', 'unsupported'].includes(printerDiagnostics.status)) {
          throw buildPrinterRuleError(
            printerDiagnostics,
            'A impressora configurada nao esta pronta para receber etiquetas.'
          );
        } else {
          const printJob = buildLocalPrintJob({
            labelModel,
            printerConfig: settings.printerConfigJson,
            kind: 'checkin-label'
          });
          printResult = {
            success: true,
            queued: true,
            localRequired: true,
            provider: 'local-helper',
            printJob,
            diagnostics: {
              ...printerDiagnostics,
              status: 'local_pending',
              message: 'Etiqueta gerada e encaminhada ao computador do Totem.'
            },
            reprintAvailable: true
          };
          logTotemPrint('trabalho local gerado', {
            tenantId: tenant.publicId,
            eventId: event.publicId,
            registrantId: registrant.publicId,
            jobId: printJob.id,
            language: printJob.language
          });
        }
      } catch (error) {
        printResult = buildPrintFailureResult({
          diagnostics: printerDiagnostics,
          message: error.message,
          code: error.code || 'TOTEM_LABEL_PRINT_FAILED'
        });

        logTotemPrint('falha', {
          tenantId: tenant.publicId,
          eventId: event.publicId,
          registrantId: registrant.publicId,
          connectionType: printerDiagnostics.connectionType || null,
          ip: printerDiagnostics.host || null,
          port: printerDiagnostics.port || null,
          error: error.message,
          code: error.code || null
        });

        await auditService.log({
          action: 'TOTEM_LABEL_PRINT_FAILED',
          entityName: 'registrant',
          entityPublicId: registrant.publicId,
          beforeData: null,
          afterData: {
            eventId: event.publicId,
            printerConfig: settings.printerConfigJson,
            printerDiagnostics,
            errorCode: error.code || null,
            errorMessage: error.message
          },
          tenantId: tenant.id,
          userId: null,
          sessionId: null,
          requestContext
        });
      }
    } else {
      logTotemPrint('impressao ignorada', {
        tenantId: tenant.publicId,
        eventId: event.publicId,
        registrantId: registrant.publicId,
        reason: settings.useLabelPrint ? 'triggerPrint_false' : 'useLabelPrint_false',
        connectionType: settings.printerConfigJson?.connectionType || null
      });
    }

    const createdCheckin = await checkinRepository.create({
      tenantId: tenant.id,
      eventId: event.id,
      registrantId: registrant.id,
      device: payload.device || 'totem',
      source: payload.source || 'totem',
      printedLabel
    });

    await auditService.log({
      action: 'TOTEM_CHECKIN_REGISTERED',
      entityName: 'checkin',
      entityPublicId: createdCheckin.publicId,
      beforeData: null,
      afterData: {
        checkin: createdCheckin,
        registrantId: registrant.publicId,
        eventId: event.publicId,
        printedLabel
      },
      tenantId: tenant.id,
      userId: null,
      sessionId: null,
      requestContext
    });

    emitDomainEvent('totem.checkin_registered', {
      tenant,
      event: toEventDto(event),
      registrantId: registrant.publicId,
      checkinId: createdCheckin.publicId,
      printedLabel,
      requestContext
    });

    return {
      status: 'success',
      message: settings.layoutJson.successMessage || 'Entrada registrada com sucesso.',
      checkedInAt: createdCheckin.checkedInAt,
      participant: buildRegistrantSummary(registrant, labelModel),
      event: {
        id: event.publicId,
        name: event.name
      },
      registrant: buildRegistrantSummary(registrant, labelModel),
      label: buildLabelPreview(settings, labelModel, printedLabel),
      print: printResult,
      printerDiagnostics
    };
  }

  async reprintLabel({
    tenant,
    payload,
    requestContext
  }) {
    const event = await eventRepository.findByPublicIdAndTenantId(payload.eventId, tenant.id);

    if (!event) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const registrant = await registrantRepository.findByPublicIdAndTenantId(payload.participantId, tenant.id);

    if (!registrant || registrant.eventId !== event.id) {
      throw new NotFoundError(
        'Participante nao encontrado para este evento.',
        [],
        { code: 'TOTEM_PARTICIPANT_NOT_FOUND' }
      );
    }

    const persistedSetting = await totemSettingRepository.findByEventIdAndTenantId(event.id, tenant.id);
    const settings = buildSettingsForEvent(event, tenant, persistedSetting);
    const printerDiagnostics = resolvePrinterDiagnostics({ settings });

    if (!settings.useLabelPrint) {
      throw buildPrinterRuleError(
        printerDiagnostics,
        'A impressao automatica de etiqueta esta desativada para este evento.'
      );
    }

    if (printerDiagnostics.connectionType === 'manual-browser') {
      const labelModel = buildLabelModel({
        registrant: buildLabelRegistrant(registrant),
        event,
        totemSettings: withLabelBranding(settings, tenant, event)
      });

      return {
        message: 'A etiqueta esta pronta para impressao manual no navegador.',
        participant: buildRegistrantSummary(registrant, labelModel),
        event: {
          id: event.publicId,
          name: event.name
        },
        label: buildLabelPreview(settings, labelModel, false),
        print: buildManualBrowserPrintResult(
          printerDiagnostics,
          'A etiqueta esta pronta para impressao manual no navegador.'
        ),
        printerDiagnostics
      };
    }

    const localHelperCanPrint = printerDiagnostics.status === 'agent_pending'
      && ['windows', 'windows-share', 'usb'].includes(printerDiagnostics.connectionType);

    if (printerDiagnostics.status !== 'ready' && !localHelperCanPrint) {
      throw buildPrinterRuleError(
        printerDiagnostics,
        'A impressora configurada nao esta pronta para receber etiquetas.'
      );
    }

    const labelModel = buildLabelModel({
      registrant: buildLabelRegistrant(registrant),
      event,
      totemSettings: withLabelBranding(settings, tenant, event)
    });
    const printJob = buildLocalPrintJob({
      labelModel,
      printerConfig: settings.printerConfigJson,
      kind: 'reprint-label'
    });

    await auditService.log({
        action: 'TOTEM_LABEL_REPRINTED',
        entityName: 'registrant',
        entityPublicId: registrant.publicId,
        beforeData: null,
        afterData: {
          eventId: event.publicId,
          printerConfig: settings.printerConfigJson,
          printerDiagnostics
        },
        tenantId: tenant.id,
        userId: null,
        sessionId: null,
        requestContext
    });

    return {
        message: 'Etiqueta gerada para reimpressao no computador local.',
        participant: buildRegistrantSummary(registrant, labelModel),
        event: {
          id: event.publicId,
          name: event.name
        },
        label: buildLabelPreview(settings, labelModel, false),
        print: {
          success: true,
          queued: true,
          localRequired: true,
          provider: 'local-helper',
          printJob,
          diagnostics: {
            ...printerDiagnostics,
            status: 'local_pending',
            message: 'Aguardando o servico de impressao local.'
          }
        },
        printerDiagnostics
    };
  }
}

module.exports = new TotemService();
