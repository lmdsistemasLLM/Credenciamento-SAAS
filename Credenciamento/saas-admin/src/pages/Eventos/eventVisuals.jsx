import React, { useEffect, useRef, useState } from 'react'

// Pecas visuais da tela de Eventos: icones, capa, cartao, linha e menu de acoes.

const ICONS = {
  plus: <path d="M12 5v14M5 12h14" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  pin: <><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.5 3.5 5.3 3.5 8.5s-1.1 6-3.5 8.5c-2.4-2.5-3.5-5.3-3.5-8.5s1.1-6 3.5-8.5z" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 19.5c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5" /><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.4c1.5.8 2.6 2.6 3 5.1" /></>,
  check: <><circle cx="12" cy="12" r="8.5" /><path d="m8.5 12.3 2.4 2.4 4.6-4.9" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  external: <><path d="M14 4h6v6M20 4l-8.5 8.5" /><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" /></>,
  copy: <><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  more: <><circle cx="5.5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="18.5" cy="12" r="1.4" /></>,
  ban: <><circle cx="12" cy="12" r="8.5" /><path d="m6 6 12 12" /></>,
  trash: <><path d="M4.5 7h15M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1.6" /><rect x="13" y="4" width="7" height="7" rx="1.6" /><rect x="4" y="13" width="7" height="7" rx="1.6" /><rect x="13" y="13" width="7" height="7" rx="1.6" /></>,
  list: <path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />,
  spark: <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7-5.6-1.9L10.1 9z" />
}

export function EvIcon({ name, className = '' }) {
  return <svg className={`ev-icon ${className}`} viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg>
}

export const STATUS_META = {
  active: { label: 'Ativo', tone: 'green' },
  draft: { label: 'Rascunho', tone: 'amber' },
  closed: { label: 'Encerrado', tone: 'slate' },
  cancelled: { label: 'Cancelado', tone: 'red' }
}

export function StatusPill({ status }) {
  const meta = STATUS_META[status] || STATUS_META.draft
  return <span className={`ev-pill ev-pill--${meta.tone}`}><i />{meta.label}</span>
}

const COVER_GRADIENTS = [
  ['#2563eb', '#0ea5e9'],
  ['#7c3aed', '#2563eb'],
  ['#0d9488', '#22d3ee'],
  ['#db2777', '#7c3aed'],
  ['#ea580c', '#f59e0b'],
  ['#16a34a', '#0ea5e9']
]

function hashText(text) {
  let hash = 0
  for (const char of String(text || '')) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return hash
}

const dayFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit' })
const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
const longFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
const numberFormat = new Intl.NumberFormat('pt-BR')

function parseDate(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatEventPeriod(startsAt, endsAt) {
  const start = parseDate(startsAt)
  const end = parseDate(endsAt)
  if (!start) return 'Data a definir'
  const startText = `${longFormat.format(start).replace(/\./g, '')} · ${timeFormat.format(start)}`
  if (!end) return startText
  const sameDay = start.toDateString() === end.toDateString()
  return sameDay
    ? `${startText} às ${timeFormat.format(end)}`
    : `${longFormat.format(start).replace(/\./g, '')} a ${longFormat.format(end).replace(/\./g, '')}`
}

export function relativeLabel(startsAt, endsAt, status) {
  if (status === 'cancelled' || status === 'closed') return null
  const start = parseDate(startsAt)
  if (!start) return null
  const end = parseDate(endsAt) || start
  const now = new Date()
  if (now >= start && now <= end) return { text: 'Acontecendo agora', tone: 'live' }
  if (now > end) return null
  const days = Math.ceil((start.setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000)
  if (days === 0) return { text: 'Hoje', tone: 'soon' }
  if (days === 1) return { text: 'Amanhã', tone: 'soon' }
  if (days <= 30) return { text: `Em ${days} dias`, tone: 'soon' }
  return null
}

function formatNumber(value) {
  return numberFormat.format(Number(value) || 0)
}

function EventCover({ event }) {
  const start = parseDate(event.startsAt)
  const [from, to] = COVER_GRADIENTS[hashText(event.id || event.name) % COVER_GRADIENTS.length]
  const image = event.eventImageUrl || event.imageUrl

  return (
    <div className="ev-cover" style={image ? undefined : { '--ev-from': from, '--ev-to': to }}>
      {image ? <img src={image} alt="" loading="lazy" /> : <span className="ev-cover__pattern" aria-hidden="true" />}
      {start ? (
        <span className="ev-date-chip">
          <strong>{dayFormat.format(start)}</strong>
          <span>{monthFormat.format(start).replace('.', '')}</span>
        </span>
      ) : null}
      <span className="ev-cover__status"><StatusPill status={event.status} /></span>
    </div>
  )
}

function locationText(event) {
  if (event.eventMode === 'online') return { icon: 'globe', text: 'Evento online' }
  const parts = [event.city || event.address?.city, event.state || event.address?.state].filter(Boolean)
  const place = [event.street || event.addressLine, parts.join(' - ')].filter(Boolean).join(', ')
  return { icon: 'pin', text: place || 'Local a definir' }
}

export function ActionMenu({ event, onDuplicate, onCancel, onDelete, onPublic }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const close = (domEvent) => { if (!ref.current?.contains(domEvent.target)) setOpen(false) }
    const onKey = (domEvent) => { if (domEvent.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey) }
  }, [open])

  const run = (handler) => () => { setOpen(false); handler?.(event) }

  return (
    <div className="ev-menu" ref={ref}>
      <button type="button" className="ev-icon-btn" aria-label="Mais ações" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <EvIcon name="more" />
      </button>
      {open ? (
        <div className="ev-menu__list" role="menu">
          <button type="button" role="menuitem" onClick={run(onPublic)}><EvIcon name="link" />Link público</button>
          <button type="button" role="menuitem" onClick={run(onDuplicate)}><EvIcon name="copy" />Duplicar</button>
          {event.status !== 'cancelled' ? (
            <button type="button" role="menuitem" className="is-warning" onClick={run(onCancel)}><EvIcon name="ban" />Cancelar evento</button>
          ) : null}
          <button type="button" role="menuitem" className="is-danger" onClick={run(onDelete)}><EvIcon name="trash" />Excluir</button>
        </div>
      ) : null}
    </div>
  )
}

function Stats({ event }) {
  const registrations = event.stats?.registrations || 0
  const checkins = event.stats?.checkins || 0
  const limit = Number(event.participantLimit) || 0
  const rate = registrations ? Math.round((checkins / registrations) * 100) : 0

  return (
    <div className="ev-stats">
      <div>
        <span>Inscritos</span>
        <strong>{formatNumber(registrations)}{limit ? <small> / {formatNumber(limit)}</small> : null}</strong>
      </div>
      <div>
        <span>Presentes</span>
        <strong>{formatNumber(checkins)}</strong>
      </div>
      <div>
        <span>Comparecimento</span>
        <strong>{rate}%</strong>
      </div>
      <div className="ev-stats__bar" aria-hidden="true"><span style={{ width: `${Math.min(rate, 100)}%` }} /></div>
    </div>
  )
}

export function EventCard({ event, onEdit, ...actions }) {
  const location = locationText(event)
  const relative = relativeLabel(event.startsAt, event.endsAt, event.status)

  return (
    <article className={`ev-card ${event.status === 'cancelled' ? 'is-cancelled' : ''}`}>
      <button type="button" className="ev-card__cover-btn" onClick={() => onEdit(event)} aria-label={`Configurar ${event.name}`}>
        <EventCover event={event} />
      </button>
      <div className="ev-card__body">
        <div className="ev-card__title">
          <h3 title={event.name}>{event.name || 'Evento sem nome'}</h3>
          {relative ? <span className={`ev-tag ev-tag--${relative.tone}`}>{relative.text}</span> : null}
        </div>
        <ul className="ev-meta">
          <li><EvIcon name="clock" />{formatEventPeriod(event.startsAt, event.endsAt)}</li>
          <li><EvIcon name={location.icon} /><span>{location.text}</span></li>
        </ul>
        <Stats event={event} />
      </div>
      <footer className="ev-card__footer">
        <button type="button" className="ev-btn ev-btn--soft" onClick={() => onEdit(event)}>
          <EvIcon name="settings" />Configurar
        </button>
        <button type="button" className="ev-icon-btn" aria-label="Abrir página pública" title="Abrir página pública" onClick={() => actions.onOpenPublic(event)}>
          <EvIcon name="external" />
        </button>
        <ActionMenu event={event} {...actions} />
      </footer>
    </article>
  )
}

export function EventRow({ event, onEdit, ...actions }) {
  const location = locationText(event)
  const start = parseDate(event.startsAt)
  const registrations = event.stats?.registrations || 0
  const checkins = event.stats?.checkins || 0

  return (
    <div className={`ev-row ${event.status === 'cancelled' ? 'is-cancelled' : ''}`}>
      <span className="ev-row__date">
        {start ? <><strong>{dayFormat.format(start)}</strong><span>{monthFormat.format(start).replace('.', '')}</span></> : <span>--</span>}
      </span>
      <button type="button" className="ev-row__main" onClick={() => onEdit(event)}>
        <strong>{event.name || 'Evento sem nome'}</strong>
        <span><EvIcon name="clock" />{formatEventPeriod(event.startsAt, event.endsAt)}</span>
        <span className="ev-row__place"><EvIcon name={location.icon} />{location.text}</span>
      </button>
      <span className="ev-row__num"><strong>{formatNumber(registrations)}</strong><small>inscritos</small></span>
      <span className="ev-row__num ev-row__num--checkins"><strong>{formatNumber(checkins)}</strong><small>presentes</small></span>
      <span className="ev-row__status"><StatusPill status={event.status} /></span>
      <span className="ev-row__actions">
        <button type="button" className="ev-icon-btn" aria-label="Configurar" title="Configurar" onClick={() => onEdit(event)}><EvIcon name="settings" /></button>
        <ActionMenu event={event} {...actions} />
      </span>
    </div>
  )
}
