/**
 * Totem de Autoatendimento - Sicredi Conecta
 * Logica de leitura de QR Code, registro de check-in (tb_ingresso)
 * e impressao automatica de etiqueta para cracha.
 */

const MOBILE_USER_AGENT_RE = /Android|iPhone|iPad|iPod/i;
const ANDROID_USER_AGENT_RE = /Android/i;
const runtimeQuery = new URLSearchParams(window.location.search);
const LOCAL_TOTEM_HOSTS = new Set(['127.0.0.1', 'localhost', 'appassets.androidplatform.net']);
const pendingAndroidPrintJobs = new Map();
const pendingAndroidCameraPermissionRequests = new Map();

const APP_CONTEXT = resolveAppContext();
const API_BASE = APP_CONTEXT.apiBase;
const BACKEND_BASE = APP_CONTEXT.backendBase;
const IS_MOBILE_DEVICE = MOBILE_USER_AGENT_RE.test(window.navigator.userAgent);
const IS_ANDROID_DEVICE = ANDROID_USER_AGENT_RE.test(window.navigator.userAgent);
const IS_NATIVE_TOTEM_APP = Boolean(
  APP_CONTEXT.nativeAppBridge
  || APP_CONTEXT.nativeCameraBridge
  || APP_CONTEXT.nativePrinterBridge
);
const DEBUG_MODE = false;
const SHOULD_AUTO_PRINT = APP_CONTEXT.nativePrinterBridge;
const SCAN_DUPLICATE_WINDOW_MS = 2000;

const totemState = {
  currentScreen: 'scanner',
  scannerRunning: false,
  html5QrCode: null,
  resetTimer: null,
  countdownInterval: null,
  isProcessing: false,
  scannerBuffer: '',
  lastKeyTime: 0,
  scannerStartPromise: null,
  scannerStopPromise: null,
  scanResultPending: false,
  cameraActivationRequested: false,
  currentEtiquetaModel: null,
  currentPrintJob: null,
  lastPrintStatus: null,
  readerMode: 'pending',
  scanCooldownUntil: 0,
  lastProcessedScanValue: '',
  lastProcessedScanAt: 0,
  lastProcessedScanSource: '',
  deviceProfile: {
    mode: 'pending',
    deviceType: 'detectando',
    videoInputCount: null,
    detectionSource: 'inicializando',
    detectedAt: '',
    detectionError: ''
  },
  lastScanContext: null,
  scannerFocusTimer: null,
  cameraDebug: {
    stage: 'inicializando',
    lastResult: 'Aguardando abertura da camera.',
    lastLog: 'Aguardando teste da camera.',
    errorName: '',
    errorMessage: '',
    streamLabel: '',
    streamSettings: ''
  }
};

document.addEventListener('DOMContentLoaded', async () => {
  configureDebugModeUi();
  initNavigationGuards();
  initAndroidCameraBridge();
  initAndroidPrinterBridge();
  logRuntimeContext();
  renderCameraDiagnostics();
  initCameraAction();
  initManualInput();
  initPhotoFallback();
  initTryAgain();
  initPrintAction();
  initHardwareScanner();
  initAppLifecycle();
  await detectReaderEnvironment();
  initScanner();
  checkApiHealth();
});

function configureDebugModeUi() {
  document.body.dataset.debugMode = DEBUG_MODE ? 'true' : 'false';

  if (DEBUG_MODE) {
    ensureCameraDiagnosticsPanel();
    return;
  }

  document.getElementById('camera-diagnostics')?.remove();
  delete window.__TOTEM_DEBUG__;
  delete window.__TOTEM_CAMERA_DEBUG__;
}

function ensureCameraDiagnosticsPanel() {
  if (document.getElementById('camera-diagnostics')) {
    return;
  }

  const scannerStatus = document.getElementById('scanner-status');

  if (!scannerStatus) {
    return;
  }

  scannerStatus.insertAdjacentHTML('afterend', buildCameraDiagnosticsMarkup());
}

function buildCameraDiagnosticsMarkup() {
  return `
    <div class="camera-diagnostics" id="camera-diagnostics" aria-live="polite">
      <div class="camera-diagnostics-title">Diagnostico da camera</div>
      <div class="camera-diagnostics-grid">
        <div class="camera-diagnostics-item">
          <span class="camera-diagnostics-label">Origem</span>
          <code class="camera-diagnostics-value" id="camera-debug-origin">-</code>
        </div>
        <div class="camera-diagnostics-item">
          <span class="camera-diagnostics-label">Contexto seguro</span>
          <code class="camera-diagnostics-value" id="camera-debug-secure">-</code>
        </div>
        <div class="camera-diagnostics-item">
          <span class="camera-diagnostics-label">Permissao Android</span>
          <code class="camera-diagnostics-value" id="camera-debug-android-permission">-</code>
        </div>
        <div class="camera-diagnostics-item">
          <span class="camera-diagnostics-label">getUserMedia</span>
          <code class="camera-diagnostics-value" id="camera-debug-getusermedia">-</code>
        </div>
        <div class="camera-diagnostics-item">
          <span class="camera-diagnostics-label">Etapa atual</span>
          <code class="camera-diagnostics-value" id="camera-debug-stage">-</code>
        </div>
        <div class="camera-diagnostics-item">
          <span class="camera-diagnostics-label">Ultimo resultado</span>
          <code class="camera-diagnostics-value" id="camera-debug-last-result">-</code>
        </div>
      </div>
      <video
        id="camera-preview"
        class="camera-preview hidden"
        autoplay
        playsinline
        muted
      ></video>
      <pre class="camera-diagnostics-log" id="camera-debug-log">Aguardando teste da camera.</pre>
    </div>
  `;
}

function resolveAppContext() {
  const queryApiBase = runtimeQuery.get('apiBase');
  const queryBackendBase = runtimeQuery.get('backendBase') || '';
  const metaApiBase = document.querySelector('meta[name="api-base"]')?.content;
  let storedApiBase = '';
  let rawApiBase = '/api';
  let apiSource = 'same-origin-default';

  try {
    storedApiBase = window.localStorage.getItem('sicredi.apiBase') || '';
  } catch (err) {
    console.warn('Nao foi possivel ler o apiBase salvo:', err);
  }

  if (queryApiBase) {
    rawApiBase = queryApiBase;
    apiSource = 'query-param';
  } else if (metaApiBase) {
    rawApiBase = metaApiBase;
    apiSource = 'meta-tag';
  } else if (!isEmbeddedLocalTotemContext() && storedApiBase) {
    rawApiBase = storedApiBase;
    apiSource = 'local-storage';
  } else if (isEmbeddedLocalTotemContext()) {
    rawApiBase = '/api';
    apiSource = 'embedded-local-proxy';
  }

  if (queryApiBase) {
    try {
      window.localStorage.setItem('sicredi.apiBase', queryApiBase);
    } catch (err) {
      console.warn('Nao foi possivel salvar o apiBase informado:', err);
    }
  } else if (isEmbeddedLocalTotemContext()) {
    try {
      window.localStorage.setItem('sicredi.apiBase', '/api');
    } catch (err) {
      console.warn('Nao foi possivel alinhar o apiBase local do totem:', err);
    }
  }

  return {
    apiBase: normalizeApiBase(rawApiBase),
    apiSource,
    backendBase: queryBackendBase.trim(),
    embeddedLocalTotem: isEmbeddedLocalTotemContext(),
    nativeAppBridge: hasNativeAppBridge(),
    nativeCameraBridge: hasNativeCameraBridge(),
    nativePrinterBridge: hasNativePrinterBridge()
  };
}

function isEmbeddedLocalTotemContext() {
  return LOCAL_TOTEM_HOSTS.has(window.location.hostname);
}

function hasNativeAppBridge() {
  return Boolean(
    window.AndroidTotemApi
    && typeof window.AndroidTotemApi.request === 'function'
  );
}

function hasNativePrinterBridge() {
  return Boolean(
    window.AndroidPrinter
    && typeof window.AndroidPrinter.printLabel === 'function'
  );
}

function hasNativeCameraBridge() {
  return Boolean(
    window.AndroidCamera
    && (
      typeof window.AndroidCamera.requestCameraPermission === 'function'
      || typeof window.AndroidCamera.requestPermission === 'function'
    )
    && typeof window.AndroidCamera.getStatus === 'function'
  );
}

function getReaderEnvironmentSnapshot() {
  return {
    mode: totemState.deviceProfile.mode || totemState.readerMode || 'pending',
    deviceType: totemState.deviceProfile.deviceType || 'detectando',
    videoInputCount: totemState.deviceProfile.videoInputCount,
    detectionSource: totemState.deviceProfile.detectionSource || 'inicializando',
    detectedAt: totemState.deviceProfile.detectedAt || '',
    detectionError: totemState.deviceProfile.detectionError || ''
  };
}

function isReaderDetectionResolved() {
  return totemState.readerMode !== 'pending';
}

function isTotemReaderMode() {
  return totemState.readerMode === 'totem';
}

function hasDetectedCameraInput() {
  return Number(totemState.deviceProfile.videoInputCount || 0) > 0;
}

function canOpenCameraFromCurrentEnvironment() {
  return Boolean(
    isLiveCameraSupported()
    && (hasDetectedCameraInput() || !isReaderDetectionResolved())
  );
}

function classifyDetectedDeviceType(mode) {
  if (IS_NATIVE_TOTEM_APP && mode === 'totem') {
    return 'totem-android-scanner';
  }

  if (IS_NATIVE_TOTEM_APP) {
    return 'totem-android-camera';
  }

  if (IS_ANDROID_DEVICE && mode === 'camera') {
    return 'celular-android-camera';
  }

  if (IS_ANDROID_DEVICE && mode === 'totem') {
    return 'android-scanner-fisico';
  }

  if (IS_MOBILE_DEVICE && mode === 'camera') {
    return 'celular-camera';
  }

  if (IS_MOBILE_DEVICE && mode === 'totem') {
    return 'celular-scanner-fisico';
  }

  return mode === 'camera' ? 'navegador-camera' : 'navegador-scanner';
}

function logScannerTelemetry(eventName, payload = {}) {
  console.log(`[scanner:${eventName}]`, {
    at: new Date().toISOString(),
    ...getReaderEnvironmentSnapshot(),
    ...payload
  });
}

function buildRuntimeDebugContext() {
  return {
    apiBase: API_BASE,
    apiSource: APP_CONTEXT.apiSource,
    backendBase: BACKEND_BASE || '(nao informado)',
    origin: window.location.origin,
    embeddedLocalTotem: APP_CONTEXT.embeddedLocalTotem,
    nativeAppBridge: APP_CONTEXT.nativeAppBridge,
    nativeCameraBridge: APP_CONTEXT.nativeCameraBridge,
    nativePrinterBridge: APP_CONTEXT.nativePrinterBridge,
    readerEnvironment: getReaderEnvironmentSnapshot(),
    ...getCameraRuntimeFlags()
  };
}

function ensureScannerCaptureUi() {
  const scannerTools = document.querySelector('.scanner-tools');
  const scannerFrame = document.querySelector('.scanner-frame');

  if (!scannerTools || !scannerFrame) {
    return;
  }

  let modeBanner = document.getElementById('scanner-mode-banner');

  if (!modeBanner) {
    modeBanner = document.createElement('div');
    modeBanner.id = 'scanner-mode-banner';
    modeBanner.className = 'scanner-mode-banner hidden';
    modeBanner.innerHTML = `
      <div class="scanner-mode-badge" id="scanner-mode-title">Modo Totem detectado</div>
      <p class="scanner-mode-text" id="scanner-mode-text">Leitor pronto. Aproxime o QR Code do scanner.</p>
    `;

    const statusEl = document.getElementById('scanner-status');
    scannerTools.insertBefore(modeBanner, statusEl || scannerTools.firstChild);
  }

  let scannerInput = document.getElementById('scanner-input');

  if (!scannerInput) {
    scannerInput = document.createElement('input');
    scannerInput.id = 'scanner-input';
    scannerInput.type = 'text';
    scannerInput.className = 'scanner-input-capture';
    scannerInput.autocomplete = 'off';
    scannerInput.autocorrect = 'off';
    scannerInput.autocapitalize = 'off';
    scannerInput.spellcheck = false;
    scannerInput.tabIndex = -1;
    scannerInput.setAttribute('inputmode', 'none');
    scannerInput.setAttribute('enterkeyhint', 'done');
    scannerInput.setAttribute('aria-label', 'Entrada do scanner fisico');
    scannerTools.appendChild(scannerInput);
  }

  let scannerPlaceholder = document.getElementById('scanner-placeholder');

  if (!scannerPlaceholder) {
    scannerPlaceholder = document.createElement('div');
    scannerPlaceholder.id = 'scanner-placeholder';
    scannerPlaceholder.className = 'scanner-placeholder hidden';
    scannerPlaceholder.innerHTML = `
      <div class="scanner-placeholder-shell">
        <div class="scanner-placeholder-badge">Modo Totem detectado</div>
        <div class="scanner-placeholder-title">Scanner fisico ativo</div>
        <p class="scanner-placeholder-text">Leitor pronto. Aproxime o QR Code do scanner.</p>
      </div>
    `;
    scannerFrame.appendChild(scannerPlaceholder);
  }
}

function getScannerInputElement() {
  ensureScannerCaptureUi();
  return document.getElementById('scanner-input');
}

function clearHardwareScannerBuffer() {
  totemState.scannerBuffer = '';
  totemState.lastKeyTime = 0;

  const scannerInput = document.getElementById('scanner-input');

  if (scannerInput) {
    scannerInput.value = '';
  }
}

function getScanCooldownRemainingMs() {
  const remainingMs = totemState.scanCooldownUntil - Date.now();
  return remainingMs > 0 ? remainingMs : 0;
}

function rememberRecentScan(scanValue, source) {
  const now = Date.now();

  totemState.lastProcessedScanValue = scanValue;
  totemState.lastProcessedScanAt = now;
  totemState.lastProcessedScanSource = source;
  totemState.scanCooldownUntil = now + SCAN_DUPLICATE_WINDOW_MS;
}

function shouldIgnoreRecentScan(scanValue, source) {
  const now = Date.now();
  const cooldownRemainingMs = getScanCooldownRemainingMs();
  const scanAgeMs = now - totemState.lastProcessedScanAt;
  const isSameRecentValue = Boolean(
    scanValue
    && totemState.lastProcessedScanValue
    && scanValue === totemState.lastProcessedScanValue
    && scanAgeMs < SCAN_DUPLICATE_WINDOW_MS
  );

  if (cooldownRemainingMs > 0 || isSameRecentValue) {
    logScannerTelemetry('scan-ignored', {
      source,
      content: scanValue,
      reason: isSameRecentValue ? 'duplicate-value' : 'cooldown-active',
      cooldownRemainingMs,
      lastProcessedSource: totemState.lastProcessedScanSource || null,
      elapsedSinceLastReadMs: Number.isFinite(scanAgeMs) ? scanAgeMs : null
    });
    return true;
  }

  return false;
}

function focusScannerInput(force = false) {
  if (!isTotemReaderMode() || totemState.currentScreen !== 'scanner') {
    return false;
  }

  const scannerInput = getScannerInputElement();

  if (!scannerInput) {
    return false;
  }

  const manualInput = document.getElementById('manual-cpf');

  if (!force && manualInput && document.activeElement === manualInput) {
    return false;
  }

  if (document.activeElement !== scannerInput) {
    scannerInput.focus({ preventScroll: true });
  }

  return document.activeElement === scannerInput;
}

function scheduleScannerInputFocus(delayMs = 60, force = false) {
  if (totemState.scannerFocusTimer) {
    clearTimeout(totemState.scannerFocusTimer);
  }

  totemState.scannerFocusTimer = setTimeout(() => {
    totemState.scannerFocusTimer = null;
    focusScannerInput(force);
  }, delayMs);
}

function processHardwareScannerValue(scanValue, triggerSource = 'scanner-input') {
  const normalizedValue = String(scanValue || '').trim();

  clearHardwareScannerBuffer();
  scheduleScannerInputFocus(50, true);

  if (!normalizedValue || totemState.isProcessing || totemState.currentScreen !== 'scanner') {
    return;
  }

  logScannerTelemetry('hardware-read', {
    source: 'hardware-scanner',
    triggerSource,
    content: normalizedValue,
    readTime: new Date().toISOString()
  });

  handleScannedValue(normalizedValue, {
    source: 'hardware-scanner',
    triggerSource,
    detectedAt: new Date().toISOString()
  });
}

function applyReaderModeUi() {
  ensureScannerCaptureUi();

  const openCameraButton = document.getElementById('btn-open-camera');
  const photoButton = document.getElementById('btn-photo-scan');
  const photoInput = document.getElementById('photo-qr-input');
  const qrReader = document.getElementById('qr-reader');
  const scannerFrame = document.querySelector('.scanner-frame');
  const scannerOverlay = document.querySelector('.scanner-overlay');
  const scannerHint = document.querySelector('.scanner-hint');
  const modeBanner = document.getElementById('scanner-mode-banner');
  const scannerPlaceholder = document.getElementById('scanner-placeholder');
  const isTotemMode = isTotemReaderMode();

  if (openCameraButton) {
    openCameraButton.classList.toggle('hidden', isTotemMode);
  }

  if (photoButton) {
    photoButton.classList.toggle('hidden', APP_CONTEXT.embeddedLocalTotem || isTotemMode);
  }

  if (photoInput) {
    photoInput.disabled = APP_CONTEXT.embeddedLocalTotem || isTotemMode;
  }

  if (scannerFrame) {
    scannerFrame.classList.toggle('is-totem', isTotemMode);
  }

  if (qrReader) {
    qrReader.classList.toggle('hidden', isTotemMode);
  }

  scannerOverlay?.classList.toggle('hidden', isTotemMode);
  scannerHint?.classList.toggle('hidden', isTotemMode);
  modeBanner?.classList.toggle('hidden', !isTotemMode);
  scannerPlaceholder?.classList.toggle('hidden', !isTotemMode);

  if (isTotemMode) {
    scheduleScannerInputFocus(40, true);
  }
}

async function detectReaderEnvironment() {
  ensureScannerCaptureUi();

  const detectionStartedAt = new Date().toISOString();
  let detectionSource = 'enumerateDevices';
  let detectionError = null;
  let devices = [];

  try {
    if (
      !window.navigator.mediaDevices
      || typeof window.navigator.mediaDevices.enumerateDevices !== 'function'
    ) {
      throw new Error('enumerateDevices indisponivel neste navegador.');
    }

    devices = await window.navigator.mediaDevices.enumerateDevices();
  } catch (error) {
    detectionError = error;
    detectionSource = 'enumerateDevices-error';
  }

  const videoInputs = devices.filter((device) => device.kind === 'videoinput');
  let mode = videoInputs.length > 0 ? 'camera' : 'totem';

  if (
    mode === 'totem'
    && hasLiveCameraApi()
    && IS_MOBILE_DEVICE
    && !IS_NATIVE_TOTEM_APP
  ) {
    mode = 'camera';
    detectionSource = detectionError
      ? 'camera-fallback-mobile'
      : 'camera-fallback-mobile-no-videoinput';
  }

  totemState.readerMode = mode;
  totemState.deviceProfile = {
    mode,
    deviceType: classifyDetectedDeviceType(mode),
    videoInputCount: videoInputs.length,
    detectionSource,
    detectedAt: detectionStartedAt,
    detectionError: detectionError?.message || ''
  };

  applyReaderModeUi();
  renderCameraActionState();

  const cameraSummary = videoInputs.map((device, index) => device.label || `camera-${index + 1}`);

  logScannerTelemetry('environment-detected', {
    userAgent: window.navigator.userAgent,
    devicesEnumerated: devices.length,
    camerasFound: videoInputs.length,
    cameras: cameraSummary,
    detectionError: detectionError?.message || null
  });

  if (mode === 'totem') {
    setCameraDiagnosticState({
      stage: 'modo totem detectado',
      lastResult: 'Modo Totem detectado. Leitor fisico pronto para leitura.',
      lastLog: `Nenhuma camera de video foi encontrada. Captura via scanner fisico habilitada. Fonte=${detectionSource}`,
      errorName: detectionError?.name || '',
      errorMessage: detectionError?.message || ''
    });
    setScannerStatus('Modo Totem detectado. Leitor pronto. Aproxime o QR Code do scanner.', 'success');
    scheduleScannerInputFocus(50, true);
    return totemState.deviceProfile;
  }

  setCameraDiagnosticState({
    stage: 'modo camera detectado',
    lastResult: videoInputs.length > 0
      ? `${videoInputs.length} camera(s) encontrada(s).`
      : 'Camera disponivel por compatibilidade do navegador.',
    lastLog: `Leitura por camera habilitada. videoInputs=${videoInputs.length}. Fonte=${detectionSource}`,
    errorName: detectionError?.name || '',
    errorMessage: detectionError?.message || ''
  });

  return totemState.deviceProfile;
}

function normalizeApiBase(rawApiBase) {
  const baseUrl = new URL(String(rawApiBase || '/api').trim(), window.location.origin);
  return baseUrl.toString().replace(/\/+$/, '');
}

function hasLiveCameraApi() {
  return Boolean(
    window.navigator.mediaDevices
    && typeof window.navigator.mediaDevices.getUserMedia === 'function'
  );
}

function getCameraRuntimeFlags() {
  const androidCameraStatus = getAndroidCameraStatus();

  return {
    secureContext: window.isSecureContext,
    embeddedLocalTotem: APP_CONTEXT.embeddedLocalTotem,
    nativeCameraBridge: APP_CONTEXT.nativeCameraBridge,
    mediaDevicesAvailable: Boolean(window.navigator.mediaDevices),
    getUserMediaAvailable: hasLiveCameraApi(),
    androidCameraPermissionGranted: androidCameraStatus?.status?.cameraPermissionGranted ?? null,
    androidCameraStatus
  };
}

function logRuntimeContext() {
  const debugContext = buildRuntimeDebugContext();

  if (DEBUG_MODE) {
    window.__TOTEM_DEBUG__ = debugContext;
  }

  if (DEBUG_MODE) {
    console.log('URL API:', debugContext.apiBase);
    console.log('Origem da URL API:', debugContext.apiSource);
    console.log('Backend configurado:', debugContext.backendBase);
    console.log('Contexto do app:', debugContext);
    console.log('Camera runtime:', getCameraRuntimeFlags());
  }

  logBrowserCameraPermissionState();
}

async function requestApi(method, path, payload = null) {
  const normalizedMethod = String(method || 'GET').toUpperCase();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  if (hasNativeAppBridge()) {
    const serializedPayload = payload ? JSON.stringify(payload) : '';
    console.log('Bridge nativa ->', {
      method: normalizedMethod,
      path: normalizedPath,
      payload
    });

    const rawBridgeResponse = window.AndroidTotemApi.request(
      normalizedMethod,
      normalizedPath,
      serializedPayload
    );

    let bridgeResponse = {};

    try {
      bridgeResponse = rawBridgeResponse ? JSON.parse(rawBridgeResponse) : {};
    } catch (error) {
      bridgeResponse = {
        ok: false,
        status: 500,
        url: normalizedPath,
        bodyText: '',
        error: `Resposta invalida da bridge nativa: ${error}`
      };
    }

    console.log('Bridge nativa <-', bridgeResponse);

    return {
      ok: Boolean(bridgeResponse.ok),
      status: Number(bridgeResponse.status || 0),
      url: bridgeResponse.url || normalizedPath,
      bodyText: String(bridgeResponse.bodyText || ''),
      error: bridgeResponse.error || '',
      via: 'native-bridge'
    };
  }

  const endpoint = `${API_BASE}${normalizedPath}`;
  const response = await fetch(endpoint, {
    method: normalizedMethod,
    headers: payload ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined
  });
  const bodyText = await response.text();

  return {
    ok: response.ok,
    status: response.status,
    url: response.url || endpoint,
    bodyText,
    error: '',
    via: 'fetch'
  };
}

function initAndroidPrinterBridge() {
  window.addEventListener('android-print-result', (event) => {
    const detail = event?.detail || {};
    const requestId = detail.requestId;

    if (!requestId || !pendingAndroidPrintJobs.has(requestId)) {
      return;
    }

    const pendingJob = pendingAndroidPrintJobs.get(requestId);
    pendingAndroidPrintJobs.delete(requestId);
    clearTimeout(pendingJob.timeoutId);

    if (detail.ok) {
      pendingJob.resolve(detail);
      return;
    }

    pendingJob.reject(new Error(detail.message || 'Erro ao enviar dados para a impressora.'));
  });
}

function initAndroidCameraBridge() {
  window.addEventListener('android-camera-permission-result', (event) => {
    const detail = event?.detail || {};
    const requestId = detail.requestId;

    console.log('Bridge camera <-', detail);

    if (!requestId || !pendingAndroidCameraPermissionRequests.has(requestId)) {
      return;
    }

    const pendingRequest = pendingAndroidCameraPermissionRequests.get(requestId);
    pendingAndroidCameraPermissionRequests.delete(requestId);
    clearTimeout(pendingRequest.timeoutId);

    if (detail.granted) {
      pendingRequest.resolve(detail);
      return;
    }

    pendingRequest.reject(new Error(detail.message || 'Permissao da camera nao concedida.'));
  });
}

function getAndroidCameraStatus() {
  if (!APP_CONTEXT.nativeCameraBridge) {
    return null;
  }

  try {
    const rawBridgeResponse = window.AndroidCamera.getStatus();
    const bridgeResponse = rawBridgeResponse ? JSON.parse(rawBridgeResponse) : {};
    return bridgeResponse;
  } catch (error) {
    console.warn('Nao foi possivel consultar o status da camera no Android:', error);
    return {
      granted: false,
      message: `Falha ao consultar status da camera: ${error.message || error}`
    };
  }
}

function requestAndroidCameraPermission() {
  if (!APP_CONTEXT.nativeCameraBridge) {
    return Promise.reject(new Error('Bridge nativa de camera indisponivel neste dispositivo.'));
  }

  return new Promise((resolve, reject) => {
    let bridgeResponse = {};

    try {
      const rawBridgeResponse =
        typeof window.AndroidCamera.requestCameraPermission === 'function'
          ? window.AndroidCamera.requestCameraPermission()
          : window.AndroidCamera.requestPermission();
      bridgeResponse = rawBridgeResponse ? JSON.parse(rawBridgeResponse) : {};
      console.log('Bridge camera ->', bridgeResponse);
    } catch (error) {
      reject(new Error(`Falha ao solicitar permissao de camera ao Android: ${error.message || error}`));
      return;
    }

    if (bridgeResponse.granted) {
      resolve(bridgeResponse);
      return;
    }

    if (!bridgeResponse.accepted || !bridgeResponse.requestId) {
      reject(new Error(bridgeResponse.message || 'O Android nao aceitou a solicitacao de permissao da camera.'));
      return;
    }

    const timeoutId = setTimeout(() => {
      pendingAndroidCameraPermissionRequests.delete(bridgeResponse.requestId);
      reject(new Error('A permissao da camera nao respondeu dentro do tempo esperado.'));
    }, 12000);

    pendingAndroidCameraPermissionRequests.set(bridgeResponse.requestId, {
      resolve,
      reject,
      timeoutId
    });
  });
}

function requestAndroidPrint(printJob, mode = 'print') {
  if (!hasNativePrinterBridge()) {
    return Promise.reject(new Error('Impressao nativa indisponivel neste dispositivo.'));
  }

  return new Promise((resolve, reject) => {
    let bridgeResponse = {};
    let rawBridgeResponse = '';

    try {
      rawBridgeResponse = mode === 'test'
        ? window.AndroidPrinter.testPrint()
        : window.AndroidPrinter.printLabel(JSON.stringify(printJob));
      bridgeResponse = rawBridgeResponse ? JSON.parse(rawBridgeResponse) : {};
    } catch (error) {
      reject(new Error(`Falha ao acionar a bridge de impressao: ${error.message || error}`));
      return;
    }

    if (!bridgeResponse.accepted || !bridgeResponse.requestId) {
      reject(new Error(bridgeResponse.message || 'A impressora nao aceitou o trabalho de impressao.'));
      return;
    }

    const timeoutId = setTimeout(() => {
      pendingAndroidPrintJobs.delete(bridgeResponse.requestId);
      reject(new Error('A impressora nao respondeu dentro do tempo esperado.'));
    }, 12000);

    pendingAndroidPrintJobs.set(bridgeResponse.requestId, {
      resolve,
      reject,
      timeoutId
    });
  });
}

function initNavigationGuards() {
  window.open = (...args) => {
    console.warn('window.open bloqueado:', args);
    return null;
  };

  document.addEventListener('click', (event) => {
    const clickedElement = event.target instanceof Element ? event.target : null;
    const link = clickedElement?.closest('a[href]');

    if (!link) return;

    const href = link.getAttribute('href') || '';
    const targetUrl = new URL(href, window.location.href);

    if (targetUrl.origin !== window.location.origin) {
      event.preventDefault();
      console.warn('Navegacao externa bloqueada:', targetUrl.toString());
    }
  }, true);

  window.addEventListener('error', (event) => {
    console.error('Erro completo:', {
      message: event.message,
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
      error: event.error
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    console.error('Erro completo:', event.reason);
  });
}

function canBypassSecureContextForEmbeddedTotem() {
  return APP_CONTEXT.embeddedLocalTotem && hasLiveCameraApi();
}

function isLiveCameraSupported() {
  return Boolean(
    hasLiveCameraApi()
    && (window.isSecureContext || canBypassSecureContextForEmbeddedTotem())
  );
}

function getScannerBoxSize() {
  const maxSize = Math.min(window.innerWidth - 120, 280);
  return Math.max(180, maxSize);
}

function getLiveCameraFallbackMessage() {
  if (isTotemReaderMode()) {
    return 'Modo Totem detectado. Leitor pronto. Aproxime o QR Code do scanner.';
  }

  if (APP_CONTEXT.embeddedLocalTotem && !hasLiveCameraApi()) {
    return 'O WebView deste totem nao disponibilizou a API de camera. Verifique a permissao de camera e o Android System WebView.';
  }

  if (APP_CONTEXT.embeddedLocalTotem && !window.isSecureContext) {
    return 'O WebView do totem nao marcou a pagina como segura. Vamos tentar abrir a camera mesmo assim.';
  }

  if (!window.isSecureContext) {
    if (IS_ANDROID_DEVICE) {
      return 'No Android, a camera ao vivo do navegador precisa de HTTPS. Use o botao "Usar camera ou foto do celular" ou abra esta pagina em HTTPS.';
    }

    return 'A camera ao vivo do navegador precisa de HTTPS ou localhost. Use o botao de foto ou digite seu documento.';
  }

  return 'A camera ao vivo nao ficou disponivel neste dispositivo. Use o botao de foto ou digite seu documento.';
}

function setScannerStatus(message, tone = 'info') {
  const statusEl = document.getElementById('scanner-status');

  if (!statusEl) return;

  statusEl.textContent = message || '';
  statusEl.className = 'scanner-status';

  if (tone) {
    statusEl.classList.add(`is-${tone}`);
  }
}

function applyScannerVideoAttributes() {
  const video = document.querySelector('#qr-reader video');

  if (!video) return;

  video.setAttribute('playsinline', 'true');
  video.setAttribute('muted', 'true');
  video.muted = true;
}

function setCameraDiagnosticState(nextState = {}) {
  totemState.cameraDebug = {
    ...totemState.cameraDebug,
    ...nextState
  };

  renderCameraDiagnostics();
}

function formatCameraDiagnosticValue(value, fallback = '-') {
  const normalizedValue = String(value ?? '').trim();
  return normalizedValue || fallback;
}

function renderCameraDiagnostics() {
  if (!DEBUG_MODE) {
    return;
  }

  const originEl = document.getElementById('camera-debug-origin');
  const secureEl = document.getElementById('camera-debug-secure');
  const androidPermissionEl = document.getElementById('camera-debug-android-permission');
  const mediaEl = document.getElementById('camera-debug-getusermedia');
  const stageEl = document.getElementById('camera-debug-stage');
  const lastResultEl = document.getElementById('camera-debug-last-result');
  const logEl = document.getElementById('camera-debug-log');

  if (!originEl || !secureEl || !androidPermissionEl || !mediaEl || !stageEl || !lastResultEl || !logEl) {
    return;
  }

  const androidCameraStatus = getAndroidCameraStatus();
  const androidPermissionGranted = androidCameraStatus?.status?.cameraPermissionGranted;
  const androidPermissionLabel = androidPermissionGranted === true
    ? 'Concedida'
    : (androidPermissionGranted === false ? 'Pendente ou negada' : 'Nao informado');
  const secureContextLabel = window.isSecureContext ? 'Sim' : 'Nao';
  const getUserMediaLabel = hasLiveCameraApi() ? 'Disponivel' : 'Indisponivel';
  const currentUrl = androidCameraStatus?.status?.webViewUrl || window.location.href;
  const readerEnvironment = getReaderEnvironmentSnapshot();
  const localAssetLoaderLabel = androidCameraStatus?.status?.usesLocalAssetLoader === true
    ? `Sim (${androidCameraStatus?.status?.assetDomain || 'appassets'})`
    : 'Nao';
  const logLines = [
    `Modo detectado: ${formatCameraDiagnosticValue(readerEnvironment.mode)}`,
    `Tipo do dispositivo: ${formatCameraDiagnosticValue(readerEnvironment.deviceType)}`,
    `Cameras encontradas: ${formatCameraDiagnosticValue(readerEnvironment.videoInputCount, '0')}`,
    `URL atual: ${currentUrl}`,
    `Origem: ${window.location.origin}`,
    `Secure context: ${secureContextLabel}`,
    `WebViewAssetLoader: ${localAssetLoaderLabel}`,
    `Permissao Android: ${androidPermissionLabel}`,
    `getUserMedia: ${getUserMediaLabel}`,
    `Etapa: ${formatCameraDiagnosticValue(totemState.cameraDebug.stage)}`,
    `Resultado: ${formatCameraDiagnosticValue(totemState.cameraDebug.lastResult)}`,
    `Erro: ${formatCameraDiagnosticValue(totemState.cameraDebug.errorName)} ${formatCameraDiagnosticValue(totemState.cameraDebug.errorMessage, '').trim()}`.trim(),
    `Camera: ${formatCameraDiagnosticValue(totemState.cameraDebug.streamLabel)}`,
    `Detalhes: ${formatCameraDiagnosticValue(totemState.cameraDebug.streamSettings)}`
  ];

  originEl.textContent = window.location.origin;
  secureEl.textContent = secureContextLabel;
  androidPermissionEl.textContent = androidPermissionLabel;
  mediaEl.textContent = getUserMediaLabel;
  stageEl.textContent = formatCameraDiagnosticValue(totemState.cameraDebug.stage);
  lastResultEl.textContent = formatCameraDiagnosticValue(totemState.cameraDebug.lastResult);
  logEl.textContent = logLines.join('\n');

  window.__TOTEM_CAMERA_DEBUG__ = {
    ...getCameraRuntimeFlags(),
    currentUrl,
    readerEnvironment,
    cameraDebug: { ...totemState.cameraDebug }
  };
  window.__TOTEM_DEBUG__ = buildRuntimeDebugContext();
}

async function logBrowserCameraPermissionState() {
  if (!DEBUG_MODE) {
    return;
  }

  if (!window.navigator.permissions || typeof window.navigator.permissions.query !== 'function') {
    console.log('Permissions API indisponivel neste WebView para consultar camera.');
    setCameraDiagnosticState({
      lastLog: 'Permissions API indisponivel neste WebView.'
    });
    return;
  }

  try {
    const permissionState = await window.navigator.permissions.query({ name: 'camera' });
    console.log('Permissions API camera:', permissionState.state);
    setCameraDiagnosticState({
      lastLog: `Permissions API camera: ${permissionState.state}`
    });
  } catch (error) {
    console.warn('Falha ao consultar Permissions API da camera:', error);
    setCameraDiagnosticState({
      lastLog: `Falha ao consultar Permissions API: ${error.message || error}`
    });
  }
}

function getCameraErrorMetadata(error, primaryError) {
  const candidate = error || primaryError || {};
  return {
    name: candidate?.name || '',
    message: candidate?.message || '',
    stack: candidate?.stack || ''
  };
}

function describeAndroidCameraPermissionError(error) {
  const message = String(error?.message || error || '').toLowerCase();

  if (message.includes('segura') || message.includes('secure')) {
    return 'A camera nao pode ser usada em conexao nao segura.';
  }

  return 'Permissao da camera nao concedida. Verifique se o aplicativo possui permissao de camera.';
}

function waitForCameraRelease(delayMs = 180) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, delayMs);
  });
}

function getCameraPreviewElement() {
  return document.getElementById('camera-preview');
}

async function attachStreamToPreview(stream) {
  const previewEl = getCameraPreviewElement();

  if (!previewEl) {
    return;
  }

  previewEl.classList.remove('hidden');
  previewEl.srcObject = stream;

  try {
    await previewEl.play();
  } catch (error) {
    console.warn('Falha ao reproduzir preview direto da camera:', error);
    throw error;
  }
}

function clearCameraPreview() {
  const previewEl = getCameraPreviewElement();

  if (!previewEl) {
    return;
  }

  try {
    previewEl.pause();
  } catch (error) {
    console.warn('Falha ao pausar preview da camera:', error);
  }

  previewEl.srcObject = null;
  previewEl.classList.add('hidden');
}

async function runCameraSmokeTest() {
  if (!hasLiveCameraApi()) {
    throw new Error('getUserMedia indisponivel neste WebView.');
  }

  const constraints = {
    video: true,
    audio: false
  };

  let stream;

  setCameraDiagnosticState({
    stage: 'teste getUserMedia',
    lastResult: 'Executando teste direto da camera...',
    lastLog: 'Chamando navigator.mediaDevices.getUserMedia({ video: true }).',
    errorName: '',
    errorMessage: '',
    streamLabel: '',
    streamSettings: ''
  });

  console.log('Teste bruto getUserMedia ->', {
    constraints,
    runtime: getCameraRuntimeFlags()
  });

  try {
    stream = await window.navigator.mediaDevices.getUserMedia(constraints);
    await attachStreamToPreview(stream);
    const [videoTrack] = stream.getVideoTracks();
    const trackSettings = typeof videoTrack?.getSettings === 'function'
      ? videoTrack.getSettings()
      : {};

    console.log('Camera abriu', {
      stream,
      label: videoTrack?.label || '',
      settings: trackSettings
    });

    setCameraDiagnosticState({
      stage: 'teste getUserMedia ok',
      lastResult: 'Camera abriu no teste bruto do navegador.',
      lastLog: `Camera abriu e renderizou no <video>: ${videoTrack?.label || 'sem identificacao'}`,
      streamLabel: videoTrack?.label || '',
      streamSettings: JSON.stringify(trackSettings),
      errorName: '',
      errorMessage: ''
    });

    await waitForCameraRelease(500);
  } catch (error) {
    console.error('Erro ao abrir camera:', error?.name, error?.message, error);

    setCameraDiagnosticState({
      stage: 'teste getUserMedia com erro',
      lastResult: `Erro bruto: ${error?.name || 'Erro'} - ${error?.message || 'Sem mensagem'}`,
      lastLog: 'O teste direto do navegador falhou antes do leitor de QR iniciar.',
      errorName: error?.name || 'Erro',
      errorMessage: error?.message || 'Sem mensagem'
    });

    throw error;
  } finally {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      await waitForCameraRelease();
    }
    clearCameraPreview();
  }
}

function describeCameraError(error, primaryError) {
  if (!window.isSecureContext && !APP_CONTEXT.embeddedLocalTotem) {
    return getLiveCameraFallbackMessage();
  }

  const metadata = getCameraErrorMetadata(error, primaryError);
  const errorName = String(metadata.name || '').toLowerCase();
  const message = String(metadata.message || '').toLowerCase();

  console.error('getUserMedia retornou erro:', {
    name: metadata.name || '(sem nome)',
    message: metadata.message || '(sem mensagem)',
    stack: metadata.stack || '(sem stack)'
  });

  if (errorName.includes('security')) {
    return 'A camera nao pode ser usada em conexao nao segura.';
  }

  if (errorName.includes('notallowed') || message.includes('permission') || message.includes('notallowed')) {
    return 'Permissao da camera nao concedida. Verifique se o aplicativo possui permissao de camera.';
  }

  if (errorName.includes('notfound') || message.includes('notfound') || message.includes('devicesnotfound')) {
    return 'Nao foi possivel abrir a camera. Nenhuma camera foi encontrada neste dispositivo.';
  }

  if (errorName.includes('notreadable') || message.includes('notreadable')) {
    return 'Nao foi possivel abrir a camera. Feche outros aplicativos que estejam usando a camera.';
  }

  if (errorName.includes('overconstrained') || message.includes('overconstrained')) {
    return 'Nao foi possivel abrir a camera com a configuracao solicitada.';
  }

  return 'Nao foi possivel abrir a camera. Tente digitar o CPF manualmente.';
}

async function checkApiHealth() {
  const statusDot = document.querySelector('.status-dot');
  const statusText = document.querySelector('.navbar-status span:last-child');
  const path = '/health';
  const apiUrl = `${API_BASE}${path}`;

  console.log('URL API:', apiUrl);
  console.log('Metodo HTTP:', 'GET');

  try {
    const res = await requestApi('GET', path);

    if (!res.ok) {
      throw new Error('Health check retornou status invalido');
    }

    console.log('Resposta API:', {
      endpoint: apiUrl,
      status: res.status,
      ok: res.ok,
      via: res.via,
      responseUrl: res.url
    });

    statusDot?.classList.add('online');

    if (statusText) {
      statusText.textContent = 'Online';
    }
  } catch (err) {
    console.error('Erro completo:', {
      endpoint: apiUrl,
      error: err
    });
    console.error('Falha ao consultar health check:', err);
    statusDot?.classList.remove('online');

    if (statusText) {
      statusText.textContent = 'Offline';
    }
  }
}

function showScreen(screenId) {
  clearAutoReset();

  document.querySelectorAll('.totem-screen').forEach((screen) => {
    screen.classList.remove('active');
  });

  const target = document.getElementById(`screen-${screenId}`);

  if (target) {
    target.style.animation = 'none';
    target.offsetHeight;
    target.style.animation = '';
    target.classList.add('active');
  }

  totemState.currentScreen = screenId;

  if (screenId === 'scanner') {
    totemState.scanResultPending = false;
    clearHardwareScannerBuffer();
    applyReaderModeUi();
    renderCameraActionState();

    if (isTotemReaderMode()) {
      scheduleScannerInputFocus(60, true);
      showScannerIdleMessage();
      return;
    }

    if (!totemState.cameraActivationRequested && !totemState.scannerRunning) {
      showScannerIdleMessage();
    }
  } else {
    clearHardwareScannerBuffer();
    stopScanner();
  }
}

function initScanner() {
  if (typeof Html5Qrcode === 'undefined') {
    setCameraDiagnosticState({
      stage: 'falha na biblioteca',
      lastResult: 'Html5Qrcode nao foi carregado.',
      lastLog: 'A biblioteca de QR Code nao ficou disponivel nesta pagina.'
    });
    setScannerStatus('A biblioteca de leitura nao foi carregada. Recarregue a pagina.', 'warning');
    return;
  }

  try {
    totemState.html5QrCode = new Html5Qrcode('qr-reader');
    console.log('Inicializando scanner com capacidades:', getCameraRuntimeFlags());
    setCameraDiagnosticState({
      stage: 'scanner pronto',
      lastResult: 'Leitor de QR inicializado. Aguardando teste da camera.',
      lastLog: 'A biblioteca Html5Qrcode foi carregada com sucesso.'
    });

    if (isTotemReaderMode()) {
      applyReaderModeUi();
      showScannerIdleMessage();
      return;
    }

    if (!isLiveCameraSupported()) {
      renderCameraActionState();
      setCameraDiagnosticState({
        stage: 'camera indisponivel',
        lastResult: getLiveCameraFallbackMessage(),
        lastLog: 'O contexto atual nao permite abrir a camera ao vivo.'
      });
      setScannerStatus(getLiveCameraFallbackMessage(), 'warning');
      return;
    }

    renderCameraActionState();
    showScannerIdleMessage();
  } catch (err) {
    console.error('Erro ao inicializar scanner:', err);
    setCameraDiagnosticState({
      stage: 'erro ao inicializar scanner',
      lastResult: 'Nao foi possivel inicializar o leitor de QR Code.',
      lastLog: `Erro ao criar Html5Qrcode: ${err?.message || err}`,
      errorName: err?.name || 'Erro',
      errorMessage: err?.message || String(err || '')
    });
    renderCameraActionState();
    setScannerStatus('Nao foi possivel inicializar o leitor de QR Code.', 'warning');
  }
}

function initCameraAction() {
  const openCameraButton = document.getElementById('btn-open-camera');

  if (!openCameraButton) return;

  openCameraButton.addEventListener('click', async () => {
    if (totemState.scannerRunning) {
      totemState.cameraActivationRequested = false;
      renderCameraActionState();
      await stopScanner();
      setCameraDiagnosticState({
        stage: 'camera fechada',
        lastResult: 'Camera encerrada pelo usuario.',
        lastLog: 'A visualizacao da camera foi fechada pelo usuario.'
      });
      showScannerIdleMessage('Camera fechada. Toque em "Abrir camera" para ler o QR Code.', 'info');
      return;
    }

    totemState.cameraActivationRequested = true;
    setCameraDiagnosticState({
      stage: 'solicitacao do usuario',
      lastResult: 'Usuario solicitou abertura da camera.',
      lastLog: 'Iniciando diagnostico da camera antes do scanner.'
    });
    renderCameraActionState();

    try {
      await startScanner(true);
    } catch (error) {
      console.error('Falha ao abrir camera via acao do usuario:', error);
    }
  });

  renderCameraActionState();
}

function renderCameraActionState() {
  const openCameraButton = document.getElementById('btn-open-camera');

  if (!openCameraButton) return;

  if (!isReaderDetectionResolved()) {
    openCameraButton.disabled = true;
    openCameraButton.textContent = 'Detectando camera...';
    return;
  }

  if (isTotemReaderMode()) {
    openCameraButton.classList.add('hidden');
    openCameraButton.disabled = true;
    openCameraButton.textContent = 'Modo Totem detectado';
    return;
  }

  openCameraButton.classList.remove('hidden');

  if (!isLiveCameraSupported()) {
    openCameraButton.disabled = true;
    openCameraButton.textContent = 'Camera indisponivel';
    return;
  }

  openCameraButton.disabled = Boolean(totemState.scannerStartPromise || totemState.isProcessing);
  openCameraButton.textContent = totemState.scannerRunning
    ? 'Fechar camera'
    : (totemState.scannerStartPromise ? 'Abrindo camera...' : 'Abrir camera');
}

function showScannerIdleMessage(
  customMessage = 'Toque em "Abrir camera" para iniciar a leitura do QR Code.',
  tone = 'info'
) {
  if (isTotemReaderMode()) {
    const totemMessage = customMessage === 'Toque em "Abrir camera" para iniciar a leitura do QR Code.'
      ? 'Leitor pronto. Aproxime o QR Code do scanner.'
      : customMessage;

    setCameraDiagnosticState({
      stage: 'scanner fisico pronto',
      lastResult: totemMessage,
      lastLog: 'Aguardando leitura no scanner fisico do totem.'
    });
    setScannerStatus(totemMessage, 'success');
    scheduleScannerInputFocus(60, true);
    return;
  }

  if (!isLiveCameraSupported()) {
    setScannerStatus(getLiveCameraFallbackMessage(), 'warning');
    return;
  }

  setCameraDiagnosticState({
    stage: 'aguardando abertura',
    lastResult: customMessage,
    lastLog: 'Aguardando o usuario tocar em "Abrir camera".'
  });
  setScannerStatus(customMessage, tone);
}

async function startScanner(userInitiated = false) {
  if (
    totemState.scannerRunning
    || totemState.scannerStartPromise
    || !totemState.html5QrCode
    || totemState.isProcessing
  ) {
    return totemState.scannerStartPromise;
  }

  if (userInitiated) {
    totemState.cameraActivationRequested = true;
  }

  if (isTotemReaderMode()) {
    totemState.cameraActivationRequested = false;
    applyReaderModeUi();
    showScannerIdleMessage('Leitor pronto. Aproxime o QR Code do scanner.', 'success');
    return null;
  }

  if (!totemState.cameraActivationRequested) {
    renderCameraActionState();
    showScannerIdleMessage();
    return null;
  }

  if (APP_CONTEXT.nativeCameraBridge) {
    const androidCameraStatus = getAndroidCameraStatus();
    console.log('Status Android da camera antes do start:', androidCameraStatus);
    setCameraDiagnosticState({
      stage: 'checando permissao Android',
      lastResult: 'Validando permissao da camera no Android.',
      lastLog: `Bridge AndroidCamera status: ${JSON.stringify(androidCameraStatus?.status || {})}`
    });

    if (!androidCameraStatus?.status?.cameraPermissionGranted) {
      setScannerStatus('Solicitando permissao da camera...', 'info');
      setCameraDiagnosticState({
        stage: 'solicitando permissao Android',
        lastResult: 'Solicitando permissao da camera ao Android.',
        lastLog: 'Aguardando resposta da permissao nativa do Android.'
      });

      try {
        const permissionResult = await requestAndroidCameraPermission();
        console.log('Permissao Android da camera liberada:', permissionResult);
        setCameraDiagnosticState({
          stage: 'permissao Android concedida',
          lastResult: 'Permissao da camera concedida no Android.',
          lastLog: `Resposta AndroidCamera: ${JSON.stringify(permissionResult.status || {})}`
        });
      } catch (error) {
        console.error('Permissao Android da camera falhou:', error);
        totemState.cameraActivationRequested = false;
        renderCameraActionState();
        setCameraDiagnosticState({
          stage: 'permissao Android negada',
          lastResult: describeAndroidCameraPermissionError(error),
          lastLog: `Falha na permissao Android: ${error.message || error}`,
          errorName: error?.name || 'Erro',
          errorMessage: error?.message || String(error || '')
        });
        setScannerStatus(describeAndroidCameraPermissionError(error), 'warning');
        return null;
      }
    }
  }

  if (!canOpenCameraFromCurrentEnvironment()) {
    console.warn('Camera ao vivo indisponivel no contexto atual:', getCameraRuntimeFlags());
    totemState.cameraActivationRequested = false;
    renderCameraActionState();
    setCameraDiagnosticState({
      stage: 'contexto inseguro ou sem camera',
      lastResult: getLiveCameraFallbackMessage(),
      lastLog: `Flags atuais: ${JSON.stringify(getCameraRuntimeFlags())}`
    });
    setScannerStatus(getLiveCameraFallbackMessage(), 'warning');
    return null;
  }

  try {
    await runCameraSmokeTest();
  } catch (error) {
    totemState.cameraActivationRequested = false;
    renderCameraActionState();
    setScannerStatus(describeCameraError(error), 'warning');
    return null;
  }

  if (totemState.scannerStopPromise) {
    await totemState.scannerStopPromise;
  }

  const config = {
    fps: 10,
    disableFlip: false,
    videoConstraints: {}
  };

  const tryStart = async (cameraConfig) => {
    setCameraDiagnosticState({
      stage: 'iniciando Html5Qrcode',
      lastResult: 'Camera validada. Iniciando leitor de QR Code.',
      lastLog: `Html5Qrcode.start com ${JSON.stringify(cameraConfig)}`
    });
    console.log('Tentando iniciar Html5Qrcode.start com cameraConfig:', cameraConfig);
    await totemState.html5QrCode.start(
      cameraConfig,
      config,
      onQrCodeScanned,
      () => {}
    );

    totemState.scannerRunning = true;
    applyScannerVideoAttributes();
    renderCameraActionState();
    setCameraDiagnosticState({
      stage: 'camera ativa',
      lastResult: 'Camera traseira aberta com sucesso no WebView.',
      lastLog: 'Leitor Html5Qrcode ativo e aguardando QR Code.'
    });
    setScannerStatus('Leitor ativo. Aponte o QR Code para a camera.', 'success');
    console.log('Scanner iniciado');
  };

  renderCameraActionState();
  setScannerStatus('Abrindo a camera...', 'info');
  console.log('Tentando abrir camera...', getCameraRuntimeFlags());

  totemState.scannerStartPromise = (async () => {
    try {
      await tryStart('default-camera');
      return;
    } catch (primaryError) {
      console.warn('Falha ao iniciar camera generica do Html5Qrcode:', getCameraErrorMetadata(primaryError));
      setCameraDiagnosticState({
        stage: 'falha no start do scanner',
        lastResult: `Falha no start generico do scanner: ${primaryError?.name || 'Erro'}`,
        lastLog: `Html5Qrcode falhou mesmo com videoConstraints vazias. ${primaryError?.message || primaryError}`,
        errorName: primaryError?.name || 'Erro',
        errorMessage: primaryError?.message || String(primaryError || '')
      });
      console.error('Erro final ao iniciar camera:', {
        primaryError: getCameraErrorMetadata(primaryError),
        scannerLibrary: 'html5-qrcode',
        scannerConfig: config
      });
      totemState.cameraActivationRequested = false;
      renderCameraActionState();
      setCameraDiagnosticState({
        stage: 'erro final da camera',
        lastResult: describeCameraError(primaryError),
        lastLog: `Erro final Html5Qrcode.start: ${primaryError?.name || 'Erro'} - ${primaryError?.message || primaryError}`,
        errorName: primaryError?.name || 'Erro',
        errorMessage: primaryError?.message || 'Sem mensagem'
      });
      setScannerStatus(describeCameraError(primaryError), 'warning');
    }
  })().finally(() => {
    totemState.scannerStartPromise = null;
    renderCameraActionState();
  });

  return totemState.scannerStartPromise;
}

function stopScanner() {
  if (!totemState.html5QrCode) {
    return Promise.resolve();
  }

  if (totemState.scannerStopPromise) {
    return totemState.scannerStopPromise;
  }

  if (!totemState.scannerRunning) {
    return Promise.resolve();
  }

  totemState.scannerStopPromise = totemState.html5QrCode.stop()
    .then(() => {
      totemState.scannerRunning = false;
      renderCameraActionState();
      setCameraDiagnosticState({
        stage: 'camera parada',
        lastResult: 'Fluxo da camera encerrado com sucesso.',
        lastLog: 'Html5Qrcode.stop concluiu sem erros.'
      });
      console.log('Scanner parado');
    })
    .catch((err) => {
      console.warn('Aviso ao parar scanner:', err);
      totemState.scannerRunning = false;
      renderCameraActionState();
      setCameraDiagnosticState({
        stage: 'aviso ao parar camera',
        lastResult: 'A camera foi interrompida com aviso.',
        lastLog: `Html5Qrcode.stop retornou aviso: ${err?.message || err}`,
        errorName: err?.name || 'Aviso',
        errorMessage: err?.message || String(err || '')
      });
    })
    .finally(() => {
      totemState.scannerStopPromise = null;
      renderCameraActionState();
    });

  return totemState.scannerStopPromise;
}

async function onQrCodeScanned(decodedText) {
  if (totemState.isProcessing || totemState.scanResultPending) return;

  totemState.scanResultPending = true;
  totemState.cameraActivationRequested = false;
  setCameraDiagnosticState({
    stage: 'qr lido',
    lastResult: 'QR Code lido com sucesso. Encerrando camera.',
    lastLog: `Conteudo lido: ${String(decodedText || '').slice(0, 120)}`
  });
  renderCameraActionState();
  await stopScanner();
  handleScannedValue(decodedText, {
    source: 'camera',
    detectedAt: new Date().toISOString()
  });
}

// Somente digitos, exceto CNPJ alfanumerico (mantem as letras, em maiusculas).
function cleanDigits(value) {
  const doc = Utils.cleanDoc(value);
  if (/^[0-9A-Z]{12}[0-9]{2}$/.test(doc) && /[A-Z]/.test(doc)) return doc;
  return String(value || '').replace(/\D/g, '');
}

function parseStructuredScanPayload(decodedValue) {
  if (!decodedValue) {
    return null;
  }

  if (typeof decodedValue === 'object' && !Array.isArray(decodedValue)) {
    return decodedValue;
  }

  const rawText = String(decodedValue).trim();

  if (!rawText.startsWith('{') || !rawText.endsWith('}')) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawText);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch (error) {
    console.warn('QR nao veio em JSON valido:', {
      rawText,
      error
    });
    return null;
  }
}

function normalizeScannedPayload(decodedValue) {
  const structuredPayload = parseStructuredScanPayload(decodedValue);

  if (structuredPayload) {
    const preferredEntries = [
      ['documento', structuredPayload.documento],
      ['document', structuredPayload.document],
      ['cpf', structuredPayload.cpf],
      ['cnpj', structuredPayload.cnpj],
      ['value', structuredPayload.value],
      ['text', structuredPayload.text]
    ];
    const preferredEntry = preferredEntries.find(([, value]) => String(value || '').trim());

    if (preferredEntry) {
      const [, rawStructuredValue] = preferredEntry;
      const submittedValue = String(rawStructuredValue || '').trim();
      const cleanedValue = cleanDigits(submittedValue);

      return {
        rawContent: typeof decodedValue === 'string' ? decodedValue.trim() : JSON.stringify(structuredPayload),
        structuredPayload,
        submittedValue: cleanedValue || submittedValue,
        submittedType: 'documento',
        fromStructuredPayload: true
      };
    }
  }

  const rawValue = String(decodedValue || '').trim();
  const cleanedValue = cleanDigits(rawValue);

  return {
    rawContent: rawValue,
    structuredPayload: null,
    submittedValue: cleanedValue || rawValue,
    submittedType: 'documento',
    fromStructuredPayload: false
  };
}

function handleScannedValue(decodedText, scanContext = {}) {
  const normalizedPayload = normalizeScannedPayload(decodedText);
  const rawValue = normalizedPayload?.rawContent || '';
  const normalizedContext = {
    source: scanContext.source || 'camera',
    triggerSource: scanContext.triggerSource || '',
    detectedAt: scanContext.detectedAt || new Date().toISOString()
  };

  if (!rawValue) {
    showNotFound('Nao foi possivel identificar o conteudo do QR Code.');
    return;
  }

  console.log('QR lido:', decodedText);
  console.log('QR Lido:', decodedText);
  console.log('QR normalizado:', normalizedPayload);

  const looksLikeExternalUri = /^(https?:\/\/|content:\/\/|file:\/\/|intent:|android-app:\/\/)/i.test(rawValue);

  if (looksLikeExternalUri) {
    console.warn('QR retornou uma URI/texto externo, mas o processamento sera interno:', rawValue);
  }

  console.log('QR classificado:', {
    submittedValue: normalizedPayload.submittedValue,
    submittedType: normalizedPayload.submittedType,
    fromStructuredPayload: normalizedPayload.fromStructuredPayload
  });

  if (shouldIgnoreRecentScan(normalizedPayload.submittedValue, normalizedContext.source)) {
    clearHardwareScannerBuffer();
    scheduleScannerInputFocus(50, true);
    return;
  }

  rememberRecentScan(normalizedPayload.submittedValue, normalizedContext.source);

  totemState.lastScanContext = {
    ...normalizedContext,
    rawContent: rawValue,
    normalizedPayload
  };

  logScannerTelemetry('scan-received', {
    source: normalizedContext.source,
    triggerSource: normalizedContext.triggerSource || null,
    content: rawValue,
    submittedValue: normalizedPayload.submittedValue,
    submittedType: 'documento',
    readTime: normalizedContext.detectedAt
  });

  processCheckin(
    normalizedPayload.submittedValue,
    normalizedPayload.submittedType,
    totemState.lastScanContext
  );
}

function initHardwareScanner() {
  ensureScannerCaptureUi();

  const scannerInput = getScannerInputElement();
  const manualInput = document.getElementById('manual-cpf');

  scannerInput?.addEventListener('input', (event) => {
    if (!isTotemReaderMode() || totemState.currentScreen !== 'scanner') return;

    totemState.scannerBuffer = event.target.value;
    totemState.lastKeyTime = Date.now();
  });

  scannerInput?.addEventListener('keydown', (event) => {
    if (!isTotemReaderMode() || totemState.isProcessing || totemState.currentScreen !== 'scanner') return;

    event.stopPropagation();

    if (event.key === 'Enter') {
      event.preventDefault();
      processHardwareScannerValue(event.target.value || totemState.scannerBuffer, 'scanner-input');
      return;
    }

    if (event.key.length === 1) {
      totemState.lastKeyTime = Date.now();
    }
  });

  scannerInput?.addEventListener('blur', () => {
    if (isTotemReaderMode()) {
      scheduleScannerInputFocus(80);
    }
  });

  manualInput?.addEventListener('blur', () => {
    if (isTotemReaderMode()) {
      scheduleScannerInputFocus(120);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (!isTotemReaderMode() || totemState.isProcessing || totemState.currentScreen !== 'scanner') return;

    const target = event.target;

    if (target?.id === 'scanner-input' || target?.id === 'manual-cpf') return;
    if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable) return;

    const currentTime = Date.now();

    if (currentTime - totemState.lastKeyTime > 90) {
      totemState.scannerBuffer = '';
    }

    if (event.key === 'Enter') {
      event.preventDefault();

      if (totemState.scannerBuffer.trim().length > 2) {
        processHardwareScannerValue(totemState.scannerBuffer, 'document-keydown');
      } else {
        clearHardwareScannerBuffer();
        scheduleScannerInputFocus(80, true);
      }
    } else if (event.key.length === 1) {
      totemState.scannerBuffer += event.key;
    }

    totemState.lastKeyTime = currentTime;
  });

  document.addEventListener('click', (event) => {
    if (!isTotemReaderMode() || totemState.currentScreen !== 'scanner') return;

    const clickedElement = event.target instanceof Element ? event.target : null;

    if (clickedElement?.closest('#manual-cpf, #btn-manual-checkin')) {
      return;
    }

    scheduleScannerInputFocus(80);
  });
}

function initManualInput() {
  const input = document.getElementById('manual-cpf');
  const button = document.getElementById('btn-manual-checkin');

  if (!input || !button) return;

  input.setAttribute('inputmode', 'numeric');
  input.setAttribute('enterkeyhint', 'go');

  input.addEventListener('input', (event) => {
    event.target.value = Utils.maskDoc(event.target.value);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      doManualCheckin();
    }
  });

  button.addEventListener('click', doManualCheckin);
}

function doManualCheckin() {
  const input = document.getElementById('manual-cpf');
  const doc = Utils.cleanDoc(input.value);

  if (!/^[0-9]{11}$/.test(doc) && !/^[0-9A-Z]{12}[0-9]{2}$/.test(doc)) {
    input.classList.add('error');
    setTimeout(() => input.classList.remove('error'), 2000);
    return;
  }

  input.classList.remove('error');
  console.log('Documento digitado:', doc);
  console.log('Consulta manual iniciada:', {
    documento: doc
  });
  processCheckin(doc, 'documento', {
    source: 'manual',
    detectedAt: new Date().toISOString(),
    rawContent: doc
  });
}

function initPhotoFallback() {
  const button = document.getElementById('btn-photo-scan');
  const input = document.getElementById('photo-qr-input');

  if (!button || !input) return;

  if (APP_CONTEXT.embeddedLocalTotem) {
    button.classList.add('hidden');
    input.disabled = true;
    console.log('Leitura por arquivo/foto desativada no APK do totem para evitar apps externos.');
    return;
  }

  button.addEventListener('click', () => {
    input.click();
  });

  input.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) return;

    await scanQrFromFile(file);
  });
}

async function scanQrFromFile(file) {
  if (!file || !totemState.html5QrCode || totemState.isProcessing) return;

  totemState.isProcessing = true;
  showScreen('processing');

  try {
    await stopScanner();

    const decodedText = await totemState.html5QrCode.scanFile(file, true);

    totemState.isProcessing = false;
    handleScannedValue(decodedText, {
      source: 'photo',
      detectedAt: new Date().toISOString()
    });
  } catch (err) {
    console.error('Erro ao ler QR da imagem:', err);
    totemState.isProcessing = false;
    showNotFound('Nao foi possivel ler o QR Code da imagem. Tente outra foto ou digite seu documento.');
  }
}

async function processCheckin(value, type, scanContext = {}) {
  if (totemState.isProcessing) return;

  totemState.isProcessing = true;
  showScreen('processing');

  const requestStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const requestStartedIso = new Date().toISOString();
  const path = '/checkin';
  const endpoint = `${API_BASE}${path}`;
  const payload = { value, type };
  const source = scanContext.source || 'manual';

  console.log('API URL:', API_BASE);
  console.log('URL API:', API_BASE);
  console.log('Endpoint:', endpoint);
  console.log('Endpoint chamado:', endpoint);
  console.log('Metodo HTTP:', 'POST');
  console.log('Payload:', payload);
  console.log('Payload enviado:', payload);

  logScannerTelemetry('checkin-start', {
    source,
    content: scanContext.rawContent || value,
    submittedValue: value,
    submittedType: type,
    readTime: scanContext.detectedAt || null,
    requestTime: requestStartedIso
  });

  try {
    const response = await requestApi('POST', path, payload);
    const responseText = response.bodyText;
    let result = {};

    try {
      result = responseText ? JSON.parse(responseText) : {};
    } catch (parseError) {
      result = {
        error: responseText || 'Resposta nao veio em JSON.',
        parseError: String(parseError)
      };
    }

    console.log('Resposta:', {
      endpoint,
      status: response.status,
      ok: response.ok,
      responseUrl: response.url,
      via: response.via,
      body: result
    });
    console.log('Resposta API:', {
      endpoint,
      status: response.status,
      ok: response.ok,
      responseUrl: response.url,
      via: response.via,
      body: result
    });

    const durationMs = Math.round(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - requestStartedAt
    );

    logScannerTelemetry('checkin-result', {
      source,
      readTime: scanContext.detectedAt || null,
      requestTime: requestStartedIso,
      durationMs,
      httpStatus: response.status,
      success: Boolean(response.ok && result.success),
      alreadyCheckedIn: Boolean(result.already_checked_in),
      participant: result.nome || null,
      error: result.error || null
    });

    if (response.ok && result.success) {
      if (result.already_checked_in) {
        showAlreadyRegistered(result);
      } else {
        showCheckinSuccess(result);
      }
    } else if (response.status === 404) {
      showNotFound(result.error || 'Credencial nao encontrada.');
    } else {
      showNotFound(result.error || `Erro ao processar check-in. Status ${response.status}.`);
    }
  } catch (err) {
    const durationMs = Math.round(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - requestStartedAt
    );

    console.error('Erro completo:', {
      endpoint,
      payload,
      errorName: err?.name,
      errorMessage: err?.message,
      errorStack: err?.stack,
      error: err
    });
    console.error('Erro no check-in:', err);
    logScannerTelemetry('checkin-error', {
      source,
      readTime: scanContext.detectedAt || null,
      requestTime: requestStartedIso,
      durationMs,
      errorName: err?.name || 'Erro',
      errorMessage: err?.message || String(err || '')
    });
    showNotFound('Erro de conexao com o servidor. Tente novamente.');
  } finally {
    totemState.isProcessing = false;
  }
}

function showCheckinSuccess(data) {
  const nameEl = document.getElementById('success-name');
  const typeEl = document.getElementById('success-type');
  const infoEl = document.getElementById('checkin-info');
  const resetSeconds = SHOULD_AUTO_PRINT ? 5 : 8;

  const nomeFmt = formatName(data.nome);
  nameEl.textContent = `Bem-vindo, ${nomeFmt}!`;
  typeEl.textContent = data.tipo || 'Participante';

  infoEl.innerHTML = `
    <div class="info-row">
      <span class="info-label">Participante</span>
      <span class="info-value">${data.nome || '-'}</span>
    </div>
    <div class="info-row">
      <span class="info-label">Documento</span>
      <span class="info-value">${data.documento ? Utils.maskDoc(data.documento) : '-'}</span>
    </div>
    <div class="info-row">
      <span class="info-label">Perfil</span>
      <span class="info-value">${data.tipo || '-'}</span>
    </div>
    ${data.tipo_ingresso ? `
    <div class="info-row">
      <span class="info-label">Ingresso</span>
      <span class="info-value">${data.tipo_ingresso}</span>
    </div>` : ''}
    ${data.empresa ? `
    <div class="info-row">
      <span class="info-label">Empresa</span>
      <span class="info-value">${data.empresa}</span>
    </div>` : ''}
    ${data.cidade ? `
    <div class="info-row">
      <span class="info-label">Cidade</span>
      <span class="info-value">${data.cidade}</span>
    </div>` : ''}
    <div class="info-row">
      <span class="info-label">Hora do Check-in</span>
      <span class="info-value">${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
    </div>
  `;

  prepareEtiqueta(data);
  showScreen('success');
  renderPrintAction();

  if (SHOULD_AUTO_PRINT) {
    setTimeout(() => {
      printEtiqueta().catch(() => {});
    }, 1500);
  }

  startAutoReset('reset-progress', 'countdown', resetSeconds);
}

function showAlreadyRegistered(data) {
  const nameEl = document.getElementById('already-name');
  const descEl = document.getElementById('already-desc');
  const infoEl = document.getElementById('already-info');

  nameEl.textContent = `${formatName(data.nome)}, sua entrada ja foi registrada!`;
  descEl.textContent = 'Seu ingresso para hoje ja consta no sistema. Aproveite o evento!';

  infoEl.innerHTML = `
    <div class="info-row">
      <span class="info-label">Participante</span>
      <span class="info-value">${data.nome || '-'}</span>
    </div>
    <div class="info-row">
      <span class="info-label">Registrado em</span>
      <span class="info-value">${data.checkin_hora || new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
    </div>
    ${data.empresa ? `
    <div class="info-row">
      <span class="info-label">Empresa</span>
      <span class="info-value">${data.empresa}</span>
    </div>` : ''}
  `;

  showScreen('already');
  startAutoReset('reset-progress-already', 'countdown-already', 5);
}

function showNotFound(message) {
  document.getElementById('error-desc').textContent = message;
  showScreen('error');
  startAutoReset('reset-progress-error', 'countdown-error', 5);
}

function initTryAgain() {
  const tryAgainButton = document.getElementById('btn-try-again');

  tryAgainButton?.addEventListener('click', () => {
    const manualInput = document.getElementById('manual-cpf');

    if (manualInput) {
      manualInput.value = '';
    }

    showScreen('scanner');
  });
}

function initPrintAction() {
  const printButton = document.getElementById('btn-print-etiqueta');

  printButton?.addEventListener('click', () => {
    printEtiqueta().catch(() => {});
  });
}

function renderPrintAction() {
  const printButton = document.getElementById('btn-print-etiqueta');
  const resetHint = document.getElementById('reset-hint');

  if (!printButton || !resetHint) return;

  printButton.classList.toggle('hidden', SHOULD_AUTO_PRINT || !APP_CONTEXT.nativePrinterBridge);
  resetHint.innerHTML = SHOULD_AUTO_PRINT
    ? 'Retornando a tela inicial em <span id="countdown">5</span>s'
    : 'Retornando a tela inicial em <span id="countdown">8</span>s';
}

function resolveEtiquetaTipoClass(normalizedTipo) {
  if (normalizedTipo === 'EXPOSITOR') {
    return 'tipo-expositor';
  }

  if (normalizedTipo === 'ORGANIZACAO' || normalizedTipo === 'ORGANIZADOR') {
    return 'tipo-organizacao';
  }

  if (normalizedTipo === 'PALESTRANTE') {
    return 'tipo-palestrante';
  }

  return 'tipo-visitante';
}

function buildEtiquetaModel(data) {
  const template = getEtiquetaTemplate();
  const tipo = (data.tipo || 'Participante').toUpperCase();
  const normalizedTipo = normalizeLabel(tipo);
  const tipoIngresso = data.tipo_ingresso || '';
  const nome = (data.nome || 'PARTICIPANTE').toUpperCase();
  const empresa = data.empresa ? data.empresa.toUpperCase() : '';
  const cidade = data.cidade ? data.cidade.toUpperCase() : '';
  const dataHora = new Date();
  const dataLabel = `${dataHora.toLocaleDateString('pt-BR')} ${dataHora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

  let phoneDigits = data.telefone ? data.telefone.replace(/\D/g, '') : '';

  if (phoneDigits && !phoneDigits.startsWith('55')) {
    phoneDigits = `55${phoneDigits}`;
  }

  const qrValue = phoneDigits ? `https://wa.me/${phoneDigits}` : '';
  const tipoClass = resolveEtiquetaTipoClass(normalizedTipo);

  return {
    templateId: template.templateId,
    templateVersion: template.templateVersion,
    visualSource: template.visualSource,
    eventName: template.eventName,
    eventYear: template.eventYear,
    tipoLabel: (tipoIngresso || tipo).toUpperCase(),
    tipoClass,
    nome,
    empresa,
    cidadeLabel: cidade,
    dataLabel,
    qrValue
  };
}

function getEtiquetaTemplate() {
  const templateEl = document.getElementById('etiqueta-template');
  const templateRoot = templateEl?.content?.firstElementChild || null;
  const eventName = templateRoot?.querySelector('[data-etiqueta-field="event-name"]')?.textContent?.trim() || 'SICREDI CONECTA';
  const eventYear = templateRoot?.querySelector('[data-etiqueta-field="event-year"]')?.textContent?.trim() || '2026';

  return {
    templateId: templateEl?.dataset.templateId || 'sicredi-conecta-credential',
    templateVersion: templateEl?.dataset.templateVersion || 'legacy-inline-template',
    visualSource: templateEl?.dataset.visualSource || 'frontend-template',
    eventName,
    eventYear
  };
}

function cloneEtiquetaTemplate() {
  const templateEl = document.getElementById('etiqueta-template');
  const templateRoot = templateEl?.content?.firstElementChild;

  if (!templateRoot) {
    throw new Error('Template HTML da credencial nao encontrado no projeto.');
  }

  return templateRoot.cloneNode(true);
}

function populateEtiquetaElement(root, labelModel) {
  if (!root) {
    return null;
  }

  const eventNameEl = root.querySelector('[data-etiqueta-field="event-name"]');
  const eventYearEl = root.querySelector('[data-etiqueta-field="event-year"]');
  const tipoEl = root.querySelector('[data-etiqueta-field="tipo"]');
  const nomeEl = root.querySelector('[data-etiqueta-field="nome"]');
  const empresaEl = root.querySelector('[data-etiqueta-field="empresa"]');
  const cidadeEl = root.querySelector('[data-etiqueta-field="cidade"]');
  const cidadeRowEl = cidadeEl?.closest('.etiqueta-cidade-row') || null;
  const dataEl = root.querySelector('[data-etiqueta-field="data"]');
  const qrEl = root.querySelector('[data-etiqueta-field="qr"]');

  root.dataset.templateId = labelModel.templateId || '';
  root.dataset.templateVersion = labelModel.templateVersion || '';
  root.dataset.visualSource = labelModel.visualSource || '';

  if (eventNameEl) {
    eventNameEl.textContent = labelModel.eventName;
  }

  if (eventYearEl) {
    eventYearEl.textContent = labelModel.eventYear;
  }

  if (tipoEl) {
    tipoEl.textContent = labelModel.tipoLabel;
    tipoEl.className = 'etiqueta-tipo';

    if (labelModel.tipoClass) {
      tipoEl.classList.add(labelModel.tipoClass);
    }
  }

  if (nomeEl) {
    nomeEl.textContent = labelModel.nome;
  }

  if (empresaEl) {
    if (labelModel.empresa) {
      empresaEl.textContent = labelModel.empresa;
      empresaEl.style.display = '';
    } else {
      empresaEl.style.display = 'none';
    }
  }

  if (cidadeEl && cidadeRowEl) {
    if (labelModel.cidadeLabel) {
      cidadeEl.textContent = labelModel.cidadeLabel;
      cidadeRowEl.style.display = '';
    } else {
      cidadeRowEl.style.display = 'none';
    }
  }

  if (dataEl) {
    dataEl.textContent = labelModel.dataLabel;
  }

  if (qrEl) {
    qrEl.innerHTML = '';
    qrEl.dataset.qrValue = labelModel.qrValue || '';
  }

  return root;
}

function buildEtiquetaElement(labelModel) {
  return populateEtiquetaElement(cloneEtiquetaTemplate(), labelModel);
}

function prepareEtiqueta(data) {
  const labelModel = buildEtiquetaModel(data);
  const etiquetaContainer = document.getElementById('etiqueta-print');
  let printEtiquetaElement = null;

  if (etiquetaContainer) {
    etiquetaContainer.innerHTML = '';
    printEtiquetaElement = buildEtiquetaElement(labelModel);
    etiquetaContainer.appendChild(printEtiquetaElement);
    renderEtiquetaQr(
      printEtiquetaElement.querySelector('[data-etiqueta-field="qr"]'),
      labelModel.qrValue,
      88
    );
  }

  totemState.currentEtiquetaModel = labelModel;

  try {
    totemState.currentPrintJob = buildPrintJobFromEtiquetaModel(labelModel);
    totemState.lastPrintStatus = null;
  } catch (error) {
    console.error('Falha ao preparar a etiqueta termica:', error);
    totemState.currentPrintJob = null;
    totemState.lastPrintStatus = error.message || 'Dados insuficientes para gerar a etiqueta.';
  }

  renderEtiquetaPreview(labelModel);

  if (totemState.lastPrintStatus) {
    setPrintStatusMessage(totemState.lastPrintStatus, 'warning');
  }
}

function renderEtiquetaQr(targetRef, qrValue, size) {
  const target = typeof targetRef === 'string'
    ? document.getElementById(targetRef)
    : targetRef;

  if (!target) return;

  target.innerHTML = '';
  target.dataset.qrValue = qrValue || '';

  if (qrValue && typeof QRCode !== 'undefined') {
    new QRCode(target, {
      text: qrValue,
      width: size,
      height: size,
      colorDark: '#000000',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M
    });
  }
}

function renderEtiquetaPreview(labelModel) {
  const existingPreview = document.getElementById('etiqueta-preview-success');

  if (existingPreview) {
    existingPreview.remove();
  }

  const previewContainer = document.createElement('div');
  previewContainer.id = 'etiqueta-preview-success';
  previewContainer.className = 'etiqueta-preview';
  const previewEtiquetaElement = buildEtiquetaElement(labelModel);
  const printMessage = document.createElement('div');

  printMessage.id = 'etiqueta-print-message';
  printMessage.className = 'print-message';
  printMessage.innerHTML = getInitialPrintMessage();

  previewContainer.appendChild(previewEtiquetaElement);
  previewContainer.appendChild(printMessage);

  const infoCard = document.getElementById('checkin-info');
  infoCard.parentNode.insertBefore(previewContainer, infoCard.nextSibling);

  setTimeout(() => {
    renderEtiquetaQr(
      previewEtiquetaElement.querySelector('[data-etiqueta-field="qr"]'),
      labelModel.qrValue,
      92
    );
  }, 100);
}

function getInitialPrintMessage() {
  if (APP_CONTEXT.nativePrinterBridge) {
    return '<span class="print-icon">Impressora</span> Enviando etiqueta para a impressora...';
  }

  return '<span class="print-icon">Etiqueta</span> Pre-visualizacao pronta. A impressao termica fica disponivel no app Android.';
}

function setPrintStatusMessage(message, tone = 'info') {
  const statusEl = document.getElementById('etiqueta-print-message');

  if (!statusEl) return;

  statusEl.className = 'print-message';

  if (tone) {
    statusEl.classList.add(`is-${tone}`);
  }

  statusEl.innerHTML = `<span class="print-icon">Impressora</span> ${message}`;
}

function buildPrintJobFromEtiquetaModel(labelModel) {
  if (!labelModel || !labelModel.eventName || !labelModel.tipoLabel || !labelModel.nome || !labelModel.dataLabel) {
    throw new Error('Dados insuficientes para gerar a etiqueta.');
  }

  const etiquetaContainer = document.getElementById('etiqueta-print');

  if (!etiquetaContainer) {
    throw new Error('Modelo de etiqueta nao encontrado no projeto.');
  }

  return {
    type: 'TSPL',
    jobName: 'sicredi-conecta-checkin',
    templateId: labelModel.templateId || 'sicredi-conecta-credential',
    templateVersion: labelModel.templateVersion || '',
    visualReference: labelModel.visualSource || '',
    labelData: {
      eventName: labelModel.eventName,
      eventYear: labelModel.eventYear,
      tipoLabel: labelModel.tipoLabel,
      nome: labelModel.nome,
      empresa: labelModel.empresa,
      cidadeLabel: labelModel.cidadeLabel,
      dataLabel: labelModel.dataLabel,
      qrValue: labelModel.qrValue,
      templateVersion: labelModel.templateVersion || '',
      visualReference: labelModel.visualSource || ''
    }
  };
}

async function printEtiqueta() {
  console.log('Imprimindo etiqueta...');

  if (!APP_CONTEXT.nativePrinterBridge) {
    const errorMessage = 'Impressao termica disponivel apenas no app Android.';
    setPrintStatusMessage(errorMessage, 'warning');
    throw new Error(errorMessage);
  }

  if (!totemState.currentPrintJob) {
    const errorMessage = totemState.lastPrintStatus || 'Modelo de etiqueta nao encontrado no projeto.';
    setPrintStatusMessage(errorMessage, 'warning');
    throw new Error(errorMessage);
  }

  setPrintStatusMessage('Enviando etiqueta para a impressora...', 'info');

  try {
    await requestAndroidPrint(totemState.currentPrintJob);
    setPrintStatusMessage('Etiqueta impressa com sucesso.', 'success');
  } catch (error) {
    const detail = error?.message || 'Erro ao enviar dados para a impressora.';
    setPrintStatusMessage(`Check-in realizado, mas houve falha na impressao da etiqueta. ${detail}`, 'warning');
    throw error;
  }
}

function startAutoReset(progressId, countdownId, seconds) {
  clearAutoReset();

  const progressBar = document.getElementById(progressId);
  const countdownEl = document.getElementById(countdownId);
  let remaining = seconds;

  if (progressBar) {
    progressBar.style.transition = 'none';
    progressBar.style.transform = 'scaleX(1)';
    progressBar.offsetHeight;
    progressBar.style.transition = `transform ${seconds}s linear`;
    progressBar.style.transform = 'scaleX(0)';
  }

  if (countdownEl) {
    countdownEl.textContent = remaining;
  }

  totemState.countdownInterval = setInterval(() => {
    remaining -= 1;

    if (countdownEl) {
      countdownEl.textContent = remaining;
    }

    if (remaining <= 0) {
      clearAutoReset();
      const manualInput = document.getElementById('manual-cpf');

      if (manualInput) {
        manualInput.value = '';
      }

      showScreen('scanner');
    }
  }, 1000);
}

function clearAutoReset() {
  if (totemState.resetTimer) {
    clearTimeout(totemState.resetTimer);
    totemState.resetTimer = null;
  }

  if (totemState.countdownInterval) {
    clearInterval(totemState.countdownInterval);
    totemState.countdownInterval = null;
  }
}

function initAppLifecycle() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (totemState.scannerRunning) {
        totemState.cameraActivationRequested = true;
      }
      if (isTotemReaderMode()) {
        setCameraDiagnosticState({
          stage: 'app em segundo plano',
          lastResult: 'WebView perdeu o foco. O scanner fisico sera rearmado ao retornar.',
          lastLog: 'O documento ficou oculto durante o modo totem.'
        });
      } else {
        setCameraDiagnosticState({
          stage: 'app em segundo plano',
          lastResult: 'WebView perdeu o foco. Encerrando camera temporariamente.',
          lastLog: 'O documento ficou oculto e a camera foi pausada.'
        });
      }
      stopScanner();
      return;
    }

    checkApiHealth();

    if (totemState.currentScreen === 'scanner' && isTotemReaderMode()) {
      renderCameraActionState();
      showScannerIdleMessage();
      scheduleScannerInputFocus(80, true);
      return;
    }

    if (totemState.currentScreen === 'scanner' && totemState.cameraActivationRequested) {
      setTimeout(() => {
        startScanner();
      }, 250);
    } else if (totemState.currentScreen === 'scanner') {
      renderCameraActionState();
      showScannerIdleMessage();
    }
  });

  window.addEventListener('focus', () => {
    if (totemState.currentScreen === 'scanner' && isTotemReaderMode()) {
      renderCameraActionState();
      showScannerIdleMessage();
      scheduleScannerInputFocus(80, true);
      return;
    }

    if (totemState.currentScreen === 'scanner' && totemState.cameraActivationRequested) {
      setCameraDiagnosticState({
        stage: 'app retomado',
        lastResult: 'Tentando retomar a camera apos recuperar o foco.',
        lastLog: 'A pagina voltou ao foco e a camera sera reaberta.'
      });
      setTimeout(() => {
        startScanner();
      }, 250);
    } else if (totemState.currentScreen === 'scanner') {
      renderCameraActionState();
    }
  });
}

function formatName(name) {
  if (!name) return 'Participante';

  return name.toLowerCase().replace(/(?:^|\s)\S/g, (letter) => letter.toUpperCase());
}

function normalizeLabel(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}
