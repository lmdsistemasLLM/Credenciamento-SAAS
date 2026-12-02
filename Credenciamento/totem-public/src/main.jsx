import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { applyTotemTheme, loadTotemBootstrap } from './tenantLoader?v=20260728-bootstrap2'

(async () => {
  const bootstrap = await loadTotemBootstrap()
  if (bootstrap?.tenant) {
    applyTotemTheme(bootstrap.tenant, null)
  }

  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App initialData={bootstrap} />
    </StrictMode>
  )
})()
