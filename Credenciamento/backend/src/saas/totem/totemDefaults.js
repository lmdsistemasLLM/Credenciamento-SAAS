const DEFAULT_PRIMARY_COLOR = '#1e6fff';
const DEFAULT_SECONDARY_COLOR = '#0f172a';
const DEFAULT_BACKGROUND_COLOR = '#081120';
const DEFAULT_TEXT_COLOR = '#f8fafc';
const DEFAULT_SCANNER_COLOR = '#93c5fd';
const DEFAULT_ONLINE_STATUS_COLOR = '#22c55e';
const DEFAULT_LOGO_BACKGROUND_COLOR = '#ffffff';
const DEFAULT_SEARCH_INPUT_BACKGROUND_COLOR = '#f8fafc';
const DEFAULT_SEARCH_INPUT_TEXT_COLOR = '#0f172a';
const DEFAULT_KEYPAD_KEY_COLOR = '#f8fafc';
const DEFAULT_KEYPAD_KEY_TEXT_COLOR = '#0f172a';
const DEFAULT_KEYPAD_ACTION_COLOR = '#2563eb';
const DEFAULT_OVERLAY_OPACITY = 0.82;

function resolveTenantDisplayName(tenant = {}) {
  return tenant?.settings?.brandingSettings?.companyName || tenant?.name || 'Empresa Teste';
}

function createDefaultTotemLayout(event = {}, tenant = {}) {
  const companyDisplayName = resolveTenantDisplayName(tenant);

  return {
    logoUrl: '',
    faviconUrl: tenant?.settings?.faviconUrl || '',
    bannerUrl: '',
    backgroundImageUrl: '',
    primaryColor: DEFAULT_PRIMARY_COLOR,
    secondaryColor: DEFAULT_SECONDARY_COLOR,
    backgroundColor: DEFAULT_BACKGROUND_COLOR,
    buttonColor: DEFAULT_PRIMARY_COLOR,
    textColor: DEFAULT_TEXT_COLOR,
    headerColor: DEFAULT_SECONDARY_COLOR,
    scannerColor: DEFAULT_SCANNER_COLOR,
    scannerFrameColor: DEFAULT_SCANNER_COLOR,
    onlineStatusColor: DEFAULT_ONLINE_STATUS_COLOR,
    logoBackgroundColor: DEFAULT_LOGO_BACKGROUND_COLOR,
    headerStyle: 'minimal',
    headerLogoSize: 'medium',
    searchInputBackgroundColor: DEFAULT_SEARCH_INPUT_BACKGROUND_COLOR,
    searchInputTextColor: DEFAULT_SEARCH_INPUT_TEXT_COLOR,
    keypadKeyColor: DEFAULT_KEYPAD_KEY_COLOR,
    keypadKeyTextColor: DEFAULT_KEYPAD_KEY_TEXT_COLOR,
    keypadActionColor: DEFAULT_KEYPAD_ACTION_COLOR,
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
    eventDisplayName: event.name || '',
    displayEventName: event.name || '',
    welcomeLabel: 'Autoatendimento',
    welcomeTitle: 'Escaneie seu QR Code',
    welcomeDescription: 'Aponte o QR Code gerado no credenciamento para registrar sua entrada.',
    scannerEyebrow: 'Scanner USB',
    actionButtonLabel: 'Buscar',
    manualSearchLabel: 'Ou use a busca manual',
    manualSearchPlaceholder: 'Digite CPF, CNPJ, telefone ou codigo',
    searchDescription: 'Use o teclado numérico abaixo. A busca será feita por {campos}.',
    searchSectionLabel: 'Busca por {campos}',
    searchHint: 'Busca exata no banco por {campos}. Somente números.',
    scannerHeadline: 'Scanner fisico ativo',
    scannerReadyMessage: 'Aproxime o QR Code do leitor.',
    processingMessage: 'Processando leitura...',
    successMessage: 'Entrada registrada com sucesso.',
    alreadyCheckedInMessage: 'Participante ja realizou entrada.',
    invalidQrMessage: 'QR Code nao encontrado.',
    showFooter: false,
    footerText: ''
  };
}

function createDefaultLabelConfig() {
  return {
    fields: [],
    printWhatsAppQrCode: false,
    qr: {
      enabled: false,
      type: 'whatsapp',
      phoneFieldId: '',
      phoneFieldKey: '',
      defaultCountryCode: '55'
    }
  };
}

function createDefaultPrinterConfig() {
  return {
    connectionType: 'windows',
    transportMode: 'raw',
    printerLanguage: 'TSPL',
    speed: 'normal',
    density: 8,
    offsetHorizontal: 0,
    offsetVertical: 0,
    marginTop: 2,
    marginBottom: 2,
    marginLeft: 2,
    marginRight: 2,
    orientation: 'landscape',
    printerName: '',
    ip: '',
    port: 9100,
    model: 'TSPL',
    timeoutMs: 5000,
    agentCode: '',
    terminalName: '',
    labelWidth: 100,
    labelHeight: 40,
    gapMm: 3,
    dpi: 203,
    copies: 1
    ,
    destination: {
      type: 'windows',
      printerName: null,
      host: null,
      port: 9100
    },
    profile: {
      manufacturer: '',
      model: '',
      language: 'TSPL',
      dpi: 203,
      widthMm: 100,
      heightMm: 40,
      gapMm: 3,
      speed: 4,
      density: 8
    }
  };
}

function createDefaultTotemSettings(event = {}, tenant = {}) {
  return {
    layoutJson: createDefaultTotemLayout(event, tenant),
    useLabelPrint: false,
    labelConfigJson: createDefaultLabelConfig(),
    printerConfigJson: createDefaultPrinterConfig()
  };
}

module.exports = {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  DEFAULT_BACKGROUND_COLOR,
  DEFAULT_TEXT_COLOR,
  DEFAULT_SCANNER_COLOR,
  DEFAULT_ONLINE_STATUS_COLOR,
  DEFAULT_LOGO_BACKGROUND_COLOR,
  DEFAULT_SEARCH_INPUT_BACKGROUND_COLOR,
  DEFAULT_SEARCH_INPUT_TEXT_COLOR,
  DEFAULT_KEYPAD_KEY_COLOR,
  DEFAULT_KEYPAD_KEY_TEXT_COLOR,
  DEFAULT_KEYPAD_ACTION_COLOR,
  DEFAULT_OVERLAY_OPACITY,
  resolveTenantDisplayName,
  createDefaultTotemLayout,
  createDefaultLabelConfig,
  createDefaultPrinterConfig,
  createDefaultTotemSettings
};
