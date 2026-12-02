import os from 'node:os'

export const VITE_ALLOWED_HOSTS = [
  'admin.credenciamento.lmdsistemasdev.qzz.io',
  'publico.credenciamento.lmdsistemasdev.qzz.io',
  'totem.credenciamento.lmdsistemasdev.qzz.io',
  'credenciamento.lmdsistemasdev.qzz.io',
  'admincredenciamento.lmdsistemasdev.qzz.io',
  'totemcredenciamento.lmdsistemasdev.qzz.io',
  'localhost',
  '127.0.0.1',
  '51.222.183.109'
]

function normalizeUrl(value) {
  return String(value || '').trim().replace(/\/+$/, '')
}

function isPrivateIpv4(address) {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(address)) {
    return false
  }

  const [first, second] = address.split('.').map(Number)

  return first === 10
    || (first === 192 && second === 168)
    || (first === 172 && second >= 16 && second <= 31)
}

function getNetworkIpv4Addresses() {
  const interfaces = os.networkInterfaces()
  const addresses = []

  for (const interfaceEntries of Object.values(interfaces)) {
    for (const entry of interfaceEntries || []) {
      if (!entry || entry.internal || entry.family !== 'IPv4') {
        continue
      }

      addresses.push(entry.address)
    }
  }

  const uniqueAddresses = [...new Set(addresses)]
  const privateAddresses = uniqueAddresses.filter(isPrivateIpv4)

  return privateAddresses.length ? privateAddresses : uniqueAddresses
}

export function resolveApiTarget(env) {
  const configuredProxyTarget = normalizeUrl(env.VITE_API_PROXY_TARGET)
  const legacyAbsoluteTarget = /^https?:\/\//i.test(String(env.VITE_API_URL || '').trim())
    ? normalizeUrl(env.VITE_API_URL)
    : ''

  return configuredProxyTarget || legacyAbsoluteTarget || 'http://127.0.0.1:3002'
}

export function createStartupLoggerPlugin(name, port) {
  return {
    name: `${name.toLowerCase().replace(/\s+/g, '-')}-startup-logger`,
    configureServer(server) {
      server.httpServer?.once('listening', () => {
        const networkUrls = getNetworkIpv4Addresses()

        console.log(`\n${name}:`)
        console.log(`- Local: http://localhost:${port}`)
        for (const address of networkUrls) {
          console.log(`- Rede: http://${address}:${port}`)
        }
      })
    }
  }
}

export function createNetworkServerConfig(port, apiTarget) {
  return {
    host: '0.0.0.0',
    port,
    strictPort: true,
    allowedHosts: VITE_ALLOWED_HOSTS,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        secure: false
      }
    }
  }
}
