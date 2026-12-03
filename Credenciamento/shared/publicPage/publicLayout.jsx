import React from 'react'
import { formatDateBlock, formatFriendlyRange, formatShortLocation } from './publicFormat'

// Usado pela pagina publica (saas-public) e pela previa do painel (saas-admin).
// Pecas visuais da pagina publica: topo com a marca, capa do evento,
// resumo (data e local), cartao de detalhes e lista de outros eventos.

const ICONS = {
  calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  pin: <><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.5 3.5 5.3 3.5 8.5s-1.1 6-3.5 8.5c-2.4-2.5-3.5-5.3-3.5-8.5s1.1-6 3.5-8.5z" /></>,
  user: <><circle cx="12" cy="8" r="3.8" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></>,
  phone: <path d="M7 4h3l1.5 4-2 1.5a15 15 0 0 0 5 5l1.5-2 4 1.5v3a3 3 0 0 1-3 3A13 13 0 0 1 4 7a3 3 0 0 1 3-3Z" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />
}

const SECTION_ICONS = {
  calendar: 'calendar',
  location: 'pin',
  organization: 'user',
  contact: 'phone'
}

export function PublicIcon({ name, className = '' }) {
  return (
    <svg className={`pp-icon ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[name] || ICONS.calendar}
    </svg>
  )
}

export function BrandBar({ logoUrl, organizationName, organizationTagline, ctaLabel, ctaHref }) {
  if (!logoUrl && !organizationName && !ctaLabel) return null

  return (
    <header className="pp-brand">
      <div className="pp-brand__identity">
        {logoUrl ? (
          <img className="pp-brand__logo" src={logoUrl} alt={organizationName || ''} />
        ) : organizationName ? (
          <span className="pp-brand__monogram" aria-hidden="true">{organizationName.trim().charAt(0).toUpperCase()}</span>
        ) : null}
        {organizationName || organizationTagline ? (
          <div className="pp-brand__text">
            {organizationName ? <strong>{organizationName}</strong> : null}
            {organizationTagline ? <span>{organizationTagline}</span> : null}
          </div>
        ) : null}
      </div>

      {ctaLabel ? (
        <a className="pp-btn pp-btn--small" href={ctaHref}>
          {ctaLabel}
        </a>
      ) : null}
    </header>
  )
}

export function StatusTag({ status, label }) {
  if (!status) return null
  return <span className={`pp-status pp-status--${status}`}><i aria-hidden="true" />{label}</span>
}

export function EventFacts({ facts }) {
  const visible = facts.filter((fact) => fact && fact.text)
  if (!visible.length) return null

  return (
    <ul className="pp-facts">
      {visible.map((fact) => (
        <li key={fact.icon}>
          <PublicIcon name={fact.icon} />
          <span>{fact.text}</span>
        </li>
      ))}
    </ul>
  )
}

// Capa do evento. Sem imagem, usa um degrade com as cores da marca.
export function EventCover({ content, title, className = '', children }) {
  const hasImage = Boolean(content.bannerUrl)
  const style = {
    '--pp-cover-bg': content.bannerBackgroundColor || '#0b1b3f',
    ...(content.bannerHeight ? { '--pp-cover-height': `${content.bannerHeight}px` } : {})
  }

  return (
    <section
      className={[
        'pp-cover',
        hasImage ? 'has-image' : 'is-fallback',
        content.bannerImageFit === 'contain' ? 'is-contain' : 'is-cover',
        children ? 'has-overlay' : '',
        className
      ].filter(Boolean).join(' ')}
      style={style}
      aria-label={title || undefined}
    >
      {hasImage ? (
        <img
          className="pp-cover__image"
          src={content.bannerUrl}
          alt=""
          style={{ objectPosition: `${content.bannerPositionX || 'center'} ${content.bannerPositionY || 'center'}` }}
        />
      ) : null}
      {children ? <div className="pp-cover__overlay">{children}</div> : null}
    </section>
  )
}

export function EventIntro({ status, statusLabel, title, description, facts, ctaLabel, ctaHref, inverse = false }) {
  return (
    <div className={`pp-intro ${inverse ? 'pp-intro--inverse' : ''}`}>
      <StatusTag status={status} label={statusLabel} />
      {title ? <h1>{title}</h1> : null}
      {description ? <p className="pp-intro__description">{description}</p> : null}
      <EventFacts facts={facts} />
      {ctaLabel ? (
        <a className="pp-btn pp-intro__cta" href={ctaHref}>
          {ctaLabel}
          <PublicIcon name="down" />
        </a>
      ) : null}
    </div>
  )
}

export function EventDetails({ sections, title = 'Sobre o evento' }) {
  if (!sections.length) return null

  return (
    <aside className="pp-details" aria-label="Informações do evento">
      <h2>{title}</h2>
      <dl>
        {sections.map((section) => (
          <div className="pp-details__row" key={section.key}>
            <span className="pp-details__icon"><PublicIcon name={SECTION_ICONS[section.icon] || 'calendar'} /></span>
            <div>
              <dt>{section.label}</dt>
              {section.values.map((entry, index) => (
                <dd key={`${section.key}-${index}-${entry.value}`}>
                  {entry.label ? <small>{entry.label}</small> : null}
                  {entry.value}
                </dd>
              ))}
            </div>
          </div>
        ))}
      </dl>
    </aside>
  )
}

export function UpcomingEvents({ events = [], selectedEventId, onSelect, locale, getStatusLabel, getBanner }) {
  const others = events.filter((event) => event.id !== selectedEventId)
  if (!others.length) return null

  return (
    <section className="pp-upcoming" aria-labelledby="pp-upcoming-title">
      <div className="pp-upcoming__head">
        <h2 id="pp-upcoming-title">Outros eventos</h2>
        <p>Veja também os próximos eventos com inscrições pela mesma organização.</p>
      </div>

      <div className="pp-upcoming__grid">
        {others.map((event) => {
          const block = formatDateBlock(event.startsAt, locale)
          const where = formatShortLocation(event)

          return (
            <button key={event.id} type="button" className="pp-event-card" onClick={() => onSelect(event.id)}>
              <span className="pp-event-card__media">
                {getBanner && getBanner(event) ? (
                  <img src={getBanner(event)} alt="" loading="lazy" />
                ) : null}
                {block ? (
                  <span className="pp-event-card__date" aria-hidden="true">
                    <strong>{block.day}</strong>
                    <small>{block.month}</small>
                  </span>
                ) : null}
              </span>
              <span className="pp-event-card__body">
                <strong>{event.name}</strong>
                <span>{formatFriendlyRange(event.startsAt, event.endsAt, locale)}</span>
                {where ? <span className="pp-event-card__where">{where}</span> : null}
                <span className={`pp-event-card__action ${event.status === 'cancelled' ? 'is-cancelled' : ''}`}>
                  {event.status === 'cancelled' ? getStatusLabel(event.status) : 'Ver evento'}
                  <PublicIcon name="arrow" />
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
