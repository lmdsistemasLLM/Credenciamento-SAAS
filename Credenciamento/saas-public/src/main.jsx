import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { applyTenantTheme, loadPublicData } from './tenantLoader?v=20260728-bootstrap2'

(async () => {
  const publicData = await loadPublicData()

  if (publicData?.tenant) {
    applyTenantTheme(publicData.tenant)
  }

  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App initialData={publicData} />
    </StrictMode>
  )
})()
