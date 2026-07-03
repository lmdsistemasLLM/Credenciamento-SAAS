import React, { useState } from 'react'
import './topbar.css'

export default function Topbar({ onToggleSidebar, title, breadcrumb = [] }){
  const [showProfile, setShowProfile] = useState(false)
  return (
    <div className="app-topbar">
      <div style={{display:'flex',alignItems:'center',gap:12}}>
        <button className="hamburger" onClick={onToggleSidebar} aria-label="Abrir menu">☰</button>
        <div className="page-meta">
          <div className="breadcrumb">{breadcrumb.join(' / ')}</div>
          <div className="page-title"><strong>{title || 'Dashboard'}</strong></div>
        </div>
      </div>

      <div style={{display:'flex',alignItems:'center',gap:12}}>
        <input className="topbar-search" placeholder="Pesquisar..." aria-label="Pesquisar" />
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
