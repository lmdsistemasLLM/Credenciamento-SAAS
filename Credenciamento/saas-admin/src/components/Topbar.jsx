import React, { useState, useEffect } from 'react'
import './topbar.css'

export default function Topbar({ onToggleSidebar, title, breadcrumb = [] }){
  const [showProfile, setShowProfile] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [isSmall, setIsSmall] = useState(false)

  useEffect(()=>{
    function onResize(){ setIsSmall(window.innerWidth<=420) }
    onResize()
    window.addEventListener('resize', onResize)
    return ()=> window.removeEventListener('resize', onResize)
  },[])

  return (
    <div className="app-topbar">
      <div style={{display:'flex',alignItems:'center',gap:12}}>
        <button className="hamburger" onClick={onToggleSidebar} aria-label="Abrir menu">☰</button>
        <div className="page-meta">
          <div className="breadcrumb">{breadcrumb.join(' / ')}</div>
          <div className="page-title"><strong>{title || 'Dashboard'}</strong></div>
        </div>
      </div>

      <div style={{display:'flex',alignItems:'center',gap:12, position:'relative'}}>
        {/* Search: collapses to icon on very small screens */}
        {!isSmall && <input className="topbar-search" placeholder="Pesquisar..." aria-label="Pesquisar" />}
        {isSmall && (
          <>
            <button className="icon-btn" aria-label="Pesquisar" onClick={()=>setSearchOpen(s=>!s)}>🔍</button>
            {searchOpen && (
              <div className="search-popover">
                <input autoFocus className="topbar-search popover" placeholder="Pesquisar..." aria-label="Pesquisar" />
              </div>
            )}
          </>
        )}
        <button className="icon-btn" aria-label="Notificações">🔔</button>
        <div className="avatar" onClick={()=>setShowProfile(s=>!s)} aria-haspopup="true">U</div>
        {showProfile && (
          <div className="profile-menu" role="menu">
            <button role="menuitem">Meu perfil</button>
            <button role="menuitem">Sair</button>
          </div>
        )}
      </div>
    </div>
  )
}
