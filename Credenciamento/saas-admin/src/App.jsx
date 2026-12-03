import './App.css'
import Login from './components/Login'
import AdminErrorBoundary from './components/AdminErrorBoundary'
import DesignSystemPage from './pages/DesignSystem'
import AccessDeniedPage from './pages/AccessDenied'
import { ToastProvider } from './components/ui'
import React, { useEffect, useRef, useState } from 'react'
import { ADMIN_NAVIGATION, canAccessAdminItem, resolveAdminRoute } from './navigation/adminNavigation'
import {
  authorizedJsonFetch,
  getAdminToken,
  isSessionExpiredResponse,
  ADMIN_SESSION_EXPIRED_EVENT,
  logoutAdminSession
} from './services/adminSession'
import { getAdminUser } from './services/adminSession'
import { EventProvider } from './context/EventContext'
import LicenseBlockScreen from './components/license/LicenseBlockScreen'
import { LICENSE_BLOCKED_EVENT } from './services/licenseNotice'

function routeWithCurrentSearch(path) {
  const target = new URL(path || '/', window.location.origin)
  const currentSearch = new URLSearchParams(window.location.search)
  for (const [key, value] of currentSearch.entries()) {
    if (!target.searchParams.has(key)) target.searchParams.set(key, value)
  }
  return `${target.pathname}${target.search}${target.hash}`
}

function App() {
  const [authChecked, setAuthChecked] = useState(false)
  const [isAuth, setIsAuth] = useState(false)
  const [route, setRoute] = useState(() => resolveAdminRoute(window.location.pathname || '/'))
  const [boundaryNonce, setBoundaryNonce] = useState(0)
  const [loginNotice, setLoginNotice] = useState('')
  const redirectingToLoginRef = useRef(false)

  useEffect(() => {
    let mounted = true

    async function check() {
      const token = getAdminToken()
      if (!token) {
        if (mounted) {
          setAuthChecked(true)
          if (window.location.pathname !== '/login' && window.location.pathname !== '/ds') {
            window.history.replaceState({}, '', routeWithCurrentSearch('/login'))
          }
        }
        return
      }

      try {
        const { response, body } = await authorizedJsonFetch('/api/v1/admin/dashboard/summary', { token })
        if (response.ok) {
          if (mounted) setIsAuth(true)
          return
        }

        if (isSessionExpiredResponse(response, body)) {
          await logoutAdminSession({ remote: false })

          if (mounted) {
            setLoginNotice('Sua sessao expirou. Faca login novamente.')
            setIsAuth(false)

            if (window.location.pathname !== '/login') {
              window.history.replaceState({}, '', routeWithCurrentSearch('/login'))
            }
          }

          return
        }

        if (mounted) {
          setIsAuth(true)
        }
      } catch (e) {
        console.error(e)
      } finally {
        if (mounted) setAuthChecked(true)
      }
    }
    check()
    return () => (mounted = false)
  }, [])

  useEffect(() => {
    function handlePopState() {
      setRoute(resolveAdminRoute(window.location.pathname || '/'))
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    function handleSessionExpired(event) {
      const message = event?.detail?.message || 'Sua sessao expirou. Faca login novamente.'
      handleLogout({ message, remote: false })
    }

    window.addEventListener(ADMIN_SESSION_EXPIRED_EVENT, handleSessionExpired)
    return () => window.removeEventListener(ADMIN_SESSION_EXPIRED_EVENT, handleSessionExpired)
  }, [])

  const [licenseBlock, setLicenseBlock] = useState(null)

  useEffect(() => {
    function handleLicenseBlocked(event) {
      setLicenseBlock({
        scope: event?.detail?.scope || 'system',
        message: event?.detail?.message || ''
      })
    }

    window.addEventListener(LICENSE_BLOCKED_EVENT, handleLicenseBlocked)
    return () => window.removeEventListener(LICENSE_BLOCKED_EVENT, handleLicenseBlocked)
  }, [])

  function handleLogin() {
    setLicenseBlock(null)
    redirectingToLoginRef.current = false
    setLoginNotice('')
    setIsAuth(true)
    if (window.location.pathname === '/login') {
      window.history.replaceState({}, '', routeWithCurrentSearch('/'))
      setRoute(resolveAdminRoute('/'))
    }
  }

  async function handleLogout(options = {}) {
    if (redirectingToLoginRef.current) return
    redirectingToLoginRef.current = true
    await logoutAdminSession({ remote: options.remote !== false })
    setIsAuth(false)
    setLoginNotice(options.message || '')
    if (window.location.pathname !== '/login') {
      window.history.replaceState({}, '', routeWithCurrentSearch('/login'))
    }
  }

  function handleNavigate(path) {
    const nextPath = path || '/'
    const nextRoute = resolveAdminRoute(nextPath)
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', routeWithCurrentSearch(nextPath))
    }
    setRoute(nextRoute)
  }

  function handleBoundaryRetry() {
    setBoundaryNonce((current) => current + 1)
  }

  const ActivePage = canAccessAdminItem(route, getAdminUser())
    ? (route.component || ADMIN_NAVIGATION[0].component)
    : AccessDeniedPage
  const currentPath = window.location.pathname || '/'
  const boundaryResetKey = `${isAuth ? 'auth' : 'guest'}:${currentPath}:${route.key}:${boundaryNonce}`

  return (
    <AdminErrorBoundary
      key={boundaryResetKey}
      onRetry={handleBoundaryRetry}
    >
      <ToastProvider>
          {!authChecked ? (
            <div style={{ padding: 40 }}>Carregando...</div>
          ) : window.location.pathname === '/ds' ? (
            <DesignSystemPage />
          ) : isAuth && licenseBlock ? (
            <LicenseBlockScreen
              scope={licenseBlock.scope}
              message={licenseBlock.message}
              onRetry={() => { setLicenseBlock(null); setBoundaryNonce((current) => current + 1) }}
              onLogout={() => { setLicenseBlock(null); handleLogout({ remote: true }) }}
            />
          ) : isAuth ? (
            <EventProvider>
              <ActivePage
                route={route}
                activeKey={route.key}
                navigateTo={handleNavigate}
                onLogout={handleLogout}
              />
            </EventProvider>
          ) : (
            <Login
              onLogin={handleLogin}
              noticeMessage={loginNotice}
              onNoticeHandled={() => setLoginNotice('')}
            />
          )}
      </ToastProvider>
    </AdminErrorBoundary>
  )
}

export default App
