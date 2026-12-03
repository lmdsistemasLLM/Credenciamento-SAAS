import React from 'react'
import { Card } from '../ui'
import Preview from './FormBuilder/Preview'
import { sanitizeAssetUrl } from '../../utils/assetUrl'
import {
  BrandBar,
  EventCover,
  EventDetails,
  EventIntro
} from '../../../../shared/publicPage/publicLayout'
import { formatFriendlyRange, formatShortLocation } from '../../../../shared/publicPage/publicFormat'
import '../../../../shared/publicPage/publicLayout.css'

const DEFAULT_PROMOTIONAL_WIDTH = 260
const DEFAULT_PROMOTIONAL_HEIGHT = 450
const ALLOWED_PROMOTIONAL_WIDTHS = [180, 220, 260, 300, 340, 380]
const ALLOWED_PROMOTIONAL_HEIGHTS = [250, 350, 450, 550, 650, 800]

function resolvePreviewLayout(publicPage) {
  const aliases = {
    classic: 'classic',
    'full-banner': 'full-banner',
    full_banner: 'full-banner',
    full: 'full-banner',
    corporate: 'corporate',
    corporativo: 'corporate'
  }

  for (const value of [publicPage?.publicPageLayout, publicPage?.heroLayout, publicPage?.layoutVariant]) {
    const normalized = aliases[String(value || '').trim().toLowerCase()]
    if (normalized) return normalized
  }

  return 'classic'
}

function buildPreviewInformationSections(event, companyName) {
  const contact = event?.contact && typeof event.contact === 'object'
    ? event.contact
    : event?.contactJson && typeof event.contactJson === 'object'
      ? event.contactJson
      : {}
  const address = event?.address && typeof event.address === 'object'
    ? event.address
    : event?.addressJson && typeof event.addressJson === 'object'
      ? event.addressJson
      : {}
  const formatDate = (value) => {
    if (!value || Number.isNaN(new Date(value).getTime())) return ''
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(value))
  }
  const schedule = [
    ['Início', formatDate(event?.startsAt)],
    ['Até', formatDate(event?.endsAt)]
  ].filter(([, value]) => value)
  const location = event?.eventMode === 'online'
    ? [event?.onlineUrl].filter(Boolean)
    : [
        [address.street || event?.addressLine, address.number || event?.addressNumber].filter(Boolean).join(', '),
        [address.district || event?.district, [address.city || event?.city, address.state || event?.state].filter(Boolean).join(' / ')].filter(Boolean).join(' - ')
      ].filter(Boolean)
  const organization = [companyName, contact.responsible]
    .map((value) => String(value || '').trim())
    .filter((value, index, values) => value && values.indexOf(value) === index)
  const contacts = [contact.phone, contact.whatsapp, contact.email]
    .map((value) => String(value || '').trim())
    .filter((value, index, values) => value && values.indexOf(value) === index)
  const asValues = (list) => list.map((value) => ({ value }))

  return [
    schedule.length ? { key: 'schedule', icon: 'calendar', label: 'Data e horário', values: schedule.map(([label, value]) => ({ label, value })) } : null,
    location.length ? { key: 'location', icon: 'location', label: event?.eventMode === 'online' ? 'Acesso ao evento' : 'Local do evento', values: asValues(location) } : null,
    organization.length ? { key: 'organization', icon: 'organization', label: 'Organização', values: asValues(organization) } : null,
    contacts.length ? { key: 'contact', icon: 'contact', label: 'Contato da organização', values: asValues(contacts) } : null
  ].filter(Boolean)
}

function normalizeHex(value, fallback) {
  if (!value) return fallback
  const prefixed = value.startsWith('#') ? value : `#${value}`
  return /^#[0-9a-f]{6}$/i.test(prefixed) ? prefixed.toLowerCase() : fallback
}

function buildPreviewBackgroundStyle(publicPage) {
  const backgroundType = publicPage.backgroundType || 'gradient'
  const backgroundColor = normalizeHex(publicPage.backgroundColor, '#edf3ff')
  const backgroundGradientFrom = normalizeHex(publicPage.backgroundGradientFrom, '#edf3ff')
  const backgroundGradientTo = normalizeHex(publicPage.backgroundGradientTo, '#e5edf9')
  const backgroundImageUrl = sanitizeAssetUrl(publicPage.backgroundImageUrl)

  if (backgroundType === 'color') {
    return {
      background: backgroundColor
    }
  }

  if (backgroundType === 'image' && backgroundImageUrl) {
    return {
      backgroundImage: `linear-gradient(135deg, rgba(15, 23, 42, 0.22), rgba(15, 23, 42, 0.08)), url(${backgroundImageUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center'
    }
  }

  return {
    background: `linear-gradient(180deg, ${backgroundGradientFrom} 0%, ${backgroundGradientTo} 100%)`
  }
}

function sortPromotionalItems(items = []) {
  return [...items].sort((left, right) => {
    const leftOrder = Number.isFinite(Number(left?.sortOrder)) ? Number(left.sortOrder) : 0
    const rightOrder = Number.isFinite(Number(right?.sortOrder)) ? Number(right.sortOrder) : 0
    return leftOrder - rightOrder
  })
}

function normalizePromotionalDimension(value, allowedValues, fallbackValue) {
  const numericValue = Number(value)
  return Number.isFinite(numericValue) && allowedValues.includes(numericValue)
    ? numericValue
    : fallbackValue
}

function normalizePromotionalPosition(value) {
  return value === 'left' ? 'left' : 'right'
}

function resolveLegacyPromotional(publicPage) {
  const legacySponsor = publicPage?.sponsors || {}
  const imageUrl = sanitizeAssetUrl(legacySponsor.imageUrl)

  if (!legacySponsor.enabled || !imageUrl) {
    return null
  }

  return {
    displayType: 'sponsors',
    adLayout: 'sidebar_single',
    sidebarWidth: DEFAULT_PROMOTIONAL_WIDTH,
    sidebarHeight: DEFAULT_PROMOTIONAL_HEIGHT,
    sidebarPosition: legacySponsor.position === 'left' ? 'left' : 'right',
    ads: [],
    sponsors: [
      {
        id: 'legacy-sponsor',
        name: legacySponsor.altText || 'Patrocinador oficial',
        logoUrl: imageUrl,
        targetUrl: legacySponsor.linkUrl || '',
        tier: '',
        active: true,
        sortOrder: 0
      }
    ]
  }
}

function resolvePromotionalSettings(publicPage, promotional) {
  const legacyPromotional = resolveLegacyPromotional(publicPage)

  if (!promotional || typeof promotional !== 'object' || Array.isArray(promotional)) {
    return legacyPromotional || {
      displayType: 'none',
      adLayout: 'sidebar_single',
      sidebarWidth: DEFAULT_PROMOTIONAL_WIDTH,
      sidebarHeight: DEFAULT_PROMOTIONAL_HEIGHT,
      sidebarPosition: 'right',
      ads: [],
      sponsors: []
    }
  }

  const ads = sortPromotionalItems(Array.isArray(promotional.ads) ? promotional.ads : [])
    .filter((ad) => ad?.active !== false)
    .map((ad) => ({
      ...ad,
      imageUrl: sanitizeAssetUrl(ad?.imageUrl || ''),
      imageFit: String(ad?.imageFit || '').trim().toLowerCase() === 'contain' ? 'contain' : 'cover'
    }))
    .filter((ad) => ad.imageUrl)

  const sponsors = sortPromotionalItems(Array.isArray(promotional.sponsors) ? promotional.sponsors : [])
    .filter((sponsor) => sponsor?.active !== false)
    .map((sponsor) => ({
      ...sponsor,
      logoUrl: sanitizeAssetUrl(sponsor?.logoUrl || '')
    }))
    .filter((sponsor) => sponsor.logoUrl)

  const displayType = promotional.displayType || (ads.length && sponsors.length ? 'both' : sponsors.length ? 'sponsors' : ads.length ? 'ads' : 'none')

  if (displayType === 'none' && legacyPromotional) {
    return legacyPromotional
  }

  const nextPromotional = {
    ...promotional
  }

  delete nextPromotional.position

  return {
    ...nextPromotional,
    displayType,
    adLayout: promotional.adLayout || 'sidebar_single',
    sidebarWidth: normalizePromotionalDimension(
      promotional.sidebarWidth,
      ALLOWED_PROMOTIONAL_WIDTHS,
      DEFAULT_PROMOTIONAL_WIDTH
    ),
    sidebarHeight: normalizePromotionalDimension(
      promotional.sidebarHeight,
      ALLOWED_PROMOTIONAL_HEIGHTS,
      DEFAULT_PROMOTIONAL_HEIGHT
    ),
    sidebarPosition: normalizePromotionalPosition(
      promotional.sidebarPosition || promotional.position
    ),
    sponsorPosition: normalizePromotionalPosition(
      promotional.sponsorPosition || (normalizePromotionalPosition(promotional.sidebarPosition || promotional.position) === 'left' ? 'right' : 'left')
    ),
    ads,
    sponsors
  }
}

function normalizeBannerFit(value) {
  return String(value || '').trim().toLowerCase() === 'contain' ? 'contain' : 'cover'
}

function normalizeBannerPosition(value, axis = 'x') {
  const normalizedValue = String(value || '').trim().toLowerCase()

  if (axis === 'y') {
    if (['top', 'topo'].includes(normalizedValue)) return 'top'
    if (['bottom', 'base'].includes(normalizedValue)) return 'bottom'
    return 'center'
  }

  if (['left', 'esquerda'].includes(normalizedValue)) return 'left'
  if (['right', 'direita'].includes(normalizedValue)) return 'right'
  return 'center'
}

function PromotionalSidebarPreview({ promotional }) {
  const activeAds = promotional.adLayout === 'sidebar_single'
    ? promotional.ads.slice(0, 1)
    : promotional.ads

  if (!activeAds.length) return null

  return (
    <aside
      className="cred-public-preview__promo-column"
      style={{
        '--cred-promo-width': `${promotional.sidebarWidth}px`,
        '--cred-promo-height': `${promotional.sidebarHeight}px`
      }}
    >
      <span className="cred-public-preview__promo-kicker">Publicidade</span>
      <div className="cred-public-preview__promo-list">
        {activeAds.map((ad, index) => {
          const content = (
            <>
              <div className="cred-public-preview__promo-frame">
                <img
                  src={ad.imageUrl}
                  alt={ad.altText || ad.title || `Anuncio ${index + 1}`}
                  style={{ objectFit: ad.imageFit || 'cover' }}
                />
              </div>
              <div className="cred-public-preview__promo-copy">
                <strong>{ad.title || `Anuncio ${index + 1}`}</strong>
                <span>{ad.altText || 'Espaco promocional do evento'}</span>
              </div>
            </>
          )

          if (ad.targetUrl) {
            return (
              <a
                key={ad.id || `ad-${index}`}
                className="cred-public-preview__promo-card"
                href={ad.targetUrl}
                target={ad.openInNewTab === false ? '_self' : '_blank'}
                rel="noreferrer"
              >
                {content}
              </a>
            )
          }

          return (
            <div key={ad.id || `ad-${index}`} className="cred-public-preview__promo-card">
              {content}
            </div>
          )
        })}
      </div>
    </aside>
  )
}

function PromotionalSponsorsRailPreview({ promotional }) {
  const sponsors = Array.isArray(promotional?.sponsors) ? promotional.sponsors : []
  if (!sponsors.length) return null

  return (
    <aside
      className="cred-public-preview__promo-column is-sponsor-rail"
      style={{
        '--cred-promo-width': `${promotional.sidebarWidth}px`,
        '--cred-promo-height': `${promotional.sidebarHeight}px`
      }}
    >
      <span className="cred-public-preview__promo-kicker">Patrocinadores</span>
      <div className="cred-public-preview__promo-list is-sponsor-list">
        {sponsors.map((sponsor, index) => {
          const content = (
            <>
              <div className="cred-public-preview__promo-frame is-sponsor-frame">
                <img src={sponsor.logoUrl} alt={sponsor.name || `Patrocinador ${index + 1}`} />
              </div>
              <div className="cred-public-preview__promo-copy">
                <strong>{sponsor.name || `Patrocinador ${index + 1}`}</strong>
                <span>{sponsor.tier || 'Apoiando este evento'}</span>
              </div>
            </>
          )

          return sponsor.targetUrl ? (
            <a
              key={sponsor.id || `sponsor-rail-${index}`}
              className="cred-public-preview__promo-card is-sponsor-card"
              href={sponsor.targetUrl}
              target="_blank"
              rel="noreferrer"
            >
              {content}
            </a>
          ) : (
            <div key={sponsor.id || `sponsor-rail-${index}`} className="cred-public-preview__promo-card is-sponsor-card">
              {content}
            </div>
          )
        })}
      </div>
    </aside>
  )
}

function PromotionalSponsorsPreview({ sponsors }) {
  if (!sponsors.length) return null

  return (
    <section className="cred-public-preview__sponsors-section">
      <div className="cred-public-preview__section-head">
        <span className="cred-public-preview__section-kicker">Patrocinadores</span>
        <strong>Marcas que apoiam este evento</strong>
      </div>

      <div className="cred-public-preview__sponsors-grid">
        {sponsors.map((sponsor, index) => {
          const content = (
            <>
              <img src={sponsor.logoUrl} alt={sponsor.name || `Patrocinador ${index + 1}`} />
              <div className="cred-public-preview__sponsor-copy">
                <strong>{sponsor.name || `Patrocinador ${index + 1}`}</strong>
                {sponsor.tier ? <span>{sponsor.tier}</span> : null}
              </div>
            </>
          )

          if (sponsor.targetUrl) {
            return (
              <a
                key={sponsor.id || `sponsor-${index}`}
                className="cred-public-preview__sponsor-card"
                href={sponsor.targetUrl}
                target="_blank"
                rel="noreferrer"
              >
                {content}
              </a>
            )
          }

          return (
            <div key={sponsor.id || `sponsor-${index}`} className="cred-public-preview__sponsor-card">
              {content}
            </div>
          )
        })}
      </div>
    </section>
  )
}

const PREVIEW_STATUS_LABELS = {
  draft: 'Rascunho',
  active: 'Inscrições abertas',
  closed: 'Encerrado',
  cancelled: 'Cancelado'
}

export default function PreviewCard({ values, formItems, event, className = '', id }) {
  const branding = values.brandingSettings || {}
  const publicPage = values.customSettings?.publicPage || {}
  const publicPageLayout = resolvePreviewLayout(publicPage)
  const publicPageLayoutLabel = {
    classic: 'Capa com banner',
    'full-banner': 'Banner vertical',
    corporate: 'Formulário em destaque'
  }[publicPageLayout]
  const promotional = resolvePromotionalSettings(publicPage, values.customSettings?.promotional)
  const companyName = branding.companyName || ''
  const primary = normalizeHex(branding.primaryColor, '#1e6fff')
  const secondary = normalizeHex(branding.secondaryColor, '#f59e0b')
  const accent = normalizeHex(branding.accentColor, '#0ea5e9')
  const menu = normalizeHex(branding.menuColor, '#0f172a')
  const button = normalizeHex(branding.buttonColor || branding.primaryColor, '#1e6fff')
  const logoUrl = sanitizeAssetUrl(values.logoUrl)
  const bannerUrl = sanitizeAssetUrl(publicPage.bannerUrl || event?.presentationImageUrl || event?.eventImageUrl || event?.imageUrl || '')
  const bannerFit = normalizeBannerFit(publicPage.bannerImageFit)
  const bannerPositionX = normalizeBannerPosition(publicPage.bannerPositionX, 'x')
  const bannerPositionY = normalizeBannerPosition(publicPage.bannerPositionY, 'y')
  const backgroundStyle = buildPreviewBackgroundStyle(publicPage)
  const combinedMode = promotional.displayType === 'both'
  const showAdLeftRail = ['ads', 'both'].includes(promotional.displayType) && promotional.sidebarPosition === 'left' && promotional.ads.length > 0
  const showAdRightRail = ['ads', 'both'].includes(promotional.displayType) && promotional.sidebarPosition === 'right' && promotional.ads.length > 0
  const showSponsorLeftRail = combinedMode && promotional.sponsorPosition === 'left' && promotional.sponsors.length > 0
  const showSponsorRightRail = combinedMode && promotional.sponsorPosition === 'right' && promotional.sponsors.length > 0
  const showLeftRail = showAdLeftRail || showSponsorLeftRail
  const showRightRail = showAdRightRail || showSponsorRightRail
  const showSponsors = promotional.displayType === 'sponsors' && promotional.sponsors.length > 0
  const previewLayoutStyle = showLeftRail || showRightRail
    ? { '--cred-preview-rail-width': `${promotional.sidebarWidth}px` }
    : undefined
  const informationSections = buildPreviewInformationSections(event, companyName)
  const title = publicPage.eventTitle || event?.name || 'Título do evento'
  const description = publicPage.eventDescription || event?.description || ''
  const coverContent = {
    bannerUrl,
    bannerImageFit: bannerFit,
    bannerPositionX,
    bannerPositionY,
    bannerBackgroundColor: publicPage.bannerBackgroundColor || '#0b1b3f'
  }
  const cover = (variant) => (
    <EventCover content={coverContent} title={title} className={`pp-cover--${variant}`}>
      {bannerUrl || variant === 'hero' ? null : <span className="pp-cover__title">{title}</span>}
    </EventCover>
  )
  const intro = (
    <EventIntro
      status={event?.status}
      statusLabel={PREVIEW_STATUS_LABELS[event?.status] || ''}
      title={title}
      description={description}
      facts={[
        { icon: 'calendar', text: formatFriendlyRange(event?.startsAt, event?.endsAt) },
        { icon: event?.eventMode === 'online' ? 'globe' : 'pin', text: formatShortLocation(event) }
      ]}
      ctaLabel={publicPageLayout === 'classic' ? (publicPage.ctaLabel || 'Quero me inscrever') : ''}
      ctaHref="#"
    />
  )
  const formCard = (
    <section className="public-form-panel pp-form">
      <div className="pp-form__head">
        <span className="pp-kicker">Inscrição</span>
        <h2>{publicPage.formTitle || 'Complete seus dados'}</h2>
        <p>{publicPage.formDescription || 'Preencha seus dados para garantir sua inscrição.'}</p>
      </div>
      <Preview items={formItems} title="" description="" />
    </section>
  )
  const details = <EventDetails sections={informationSections} />

  return (
    <Card id={id} className={['cred-section-card', 'cred-preview-card', className].filter(Boolean).join(' ')}>
      <div className="cred-section-head cred-section-head--preview">
        <div>
          <span className="cred-section-kicker">Pré-visualização</span>
          <h2 className="cred-section-title">Página pública de inscrição</h2>
        </div>
        <span className="cred-live-badge">Atualiza na hora · {publicPageLayoutLabel}</span>
      </div>

      <div className="cred-public-preview-frame" style={backgroundStyle}>
        <div
          className={[
            'cred-public-preview-layout',
            showLeftRail ? 'has-left-rail' : '',
            showRightRail ? 'has-right-rail' : ''
          ].filter(Boolean).join(' ')}
          style={previewLayoutStyle}
        >
          {showAdLeftRail ? <PromotionalSidebarPreview promotional={{ ...promotional, displayType: 'ads', sponsors: [] }} /> : null}
          {showSponsorLeftRail ? <PromotionalSponsorsRailPreview promotional={{ ...promotional, displayType: 'sponsors', ads: [] }} /> : null}

          <div
            className={`pp pp--${publicPageLayout} pp--preview`}
            style={{
              '--public-primary': primary,
              '--public-secondary': secondary,
              '--public-accent': accent,
              '--public-menu': menu,
              '--public-button': button
            }}
          >
            <div className="pp-stack">
              <BrandBar
                logoUrl={logoUrl}
                organizationName={companyName}
                organizationTagline={branding.tagline}
                ctaLabel={event?.status === 'active' ? 'Inscrever-se' : ''}
                ctaHref="#"
              />

              <div className="pp-main">
                {publicPageLayout === 'full-banner' ? (
                  <div className="pp-split">
                    <div className="pp-split__media">{cover('tall')}</div>
                    <div className="pp-split__content">
                      {intro}
                      {formCard}
                      {details}
                    </div>
                  </div>
                ) : publicPageLayout === 'corporate' ? (
                  <div className="pp-focus">
                    <div className="pp-focus__main">
                      {intro}
                      {formCard}
                    </div>
                    <div className="pp-focus__side">
                      {cover('card')}
                      {details}
                    </div>
                  </div>
                ) : (
                  <>
                    {cover('hero')}
                    <div className="pp-hero-card">{intro}</div>
                    <div className="pp-grid">
                      {formCard}
                      {details}
                    </div>
                  </>
                )}
              </div>

              {showSponsors ? <PromotionalSponsorsPreview sponsors={promotional.sponsors} /> : null}

              <footer className="pp-footer">
                {values.footerText || `${companyName || 'Empresa'} · Inscrições online`}
              </footer>
            </div>
          </div>

          {showSponsorRightRail ? <PromotionalSponsorsRailPreview promotional={{ ...promotional, displayType: 'sponsors', ads: [] }} /> : null}
          {showAdRightRail ? <PromotionalSidebarPreview promotional={{ ...promotional, displayType: 'ads', sponsors: [] }} /> : null}
        </div>
      </div>
    </Card>
  )
}
