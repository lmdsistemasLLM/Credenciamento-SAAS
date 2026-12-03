import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useTheme } from '../design/ThemeProvider'
import { getAdminUser } from '../services/adminSession'
import { useEventContext } from '../context/EventContext'
import { ADMIN_NAVIGATION, canAccessAdminItem } from '../navigation/adminNavigation'
import './topbar.css'

function Icon({ name }) {
  const paths = {
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    search: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" /></>,
    moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
    chevron: <path d="M7 10l5 5 5-5" />,
    logout: <><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M10 16l-4-4 4-4M6 12h10" /></>
  }
  return (
    <svg className="tb-icon" viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>
  )
}

export default function Topbar({
  onToggleSidebar,
  title,
  breadcrumb = [],
  onLogout,
  hidePageMeta = false,
  colorMode = 'light',
  darkReady = false,
  onToggleColorMode,
  onNavigate
}) {
  const { tenant } = useTheme() || {}
  const {
    events,
    eventsLoading,
    selectedEventId,
    selectedEvent,
    setSelectedEventId
  } = useEventContext()
  const [showProfile, setShowProfile] = useState(false)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const profileRef = useRef(null)
  const user = getAdminUser()
  const companyName = tenant?.settings?.brandingSettings?.companyName || tenant?.name || ''
  const userName = user?.name || user?.email || 'Administrador'
  const userEmail = user?.email || ''
  const initials = userName.trim().split(/\s+/).map((part) => part.charAt(0)).slice(0, 2).join('').toUpperCase()

  // Busca rapida pelas telas do painel
  const results = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return []
    return ADMIN_NAVIGATION
      .filter((item) => canAccessAdminItem(item, user))
      .filter((item) => `${item.title} ${item.keywords || ''}`.toLowerCase().includes(term))
      .slice(0, 6)
  }, [query, user])

  useEffect(() => {
    function handleClick(event) {
      if (profileRef.current && !profileRef.current.contains(event.target)) setShowProfile(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function goTo(item) {
    setQuery('')
    setSearchOpen(false)
    onNavigate?.(item.path)
  }

  const isDark = colorMode === 'dark'
  const modeTitle = !darkReady && isDark
    ? 'O modo escuro desta tela chega nas próximas etapas do redesenho'
    : isDark ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'

  return (
    <header className={`app-topbar ${hidePageMeta ? 'app-topbar--minimal' : ''}`}>
      <div className="topbar-left">
        <button type="button" className="tb-icon-button hamburger" onClick={onToggleSidebar} aria-label="Abrir menu">
          <Icon name="menu" />
        </button>

        {!hidePageMeta ? (
          <div className="page-meta">
            {breadcrumb.length ? <div className="breadcrumb">{breadcrumb.join('  /  ')}</div> : null}
            <div className="page-title">{title || 'Dashboard'}</div>
          </div>
        ) : null}
      </div>

      <div className="topbar-right">
        <div className="tb-search">
          <Icon name="search" />
          <input
            value={query}
            onChange={(event) => { setQuery(event.target.value); setSearchOpen(true) }}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => window.setTimeout(() => setSearchOpen(false), 150)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && results[0]) goTo(results[0])
              if (event.key === 'Escape') { setQuery(''); event.currentTarget.blur() }
            }}
            placeholder="Buscar no painel"
            aria-label="Buscar no painel"
          />
          {searchOpen && query.trim() ? (
            <div className="tb-search-results" role="listbox">
              {results.length ? results.map((item) => (
                <button key={item.key} type="button" role="option" aria-selected="false" onMouseDown={() => goTo(item)}>
                  {item.title}
                </button>
              )) : <span className="tb-search-empty">Nada encontrado</span>}
            </div>
          ) : null}
        </div>

        <label className="tb-event" title={selectedEvent?.name || 'Selecione um evento'}>
          <Icon name="calendar" />
          <span className="tb-event-copy">
            <span className="tb-event-label">Evento atual</span>
            <select
              value={selectedEventId}
              onChange={(event) => setSelectedEventId(event.target.value)}
              disabled={eventsLoading || !events.length}
              aria-label="Evento atual"
            >
              <option value="">
                {eventsLoading
                  ? 'Carregando...'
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
          </span>
          <Icon name="chevron" />
        </label>

        <button
          type="button"
          className={`tb-icon-button tb-mode ${!darkReady && isDark ? 'is-pending' : ''}`}
          onClick={onToggleColorMode}
          title={modeTitle}
          aria-label={modeTitle}
        >
          <Icon name={isDark ? 'moon' : 'sun'} />
        </button>

        <div className="tb-profile" ref={profileRef}>
          <button
            type="button"
            className="tb-profile-button"
            onClick={() => setShowProfile((current) => !current)}
            aria-haspopup="true"
            aria-expanded={showProfile}
          >
            <span className="tb-avatar">{initials || 'AD'}</span>
            <span className="tb-profile-copy">
              <strong>{userName}</strong>
              {companyName ? <span>{companyName}</span> : null}
            </span>
            <Icon name="chevron" />
          </button>

          {showProfile ? (
            <div className="profile-menu" role="menu">
              <div className="profile-menu__header">
                <span className="tb-avatar tb-avatar--lg">{initials || 'AD'}</span>
                <div>
                  <strong>{userName}</strong>
                  {userEmail ? <span>{userEmail}</span> : null}
                  {companyName ? <span className="profile-menu__company">{companyName}</span> : null}
                </div>
              </div>
              <button type="button" role="menuitem" onClick={onLogout}>
                <Icon name="logout" />
                Sair da conta
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  )
}
