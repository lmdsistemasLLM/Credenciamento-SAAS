// Modo escuro/claro do painel (e da tela de login), lembrado neste navegador.
import { useEffect, useState } from 'react'

export const COLOR_MODE_KEY = 'ADMIN_COLOR_MODE'
const LEGACY_KEY = 'LOGIN_COLOR_MODE'
const EVENT_NAME = 'admin:color-mode'

export function readColorMode() {
  try {
    const saved = window.localStorage.getItem(COLOR_MODE_KEY) || window.localStorage.getItem(LEGACY_KEY)
    if (saved === 'light' || saved === 'dark') return saved
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function writeColorMode(mode) {
  try {
    window.localStorage.setItem(COLOR_MODE_KEY, mode)
  } catch {
    // noop
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: mode }))
}

export function useColorMode() {
  const [mode, setMode] = useState(readColorMode)

  useEffect(() => {
    function handleChange(event) {
      setMode(event.detail === 'light' ? 'light' : 'dark')
    }
    window.addEventListener(EVENT_NAME, handleChange)
    return () => window.removeEventListener(EVENT_NAME, handleChange)
  }, [])

  function toggle() {
    writeColorMode(mode === 'dark' ? 'light' : 'dark')
  }

  return [mode, toggle]
}
