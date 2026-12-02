import React, { useEffect, useState } from 'react'
import { useTheme } from '../design/ThemeProvider'
import { getAdminUser } from '../services/adminSession'
import { useEventContext } from '../context/EventContext'
import './topbar.css'

export default function Topbar({ onToggleSidebar, title, breadcrumb = [], onLogout, hidePageMeta = false }) {
  const { tenant } = useTheme() || {}
  const {
    events,
    eventsLoading,
    selectedEventId,
    selectedEvent,
    setSelectedEventId
  } = useEventContext()
  const [showProfile, setShowProfile] = useState(false)
  const [isCompact, setIsCompact] = useState(false)
  const user = getAdminUser()
  const companyName = tenant?.settings?.brandingSettings?.companyName || tenant?.name || 'Empresa Teste'
  const userName = user?.name || user?.email || 'Administrador'
  const userEmail = user?.email || 'usuario@tenant.local'
  const initials = userName.trim().slice(0, 2).toUpperCase()

  useEffect(() => {
    function handleResize() {
      setIsCompact(window.innerWidth <= 840)
    }

    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  return (
    <header className={`app-topbar ${hidePageMeta ? 'app-topbar--minimal' : ''}`}>
      <div className="topbar-left">
        <button className="hamburger" onClick={onToggleSidebar} aria-label="Abrir menu">
          <span />
          <span />
          <span />
        </button>

        {!hidePageMeta ? (
          <div className="page-meta">
            <div className="breadcrumb">{breadcrumb.join(' / ')}</div>
            <div className="page-title">
              <strong>{title || 'Dashboard'}</strong>
            </div>
          </div>
        ) : null}
      </div>

      <div className="topbar-right">
        <label className="topbar-event-context">
          <span>Evento atual</span>
          <select
            value={selectedEventId}
            onChange={(event) => setSelectedEventId(event.target.value)}
            disabled={eventsLoading || !events.length}
            aria-label="Evento atual"
            title={selectedEvent?.name || 'Selecione um evento'}
          >
            <option value="">
              {eventsLoading
                ? 'Carregando eventos...'
                : events.length
                  ? 'Selecionar evento'
                  : 'Nenhum evento'}
            </option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.name}
              </option>
            ))}
          </select>
        </label>

        {!isCompact ? <input className="topbar-search" placeholder="Pesquisar modulo ou configuracao" aria-label="Pesquisar" /> : null}
        <div className="topbar-chip">
          <span className="topbar-chip-dot" />
          <span>{companyName}</span>
        </div>

        <button className="avatar avatar-button" onClick={() => setShowProfile((current) => !current)} aria-haspopup="true" aria-expanded={showProfile}>
          {initials}
        </button>

        {showProfile ? (
          <div className="profile-menu" role="menu">
            <div className="profile-menu__header">
              <strong>{userName}</strong>
              <span>{userEmail}</span>
            </div>
            <button role="menuitem" onClick={onLogout}>Sair</button>
          </div>
        ) : null}
      </div>
    </header>
  )
}
