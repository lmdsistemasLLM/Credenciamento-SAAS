import './App.css'
import ThemeProvider from './design/ThemeProvider'
import Login from './components/Login'
import Settings from './Settings'
import React, { useEffect, useState } from 'react'

function App() {
  const [authChecked, setAuthChecked] = useState(false)
  const [isAuth, setIsAuth] = useState(false)

  useEffect(() => {
    let mounted = true
    async function check() {
      const token = window.localStorage.getItem('ADMIN_TOKEN')
      if (!token) {
        if (mounted) setAuthChecked(true)
        return
      }
      try {
        const res = await fetch('/api/v1/admin/settings', { headers: { Authorization: `Bearer ${token}` } })
        if (res.ok) {
          if (mounted) setIsAuth(true)
        } else {
          // invalid token
          window.localStorage.removeItem('ADMIN_TOKEN')
          window.localStorage.removeItem('ADMIN_USER')
          window.localStorage.removeItem('ADMIN_TENANT')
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

  function handleLogin({ token, user, tenant }) {
    setIsAuth(true)
  }

  function handleLogout() {
    window.localStorage.removeItem('ADMIN_TOKEN')
    window.localStorage.removeItem('ADMIN_USER')
    window.localStorage.removeItem('ADMIN_TENANT')
    setIsAuth(false)
  }

  return (
    <ThemeProvider>
      {!authChecked ? (
        <div style={{ padding: 40 }}>Carregando...</div>
      ) : isAuth ? (
        <Settings onLogout={handleLogout} />
      ) : (
        <Login onLogin={handleLogin} />
      )}
    </ThemeProvider>
  )
}

export default App
