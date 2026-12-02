import DashboardPage from '../pages/Dashboard'
import EventsPage from '../pages/Eventos'
import CredenciamentoPage from '../pages/Credenciamento'
import TotemPage from '../pages/Totem'
import ReportsPage from '../pages/Reports'
import ImportsPage from '../pages/Imports'
import SettingsPage from '../pages/Settings'

export const ADMIN_NAVIGATION = [
  {
    key: 'dashboard',
    path: '/',
    title: 'Dashboard',
    breadcrumb: ['Painel', 'Dashboard'],
    component: DashboardPage,
    icon: 'dashboard'
  },
  {
    key: 'eventos',
    path: '/eventos',
    title: 'Eventos',
    breadcrumb: ['Painel', 'Eventos'],
    component: EventsPage,
    icon: 'events'
  },
  {
    key: 'credenciamento',
    path: '/credenciamento',
    title: 'Credenciamento',
    breadcrumb: ['Painel', 'Credenciamento'],
    component: CredenciamentoPage,
    icon: 'credentialing'
  },
  {
    key: 'totem',
    path: '/totem',
    title: 'Totem',
    breadcrumb: ['Painel', 'Totem'],
    component: TotemPage,
    icon: 'totem',
    requiredPermissions: ['configuracao.editar']
  },
  {
    key: 'imports',
    path: '/importacao',
    title: 'Importacao',
    breadcrumb: ['Painel', 'Importacao'],
    component: ImportsPage,
    icon: 'imports',
    section: 'management',
    requiredPermissions: ['credenciamento.importacao.visualizar']
  },
  {
    key: 'reports',
    path: '/relatorios',
    title: 'Relatorios',
    breadcrumb: ['Painel', 'Relatorios'],
    component: ReportsPage,
    icon: 'reports',
    section: 'management',
    requiredPermissions: ['inscricao.visualizar']
  },
  {
    key: 'settings',
    path: '/configuracoes',
    title: 'Configuracoes',
    breadcrumb: ['Painel', 'Configuracoes'],
    component: SettingsPage,
    icon: 'settings',
    section: 'management',
    requiredPermissions: ['configuracao.visualizar']
  }
]

const ADMIN_ROUTE_ALIASES = {
  '/settings': '/configuracoes'
}

export function canAccessAdminItem(item, user) {
  if (!item?.requiredPermissions?.length || user?.role?.slug === 'super-admin') return true
  const permissions = new Set(user?.permissions || [])
  return item.requiredPermissions.every((permission) => permissions.has(permission))
}

function normalizePath(pathname = '/') {
  if (!pathname) return '/'
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1)
  }

  return pathname
}

function matchPath(pattern, pathname) {
  const normalizedPattern = normalizePath(pattern)
  const normalizedPathname = normalizePath(pathname)

  if (!normalizedPattern.includes(':')) {
    return normalizedPattern === normalizedPathname ? {} : null
  }

  const patternParts = normalizedPattern.split('/').filter(Boolean)
  const pathParts = normalizedPathname.split('/').filter(Boolean)

  if (patternParts.length !== pathParts.length) {
    return null
  }

  const params = {}

  for (let index = 0; index < patternParts.length; index += 1) {
    const patternPart = patternParts[index]
    const pathPart = pathParts[index]

    if (patternPart.startsWith(':')) {
      params[patternPart.slice(1)] = decodeURIComponent(pathPart)
      continue
    }

    if (patternPart !== pathPart) {
      return null
    }
  }

  return params
}

export function resolveAdminRoute(pathname) {
  const normalizedPath = normalizePath(ADMIN_ROUTE_ALIASES[pathname] || pathname)

  for (const item of ADMIN_NAVIGATION) {
    const params = matchPath(item.path, normalizedPath)

    if (params) {
      return {
        ...item,
        params,
        pathname: normalizedPath
      }
    }
  }

  return {
    ...ADMIN_NAVIGATION[0],
    params: {},
    pathname: ADMIN_NAVIGATION[0].path
  }
}
