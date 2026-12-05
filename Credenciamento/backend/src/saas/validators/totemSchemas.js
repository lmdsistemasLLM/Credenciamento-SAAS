const { z } = require('zod');

const MAX_BASE64_ASSET_LENGTH = 4_200_000;

const emptyStringToNull = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  return value;
};

function isAssetReference(value) {
  if (!value) {
    return true;
  }

  if (typeof value !== 'string') {
    return false;
  }

  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return true;
  }

  if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(trimmedValue)) {
    return true;
  }

  if (/^blob:/i.test(trimmedValue)) {
    return false;
  }

  if (/^(\/|\.\/|\.\.\/)/.test(trimmedValue)) {
    return true;
  }

  try {
    const parsedUrl = new URL(trimmedValue);
    return ['http:', 'https:'].includes(parsedUrl.protocol);
  } catch {
    return false;
  }
}

const nullableTrimmedString = z.preprocess(
  emptyStringToNull,
  z.string().trim().min(1).nullable().optional()
);

const assetReferenceSchema = z.preprocess(
  emptyStringToNull,
  z.string()
    .trim()
    .max(MAX_BASE64_ASSET_LENGTH, 'O arquivo enviado e grande demais para ser salvo.')
    .nullable()
    .optional()
).refine(isAssetReference, {
  message: 'Informe uma URL valida ou uma imagem enviada pelo upload.'
});

const nullablePositiveNumber = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string') return Number(value);
  return value;
}, z.number().positive().nullable().optional());

const nullableUnitInterval = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string') return Number(value);
  return value;
}, z.number().min(0).max(1).nullable().optional());

const nullablePositiveInt = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string') return Number(value);
  return value;
}, z.number().int().positive().nullable().optional());

const nullableHex = z.preprocess(
  emptyStringToNull,
  z.string()
    .trim()
    .regex(/^#?[0-9a-fA-F]{6}$/, 'Informe uma cor hexadecimal valida no formato #RRGGBB.')
    .transform((value) => (value.startsWith('#') ? value.toLowerCase() : `#${value.toLowerCase()}`))
    .nullable()
    .optional()
);

const totemFieldKeySchema = z.string().trim().min(1).max(160);
const totemLabelFieldSchema = z.union([
  totemFieldKeySchema,
  z.object({
    fieldId: totemFieldKeySchema.optional(),
    key: totemFieldKeySchema.optional(),
    source: z.enum(['form', 'registration', 'event', 'system']).optional(),
    dataType: nullableTrimmedString,
    label: nullableTrimmedString,
    role: z.enum(['primary', 'secondary', 'metadata', 'hidden']).optional(),
    order: z.number().int().min(0).max(1000).optional(),
    visible: z.boolean().optional(),
    optional: z.boolean().optional(),
    showLabel: z.boolean().optional(),
    labelPosition: z.enum(['above', 'inline']).optional(),
    column: z.union([z.literal(1), z.literal(2)]).optional()
  }).refine((field) => Boolean(field.fieldId || field.key), {
    message: 'Informe fieldId ou key para o campo da etiqueta.'
  })
]);

const totemEventParamsSchema = z.object({
  id: z.string().uuid()
});

const totemPublicConfigParamsSchema = z.object({
  eventId: z.string().uuid()
});

const totemSearchFieldSchema = z.object({
  fieldId: nullableTrimmedString,
  fieldKey: nullableTrimmedString,
  label: nullableTrimmedString,
  dataType: nullableTrimmedString
}).partial().refine((field) => Boolean(field.fieldId || field.fieldKey), {
  message: 'Informe fieldId ou fieldKey para o campo de busca.'
});

const totemLayoutSchema = z.object({
  logoUrl: assetReferenceSchema,
  faviconUrl: assetReferenceSchema,
  bannerUrl: assetReferenceSchema,
  backgroundImageUrl: assetReferenceSchema,
  primaryColor: nullableHex,
  secondaryColor: nullableHex,
  backgroundColor: nullableHex,
  buttonColor: nullableHex,
  textColor: nullableHex,
  headerColor: nullableHex,
  scannerColor: nullableHex,
  scannerFrameColor: nullableHex,
  onlineStatusColor: nullableHex,
  logoBackgroundColor: nullableHex,
  searchInputBackgroundColor: nullableHex,
  searchInputTextColor: nullableHex,
  keypadKeyColor: nullableHex,
  keypadKeyTextColor: nullableHex,
  keypadActionColor: nullableHex,
  overlayOpacity: nullableUnitInterval,
  headerStyle: z.enum(['minimal', 'logo-highlight']).optional(),
  headerLogoSize: z.enum(['small', 'medium', 'large', 'xlarge']).optional(),
  scannerStyle: z.enum(['outline', 'neon', 'minimal']).optional(),
  identificationMode: z.enum(['SCANNER', 'SEARCH', 'HYBRID']).optional(),
  searchFields: z.array(totemSearchFieldSchema).max(20).optional(),
  searchFieldId: nullableTrimmedString,
  searchFieldKey: nullableTrimmedString,
  searchFieldLabel: nullableTrimmedString,
  searchFieldDataType: nullableTrimmedString,
  companyDisplayName: nullableTrimmedString,
  displayCompanyName: nullableTrimmedString,
  eventDisplayName: nullableTrimmedString,
  displayEventName: nullableTrimmedString,
  welcomeLabel: nullableTrimmedString,
  welcomeTitle: nullableTrimmedString,
  welcomeDescription: nullableTrimmedString,
  scannerEyebrow: nullableTrimmedString,
  actionButtonLabel: nullableTrimmedString,
  manualSearchLabel: nullableTrimmedString,
  manualSearchPlaceholder: nullableTrimmedString,
  searchDescription: nullableTrimmedString,
  searchSectionLabel: nullableTrimmedString,
  searchHint: nullableTrimmedString,
  scannerHeadline: nullableTrimmedString,
  scannerReadyMessage: nullableTrimmedString,
  processingMessage: nullableTrimmedString,
  successMessage: nullableTrimmedString,
  alreadyCheckedInMessage: nullableTrimmedString,
  invalidQrMessage: nullableTrimmedString,
  showFooter: z.boolean().optional(),
  footerText: nullableTrimmedString
}).partial();

const totemLabelEditorElementSchema = z.object({
  id: z.string().trim().min(1).max(180),
  type: z.enum(['logo', 'title', 'field', 'qr']),
  label: nullableTrimmedString,
  fieldKey: nullableTrimmedString,
  x: z.number().min(0).max(500),
  y: z.number().min(0).max(500),
  width: z.number().min(1).max(500),
  height: z.number().min(1).max(500),
  fontSizeMm: z.number().min(0.5).max(20).optional(),
  alignY: z.enum(['start', 'center', 'end']).optional(),
  alignX: z.enum(['start', 'center', 'end']).optional()
});

const totemLabelEditorLayoutSchema = z.object({
  version: z.literal(1).optional(),
  enabled: z.boolean().optional(),
  safeMarginMm: z.number().min(0).max(20).optional(),
  snapMm: z.number().min(0.1).max(20).optional(),
  elements: z.array(totemLabelEditorElementSchema).max(32).optional()
}).partial();

const totemLabelConfigSchema = z.object({
  fields: z.array(totemLabelFieldSchema).max(100).optional(),
  printLayoutMode: z.enum(['LEGACY', 'FREE']).optional(),
  showFieldLabels: z.boolean().optional(),
  editorLayout: totemLabelEditorLayoutSchema.optional(),
  header: z.object({
    showLogo: z.boolean().optional(),
    showEventName: z.boolean().optional(),
    subtitle: nullableTrimmedString,
    complementaryText: nullableTrimmedString
  }).partial().optional(),
  layout: z.object({
    columns: z.union([z.literal('auto'), z.literal(1), z.literal(2)]).optional()
  }).partial().optional(),
  qr: z.object({
    enabled: z.boolean().optional(),
    type: z.literal('whatsapp').optional(),
    phoneFieldId: nullableTrimmedString,
    phoneFieldKey: nullableTrimmedString,
    defaultCountryCode: nullableTrimmedString,
    url: nullableTrimmedString,
    label: nullableTrimmedString
  }).partial().optional(),
  printWhatsAppQrCode: z.boolean().optional(),
  generateWhatsAppQrCode: z.boolean().optional(),
  printQrcode: z.boolean().optional(),
  generateWhatsappQrcode: z.boolean().optional(),
  showQrCode: z.boolean().optional(),
  qrCodeWhatsApp: z.boolean().optional()
}).partial();

const totemPrinterConfigSchema = z.object({
  connectionType: z.enum(['ip', 'network', 'windows', 'windows-share', 'usb', 'manual', 'port', 'local-agent', 'manual-browser']).optional(),
  transportMode: z.enum(['raw', 'windows-driver']).optional(),
  printerLanguage: z.preprocess(
    (value) => typeof value === 'string' ? value.trim().toUpperCase() : value,
    z.enum(['AUTO', 'TSPL', 'ZPL', 'EPL', 'ESC/POS', 'DRIVER']).optional()
  ),
  speed: z.enum(['low', 'normal', 'high']).optional(),
  density: z.number().int().min(1).max(15).optional(),
  offsetHorizontal: z.number().min(-10).max(10).optional(),
  offsetVertical: z.number().min(-10).max(10).optional(),
  marginTop: z.number().min(0).max(50).optional(),
  marginBottom: z.number().min(0).max(50).optional(),
  marginLeft: z.number().min(0).max(50).optional(),
  marginRight: z.number().min(0).max(50).optional(),
  orientation: z.enum(['portrait', 'landscape', '180', '270']).optional(),
  lastTest: z.record(z.string(), z.any()).optional(),
  printerName: nullableTrimmedString,
  ip: nullableTrimmedString,
  port: nullablePositiveInt,
  model: nullableTrimmedString,
  timeoutMs: nullablePositiveInt,
  agentCode: nullableTrimmedString,
  terminalName: nullableTrimmedString,
  labelWidth: nullablePositiveNumber,
  labelHeight: nullablePositiveNumber,
  gapMm: nullablePositiveNumber,
  dpi: nullablePositiveInt,
  copies: nullablePositiveInt
  ,
  destination: z.object({
    type: z.enum(['windows', 'windows-share', 'network']),
    printerName: nullableTrimmedString,
    host: nullableTrimmedString,
    port: nullablePositiveInt
  }).partial().optional(),
  profile: z.object({
    manufacturer: nullableTrimmedString,
    model: nullableTrimmedString,
    language: z.preprocess(
      (value) => typeof value === 'string' ? value.trim().toUpperCase() : value,
      z.enum(['TSPL', 'ZPL', 'EPL', 'ESC/POS', 'DRIVER']).optional()
    ),
    dpi: nullablePositiveInt,
    widthMm: nullablePositiveNumber,
    heightMm: nullablePositiveNumber,
    gapMm: nullablePositiveNumber,
    speed: nullablePositiveNumber,
    density: nullablePositiveNumber,
    copies: nullablePositiveInt
  }).partial().optional()
}).partial();

const defaultLabelConfigurationBodySchema = z.object({
  labelConfigJson: totemLabelConfigSchema
});

const upsertTotemSettingsBodySchema = z.object({
  layoutJson: totemLayoutSchema.optional(),
  useLabelPrint: z.boolean().optional(),
  labelConfigJson: totemLabelConfigSchema.optional(),
  printerConfigJson: totemPrinterConfigSchema.optional()
}).refine((payload) => {
  return payload.layoutJson
    || payload.useLabelPrint !== undefined
    || payload.labelConfigJson
    || payload.printerConfigJson;
}, {
  message: 'Envie ao menos uma configuracao do Totem para salvar.',
  path: ['layoutJson']
});

const labelPreviewBodySchema = z.object({
  participantId: z.string().uuid().optional(),
  sampleData: z.record(z.string(), z.any()).optional()
}).refine((payload) => {
  return Boolean(payload.participantId || payload.sampleData);
}, {
  message: 'Informe um participante ou dados de exemplo para gerar a etiqueta.',
  path: ['participantId']
});

const publicLabelPreviewBodySchema = z.object({
  eventId: z.string().uuid(),
  participantId: z.string().uuid().optional(),
  sampleData: z.record(z.string(), z.any()).optional()
}).refine((payload) => {
  return Boolean(payload.participantId || payload.sampleData);
}, {
  message: 'Informe um participante ou dados de exemplo para gerar a etiqueta.',
  path: ['participantId']
});

const savePrinterConfigurationBodySchema = z.object({
  printerConfigJson: totemPrinterConfigSchema
});

const printerTestConfigSchema = z.object({
  connectionType: z.enum(['ip', 'network', 'windows', 'windows-share', 'usb', 'local-agent', 'manual-browser']),
  transportMode: z.preprocess(
    (value) => typeof value === 'string' ? value.trim().toLowerCase() : value,
    z.enum(['raw', 'windows-driver'])
  ),
  printerLanguage: z.preprocess(
    (value) => typeof value === 'string' ? value.trim().toLowerCase() : value,
    z.enum(['auto', 'tspl', 'zpl', 'epl', 'esc/pos', 'driver'])
  ),
  printerName: z.string().trim().optional().default(''),
  ip: z.string().trim().optional().default(''),
  port: z.coerce.number().int().min(1).max(65535).optional(),
  dpi: z.coerce.number().int().positive().optional(),
  labelWidth: z.coerce.number().positive().optional(),
  labelHeight: z.coerce.number().positive().optional(),
  gapMm: z.coerce.number().min(0).optional(),
  copies: z.coerce.number().int().positive().optional(),
  speed: z.coerce.number().min(1).max(10).optional(),
  density: z.coerce.number().int().min(1).max(15).optional(),
  offsetX: z.coerce.number().min(-10).max(10).optional(),
  offsetY: z.coerce.number().min(-10).max(10).optional(),
  rotation: z.coerce.number().refine((value) => [0, 90, 180, 270].includes(value), 'Use rotacao 0, 90, 180 ou 270.').optional(),
  marginTop: z.coerce.number().min(0).max(50).optional(),
  marginBottom: z.coerce.number().min(0).max(50).optional(),
  marginLeft: z.coerce.number().min(0).max(50).optional(),
  marginRight: z.coerce.number().min(0).max(50).optional()
}).superRefine((config, context) => {
  if (['ip', 'network'].includes(config.connectionType) && config.transportMode === 'raw') {
    if (!config.ip) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['ip'], message: 'Informe o IP da impressora.' });
    }
    if (!config.port) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['port'], message: 'Informe a porta da impressora.' });
    }
    if (!config.printerLanguage) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['printerLanguage'], message: 'Informe a linguagem da impressora.' });
    }
  }

  if (['windows', 'windows-share', 'usb'].includes(config.connectionType) && !config.printerName) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['printerName'], message: 'Informe o nome da impressora.' });
  }
});

const printTestBodySchema = z.object({
  eventId: z.string().uuid().optional(),
  printerConfig: printerTestConfigSchema.optional(),
  printerConfigJson: totemPrinterConfigSchema.optional()
}).optional().default({});

const printTestAliasBodySchema = z.object({
  eventId: z.string().uuid(),
  printerConfig: printerTestConfigSchema.optional(),
  printerConfigJson: totemPrinterConfigSchema.optional()
});

const connectionTestBodySchema = z.object({
  eventId: z.string().uuid().optional(),
  printerConfig: printerTestConfigSchema.optional(),
  printerConfigJson: totemPrinterConfigSchema.optional()
}).optional().default({});

const connectionTestAliasBodySchema = z.object({
  eventId: z.string().uuid(),
  printerConfig: printerTestConfigSchema.optional(),
  printerConfigJson: totemPrinterConfigSchema.optional()
});

const reprintLabelBodySchema = z.object({
  eventId: z.string().uuid(),
  participantId: z.string().uuid(),
  device: nullableTrimmedString,
  source: nullableTrimmedString
});

const totemCheckinBodySchema = z.object({
  qrCode: z.any().optional(),
  value: z.any().optional(),
  lookup: nullableTrimmedString,
  participantId: z.string().uuid().optional(),
  eventId: z.string().uuid().optional(),
  securityToken: z.string().uuid().optional(),
  device: nullableTrimmedString,
  source: nullableTrimmedString,
  triggerPrint: z.boolean().optional()
}).superRefine((payload, context) => {
  const hasDirectCredentials = Boolean(
    payload.participantId && payload.eventId && payload.securityToken
  );
  const hasPayload = Boolean(
    payload.qrCode
      || payload.value
      || payload.lookup
      || hasDirectCredentials
  );

  if (!hasPayload) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Informe o conteudo do QR Code, um codigo manual ou os identificadores do participante.',
      path: ['qrCode']
    });
  }

  if (payload.lookup && !payload.eventId) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Informe o evento para localizar o participante por CPF, telefone ou codigo.',
      path: ['eventId']
    });
  }
});

module.exports = {
  totemEventParamsSchema,
  totemPublicConfigParamsSchema,
  defaultLabelConfigurationBodySchema,
  upsertTotemSettingsBodySchema,
  labelPreviewBodySchema,
  publicLabelPreviewBodySchema,
  savePrinterConfigurationBodySchema,
  connectionTestBodySchema,
  connectionTestAliasBodySchema,
  printTestBodySchema,
  printTestAliasBodySchema,
  reprintLabelBodySchema,
  totemCheckinBodySchema
};
