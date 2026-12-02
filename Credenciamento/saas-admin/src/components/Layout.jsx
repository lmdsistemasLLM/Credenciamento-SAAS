import React, { useEffect, useRef, useState } from 'react'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import '../design/system.css'

export default function Layout({
  children,
  title,
  breadcrumb = [],
  activeKey,
  onNavigate,
  onLogout,
  hideTopbarPageMeta = false
}){
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const overlayRef = useRef(null)

  function toggleSidebar(){
    if (window.innerWidth <= 640){ setMobileOpen(o=>!o) }
    else setCollapsed(c=>!c)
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
      <Sidebar collapsed={collapsed} open={mobileOpen} activeKey={activeKey} onNavigate={handleNavigate} />
      <div className={`sidebar-overlay ${mobileOpen? 'open':''}`} ref={overlayRef} onClick={()=>setMobileOpen(false)} />
      <div className={`app-main ${collapsed ? 'sidebar-collapsed' : ''}`}>
        <Topbar onToggleSidebar={toggleSidebar} title={title} breadcrumb={breadcrumb} onLogout={onLogout} hidePageMeta={hideTopbarPageMeta} />
        <main className="app-content container">{children}</main>
      </div>
    </div>
  )
}
