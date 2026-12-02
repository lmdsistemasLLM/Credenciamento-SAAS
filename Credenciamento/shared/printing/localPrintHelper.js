const DEFAULT_HELPER_URL = 'http://127.0.0.1:3210'
let activePrintRequests = 0
let localNetworkAccessActivated = false

const LOCAL_NETWORK_PERMISSION_NAMES = [
  'local-network-access',
  'local-network',
  'loopback-network'
]

function getHelperBaseUrl() {
  return String(import.meta.env.VITE_PRINT_HELPER_URL || DEFAULT_HELPER_URL).trim().replace(/\/+$/, '')
}

function isLocalPage() {
  return ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
}

function createHelperError(code, message, details = {}) {
  const error = new Error(message)
  error.code = code
  error.details = details
  return error
}

async function queryLocalNetworkPermission() {
  if (!navigator.permissions?.query) {
    return { state: 'unknown', name: null }
  }

  for (const permissionName of LOCAL_NETWORK_PERMISSION_NAMES) {
    try {
      const permission = await navigator.permissions.query({ name: permissionName })
      return { state: permission.state, name: permissionName }
    } catch {
      // Os nomes ainda variam entre versoes do Chromium.
    }
  }

  return { state: 'unknown', name: null }
}

async function assertLocalNetworkAccessActivated({ userInitiated = false } = {}) {
  if (userInitiated) {
    return
  }

  if (localNetworkAccessActivated) {
    return
  }

  throw createHelperError(
    'LOCAL_NETWORK_ACCESS_REQUIRED',
    'Acesso ao Helper ainda não autorizado. Clique em "Liberar acesso ao Helper".'
  )
}

function assertLocalNetworkPermissionCanBeRequested() {
  if (!window.isSecureContext && !isLocalPage()) {
    throw createHelperError(
      'LOCAL_NETWORK_HTTPS_REQUIRED',
      'O painel precisa ser aberto por HTTPS para acessar o servico de impressao local. Abra a URL segura e tente novamente.',
      { pageUrl: window.location.href }
    )
  }
}

function buildFetchOptions(options, controller, { includeTargetAddressSpace = true } = {}) {
  const fetchOptions = {
    ...options.fetchOptions,
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: controller.signal,
    mode: 'cors',
    cache: 'no-store'
  }

  if (includeTargetAddressSpace) {
    fetchOptions.targetAddressSpace = 'loopback'
  }

  return fetchOptions
}

function canFallbackWithoutTargetAddressSpace(path, options) {
  const method = String(options.method || 'GET').toUpperCase()
  return method === 'GET' && ['/health', '/printers'].includes(path)
}

function isUnsupportedLoopbackAddressSpaceError(error) {
  if (!(error instanceof TypeError)) {
    return false
  }

  const message = String(error?.cause?.message || error?.message || '')
  return /targetAddressSpace|loopback|not (?:a )?valid|unsupported|not supported|enum/i.test(message)
}

export async function fetchLocalHelper(path, options = {}) {
  assertLocalNetworkPermissionCanBeRequested()
  await assertLocalNetworkAccessActivated(options)
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), options.timeoutMs || 7000)
  const helperUrl = `${getHelperBaseUrl()}${path}`

  try {
    let response
    try {
      response = await fetch(helperUrl, buildFetchOptions(options, controller))
    } catch (error) {
      if (
        canFallbackWithoutTargetAddressSpace(path, options)
        && isUnsupportedLoopbackAddressSpaceError(error)
      ) {
        response = await fetch(
          helperUrl,
          buildFetchOptions(options, controller, { includeTargetAddressSpace: false })
        )
      } else {
        throw error
      }
    }

    const body = await response.json().catch(() => ({}))
    if (!response.ok) {
      if (response.status === 403) {
        throw createHelperError(
          'LOCAL_PRINT_HELPER_ORIGIN_NOT_ALLOWED',
          'Este site nao esta autorizado pelo Printer Helper.',
          { ...body, status: response.status, helperUrl }
        )
      }
      throw createHelperError(
        body?.code || 'LOCAL_PRINT_HELPER_ERROR',
        body?.message || 'O servico de impressao local recusou a operacao.',
        { ...body, status: response.status, helperUrl }
      )
    }
    localNetworkAccessActivated = true
    if (options.userInitiated) {
      try {
        window.localStorage.setItem('LMD_HELPER_ACCESS_GRANTED_HINT', new Date().toISOString())
      } catch {
        // Indicador auxiliar; nunca e usado como autorizacao.
      }
      console.log('[HELPER_PERMISSION_GRANTED]')
    }
    return body
  } catch (error) {
    if (error?.name === 'AbortError') {
      const timeoutError = new Error('O servico de impressao local nao respondeu a tempo.')
      timeoutError.code = 'LOCAL_PRINT_HELPER_TIMEOUT'
      throw timeoutError
    }
    if (error instanceof TypeError) {
      localNetworkAccessActivated = false
      try {
        window.localStorage.removeItem('LMD_HELPER_ACCESS_GRANTED_HINT')
      } catch {
        // O armazenamento pode estar indisponivel em janela anonima.
      }
      const permission = await queryLocalNetworkPermission()
      const nativeMessage = String(error?.cause?.message || error?.message || '')
      if (
        permission.state === 'granted'
        || /ERR_CONNECTION_REFUSED|ECONNREFUSED|connection refused/i.test(nativeMessage)
      ) {
        throw createHelperError(
          'LOCAL_PRINT_HELPER_CONNECTION_REFUSED',
          'O Printer Helper nao esta rodando neste computador.',
          {
            helperUrl,
            permission: permission.state,
            nativeMessage
          }
        )
      }
      console.log('[HELPER_PERMISSION_BLOCKED]')
      throw createHelperError(
        'LOCAL_NETWORK_ACCESS_BLOCKED',
        'O Chrome bloqueou o acesso ao Printer Helper neste computador. Permita o acesso ao dispositivo local nas configurações deste site.',
        {
          helperUrl,
          secureContext: window.isSecureContext,
          browser: navigator.userAgent,
          permission: permission.state,
          permissionName: permission.name,
          nativeMessage
        }
      )
    }
    throw error
  } finally {
    window.clearTimeout(timeout)
  }
}

export async function getLocalPrintingDiagnostics() {
  const diagnostics = {
    helperUrl: getHelperBaseUrl(),
    pageUrl: window.location.href,
    secureContext: window.isSecureContext,
    browser: navigator.userAgent,
    permission: 'unknown'
  }

  const permission = await queryLocalNetworkPermission()
  diagnostics.permission = permission.state
  diagnostics.permissionName = permission.name

  return diagnostics
}

export const getLocalHelperStatus = () => fetchLocalHelper('/health', { timeoutMs: 2500 })
export const requestLocalHelperAccess = () => {
  console.log('[HELPER_PERMISSION_REQUESTED]')
  return fetchLocalHelper('/health', {
    timeoutMs: 7000,
    userInitiated: true
  })
}
export const resetLocalHelperAccess = () => {
  localNetworkAccessActivated = false
}
export const listLocalPrinters = () => fetchLocalHelper('/printers')
export const testLocalPrinter = (printerConfig) => fetchLocalHelper('/printer/test', { method: 'POST', body: { printerConfig } })
export const isLocalPrintInProgress = () => activePrintRequests > 0

function getDecodedContentLength(contentBase64) {
  try {
    return atob(String(contentBase64 || '')).length
  } catch {
    return 0
  }
}

export async function printLocalJob(printJob, { source = 'unknown' } = {}) {
  console.log('[PRINT_JOB_FINAL]', {
    source,
    destination: printJob?.destination,
    language: printJob?.language,
    contentLength: printJob?.contentBase64?.length || 0,
    decodedBytes: getDecodedContentLength(printJob?.contentBase64),
    jobId: printJob?.jobId || printJob?.id
  })

  activePrintRequests += 1
  try {
    return await fetchLocalHelper('/print', {
      method: 'POST',
      body: { printJob },
      timeoutMs: 15000
    })
  } finally {
    activePrintRequests = Math.max(0, activePrintRequests - 1)
  }
}
