import React, { useEffect, useState } from 'react'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import LicenseBanner from './license/LicenseBanner'
import { useColorMode } from '../design/colorMode'
import { ADMIN_NAVIGATION } from '../navigation/adminNavigation'
import '../design/system.css'

const COLLAPSED_KEY = 'ADMIN_SIDEBAR_COLLAPSED'

function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

export default function Layout({
  children,
  title,
  breadcrumb = [],
  activeKey,
  onNavigate,
  onLogout,
  hideTopbarPageMeta = false
}){
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [colorMode, toggleColorMode] = useColorMode()

  // Enquanto o redesenho avanca, so as telas ja adaptadas usam o modo escuro;
  // as demais continuam no modo claro para nao ficarem com cores misturadas.
  const darkReady = Boolean(ADMIN_NAVIGATION.find((item) => item.key === activeKey)?.darkReady)
  const appliedMode = colorMode === 'dark' && darkReady ? 'dark' : 'light'

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', appliedMode)
  }, [appliedMode])

  function toggleSidebar(){
    if (window.innerWidth <= 640){ setMobileOpen(o=>!o) }
    else {
      setCollapsed((current) => {
        const next = !current
        try { window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0') } catch { /* noop */ }
        return next
      })
    }
  }

  useEffect(()=>{
    function onResize(){ if(window.innerWidth>640){ setMobileOpen(false) } }
    window.addEventListener('resize', onResize)
    return ()=> window.removeEventListener('resize', onResize)
  },[])

  function handleNavigate(path){
    onNavigate?.(path)
    if(window.innerWidth<=640){ setMobileOpen(false) }
  }

  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <Sidebar
        collapsed={collapsed}
        open={mobileOpen}
        activeKey={activeKey}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        onToggleCollapse={toggleSidebar}
      />
      <div className={`sidebar-overlay ${mobileOpen? 'open':''}`} onClick={()=>setMobileOpen(false)} />
      <div className={`app-main ${collapsed ? 'sidebar-collapsed' : ''}`}>
        <Topbar
          onToggleSidebar={toggleSidebar}
          title={title}
          breadcrumb={breadcrumb}
          onLogout={onLogout}
          hidePageMeta={hideTopbarPageMeta}
          colorMode={colorMode}
          darkReady={darkReady}
          onToggleColorMode={toggleColorMode}
          onNavigate={handleNavigate}
        />
        <main className="app-content container"><LicenseBanner />{children}</main>
      </div>
    </div>
  )
}
