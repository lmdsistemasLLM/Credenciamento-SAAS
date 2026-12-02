import React from 'react'
import { Button, Card, Input, Select, Tabs, Upload } from '../ui'

const DISPLAY_ITEMS = [
  { value: 'none', label: 'Nenhum' },
  { value: 'ads', label: 'Publicidade' },
  { value: 'sponsors', label: 'Patrocinadores' },
  { value: 'both', label: 'Publicidade + patrocinadores' }
]

const AD_LAYOUT_OPTIONS = [
  { value: 'sidebar_single', label: 'Banner lateral unico' },
  { value: 'sidebar_multiple', label: 'Varios anuncios' }
]

const POSITION_OPTIONS = [
  { value: 'left', label: 'Lateral esquerda' },
  { value: 'right', label: 'Lateral direita' }
]

const BOOLEAN_OPTIONS = [
  { value: 'true', label: 'Sim' },
  { value: 'false', label: 'Nao' }
]
const DEFAULT_SIDEBAR_WIDTH = 260
const DEFAULT_SIDEBAR_HEIGHT = 450
const ALLOWED_SIDEBAR_WIDTHS = [180, 220, 260, 300, 340, 380]
const ALLOWED_SIDEBAR_HEIGHTS = [250, 350, 450, 550, 650, 800]
const SIDEBAR_WIDTH_OPTIONS = [
  { value: '180', label: '180 px - Estreito' },
  { value: '220', label: '220 px - Compacto' },
  { value: '260', label: '260 px - Padrao' },
  { value: '300', label: '300 px - Largo' },
  { value: '340', label: '340 px - Extra largo' },
  { value: '380', label: '380 px - Maximo' }
]
const SIDEBAR_HEIGHT_OPTIONS = [
  { value: '250', label: '250 px - Baixo' },
  { value: '350', label: '350 px - Compacto' },
  { value: '450', label: '450 px - Padrao' },
  { value: '550', label: '550 px - Alto' },
  { value: '650', label: '650 px - Extra alto' },
  { value: '800', label: '800 px - Pagina inteira' }
]
const IMAGE_FIT_OPTIONS = [
  { value: 'cover', label: 'Preencher area' },
  { value: 'contain', label: 'Exibir imagem completa' }
]

function createItemId(prefix = 'promo') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function createDefaultState() {
  return {
    displayType: 'none',
    adLayout: 'sidebar_single',
    sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
    sidebarHeight: DEFAULT_SIDEBAR_HEIGHT,
    sidebarPosition: 'right',
    sponsorPosition: 'left',
    ads: [],
    sponsors: []
  }
}

function normalizeSidebarDimension(value, allowedValues, fallbackValue) {
  const numericValue = Number(value)
  return Number.isFinite(numericValue) && allowedValues.includes(numericValue)
    ? numericValue
    : fallbackValue
}

function normalizeSidebarPosition(value) {
  return value === 'left' ? 'left' : 'right'
}

function normalizeItems(items = [], prefix = 'promo') {
  if (!Array.isArray(items)) {
    return []
  }

  return items
    .filter(Boolean)
    .map((item, index) => ({
      ...item,
      id: item?.id || createItemId(prefix),
      active: item?.active !== false,
      sortOrder: Number.isFinite(Number(item?.sortOrder)) ? Number(item.sortOrder) : index
    }))
    .sort((left, right) => left.sortOrder - right.sortOrder)
}

function normalizePromotional(promotional) {
  const defaults = createDefaultState()
  const nextPromotional = {
    ...defaults,
    ...(promotional || {})
  }

  delete nextPromotional.position

  const sidebarPosition = normalizeSidebarPosition(
    promotional?.sidebarPosition || promotional?.position
  )
  const sponsorPosition = normalizeSidebarPosition(
    promotional?.sponsorPosition || (sidebarPosition === 'left' ? 'right' : 'left')
  )

  return {
    ...nextPromotional,
    sidebarWidth: normalizeSidebarDimension(
      promotional?.sidebarWidth,
      ALLOWED_SIDEBAR_WIDTHS,
      defaults.sidebarWidth
    ),
    sidebarHeight: normalizeSidebarDimension(
      promotional?.sidebarHeight,
      ALLOWED_SIDEBAR_HEIGHTS,
      defaults.sidebarHeight
    ),
    sidebarPosition,
    sponsorPosition: sponsorPosition === sidebarPosition && nextPromotional.displayType === 'both'
      ? (sidebarPosition === 'left' ? 'right' : 'left')
      : sponsorPosition,
    ads: normalizeItems(promotional?.ads, 'ad'),
    sponsors: normalizeItems(promotional?.sponsors, 'sponsor')
  }
}

function createEmptyAd() {
  return {
    id: createItemId('ad'),
    imageUrl: '',
    imageFit: 'cover',
    title: '',
    targetUrl: '',
    altText: '',
    openInNewTab: true,
    active: true,
    sortOrder: 0,
    startsAt: '',
    endsAt: ''
  }
}

function createEmptySponsor() {
  return {
    id: createItemId('sponsor'),
    name: '',
    logoUrl: '',
    targetUrl: '',
    tier: '',
    active: true,
    sortOrder: 0
  }
}

function reorderItems(items, fromIndex, toIndex) {
  if (toIndex < 0 || toIndex >= items.length) {
    return items
  }

  const nextItems = [...items]
  const [movedItem] = nextItems.splice(fromIndex, 1)
  nextItems.splice(toIndex, 0, movedItem)

  return nextItems.map((item, index) => ({
    ...item,
    sortOrder: index
  }))
}

function toSelectValue(value) {
  return value === false ? 'false' : 'true'
}

function PublicityEmptyState({ title, description, action }) {
  return (
    <div className="cred-promotional-empty">
      <strong>{title}</strong>
      <span>{description}</span>
      {action}
    </div>
  )
}

export default function PromotionalSettingsCard({ promotional, errors = {}, onChange }) {
  const value = normalizePromotional(promotional)

  function commit(nextPartial) {
    onChange?.({
      ...value,
      ...nextPartial
    })
  }

  function commitAds(nextAds) {
    commit({
      ads: nextAds.map((item, index) => ({
        ...item,
        sortOrder: index
      }))
    })
  }

  function commitSponsors(nextSponsors) {
    commit({
      sponsors: nextSponsors.map((item, index) => ({
        ...item,
        sortOrder: index
      }))
    })
  }

  function updateAd(index, nextPartial) {
    commitAds(value.ads.map((item, itemIndex) => (
      itemIndex === index
        ? { ...item, ...nextPartial }
        : item
    )))
  }

  function updateSponsor(index, nextPartial) {
    commitSponsors(value.sponsors.map((item, itemIndex) => (
      itemIndex === index
        ? { ...item, ...nextPartial }
        : item
    )))
  }

  function setDisplayType(displayType) {
    if (displayType === 'both') {
      const sidebarPosition = normalizeSidebarPosition(value.sidebarPosition)
      commit({
        displayType,
        sidebarPosition,
        sponsorPosition: sidebarPosition === 'left' ? 'right' : 'left'
      })
      return
    }

    commit({ displayType })
  }

  function setCombinedSides(adSide) {
    const sidebarPosition = adSide === 'left' ? 'left' : 'right'
    commit({
      displayType: 'both',
      sidebarPosition,
      sponsorPosition: sidebarPosition === 'left' ? 'right' : 'left'
    })
  }

  return (
    <Card className="cred-section-card">
      <div className="cred-section-head">
        <div>
          <span className="cred-section-kicker">Promocional</span>
          <h2 className="cred-section-title">Publicidade e patrocinadores</h2>
        </div>
        <p className="cred-section-description">
          Defina se este evento exibira anuncios, patrocinadores ou os dois juntos na pagina publica.
        </p>
      </div>

      <div className="cred-card-stack">
        <div className="cred-card-block">
          <div className="cred-card-block__head">
            <strong>Tipo de exibicao</strong>
            <span>Escolha a estrategia visual deste evento. A configuracao fica isolada por evento e muda a previa em tempo real.</span>
          </div>

          <Tabs
            className="cred-promotional-tabs"
            items={DISPLAY_ITEMS}
            value={value.displayType}
            onChange={setDisplayType}
          />

          <div className="cred-promotional-summary">
            {value.displayType === 'none' ? 'Nenhum bloco promocional sera exibido.' : null}
            {value.displayType === 'ads' ? `Publicidade lateral ativa com ${value.ads.length || 0} anuncio(s) configurado(s).` : null}
            {value.displayType === 'sponsors' ? `${value.sponsors.length || 0} patrocinador(es) configurado(s) para este evento.` : null}
            {value.displayType === 'both' ? `${value.ads.length || 0} anuncio(s) e ${value.sponsors.length || 0} patrocinador(es) configurados para este evento.` : null}
          </div>

          {value.displayType === 'both' ? (
            <div className="cred-promotional-side-picker">
              <div className="cred-card-block__head">
                <strong>Distribuição na página</strong>
                <span>Escolha de que lado ficam os anúncios. Os patrocinadores ocupam automaticamente o lado oposto.</span>
              </div>

              <div className="cred-promotional-side-picker__options">
                <button
                  type="button"
                  className={value.sidebarPosition === 'left' ? 'is-selected' : ''}
                  onClick={() => setCombinedSides('left')}
                >
                  <span>Esquerda</span>
                  <strong>Publicidade</strong>
                  <i>↔</i>
                  <strong>Patrocinadores</strong>
                  <span>Direita</span>
                </button>

                <button
                  type="button"
                  className={value.sidebarPosition === 'right' ? 'is-selected' : ''}
                  onClick={() => setCombinedSides('right')}
                >
                  <span>Esquerda</span>
                  <strong>Patrocinadores</strong>
                  <i>↔</i>
                  <strong>Publicidade</strong>
                  <span>Direita</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {['ads', 'both'].includes(value.displayType) ? (
          <>
            <div className="cred-card-divider" />

            <div className="cred-card-block">
              <div className="cred-card-block__head">
                <strong>Publicidade</strong>
                <span>Escolha entre um banner lateral unico ou uma coluna com varios anuncios ordenados.</span>
              </div>

              <div className="cred-promotional-grid">
                <label className="cred-select-field">
                  <span>Formato</span>
                  <Select
                    value={value.adLayout}
                    onChange={(nextValue) => commit({ adLayout: nextValue })}
                    options={AD_LAYOUT_OPTIONS}
                    placeholder=""
                  />
                </label>

                {value.displayType !== 'both' ? (
                  <label className="cred-select-field">
                    <span>Posicao</span>
                    <Select
                      value={value.sidebarPosition}
                      onChange={(nextValue) => commit({ sidebarPosition: nextValue })}
                      options={POSITION_OPTIONS}
                      placeholder=""
                    />
                  </label>
                ) : (
                  <div className="cred-promotional-position-readonly">
                    <span>Lado da publicidade</span>
                    <strong>{value.sidebarPosition === 'left' ? 'Lateral esquerda' : 'Lateral direita'}</strong>
                  </div>
                )}
              </div>

              <div className="cred-promotional-grid">
                <label className="cred-select-field">
                  <span>Largura do banner</span>
                  <Select
                    value={String(value.sidebarWidth || DEFAULT_SIDEBAR_WIDTH)}
                    onChange={(nextValue) => commit({ sidebarWidth: nextValue })}
                    options={SIDEBAR_WIDTH_OPTIONS}
                    placeholder=""
                  />
                </label>

                <label className="cred-select-field">
                  <span>Altura do banner</span>
                  <Select
                    value={String(value.sidebarHeight || DEFAULT_SIDEBAR_HEIGHT)}
                    onChange={(nextValue) => commit({ sidebarHeight: nextValue })}
                    options={SIDEBAR_HEIGHT_OPTIONS}
                    placeholder=""
                  />
                </label>
              </div>

              {errors.promotional ? <span className="cred-field-error">{errors.promotional}</span> : null}

              {value.displayType === 'both' ? (
                <div className="cred-promotional-position-readonly is-sponsor">
                  <span>Lado dos patrocinadores</span>
                  <strong>{value.sponsorPosition === 'left' ? 'Lateral esquerda' : 'Lateral direita'}</strong>
                </div>
              ) : null}

              <div className="cred-promotional-toolbar">
                <strong>{value.adLayout === 'sidebar_single' ? 'Banner lateral' : 'Anuncios da lateral'}</strong>
                <Button variant="secondary" size="sm" onClick={() => commitAds([...value.ads, createEmptyAd()])}>
                  + Adicionar anuncio
                </Button>
              </div>

              {value.ads.length ? (
                <div className="cred-promotional-list">
                  {value.ads.map((ad, index) => (
                    <div key={ad.id} className="cred-promotional-item">
                      <div className="cred-promotional-item__head">
                        <div>
                          <strong>{ad.title?.trim() || `Anuncio ${index + 1}`}</strong>
                          <span>{value.adLayout === 'sidebar_single' ? 'Banner de destaque lateral' : 'Card promocional para a lateral da pagina.'}</span>
                        </div>

                        <div className="cred-promotional-item__actions">
                          <Button variant="secondary" size="sm" onClick={() => commitAds(reorderItems(value.ads, index, index - 1))} disabled={index === 0}>
                            Subir
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => commitAds(reorderItems(value.ads, index, index + 1))} disabled={index === value.ads.length - 1}>
                            Descer
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => commitAds(value.ads.filter((_, itemIndex) => itemIndex !== index))}>
                            Remover
                          </Button>
                        </div>
                      </div>

                      <div className="cred-promotional-item__body">
                        <Upload
                          label="Imagem do anuncio"
                          description="Use uma arte vertical ou quadrada que continue legivel ao lado do formulario."
                          value={ad.imageUrl || ''}
                          onChange={(nextValue) => updateAd(index, { imageUrl: nextValue })}
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          helperText="Voce pode usar upload local ou URL."
                          buttonText="Selecionar imagem"
                        />

                        <div className="cred-promotional-grid">
                          <label className="cred-select-field">
                            <span>Ajuste da imagem</span>
                            <Select
                              value={ad.imageFit === 'contain' ? 'contain' : 'cover'}
                              onChange={(nextValue) => updateAd(index, { imageFit: nextValue })}
                              options={IMAGE_FIT_OPTIONS}
                              placeholder=""
                            />
                          </label>
                          <Input
                            label="Titulo"
                            value={ad.title || ''}
                            onChange={(event) => updateAd(index, { title: event.target.value })}
                            placeholder="Ex.: Patrocinio master"
                          />
                          <Input
                            label="Texto alternativo"
                            value={ad.altText || ''}
                            onChange={(event) => updateAd(index, { altText: event.target.value })}
                            placeholder="Descricao breve do anuncio"
                          />
                          <Input
                            label="Link de destino"
                            value={ad.targetUrl || ''}
                            onChange={(event) => updateAd(index, { targetUrl: event.target.value })}
                            placeholder="https://empresa.com/campanha"
                          />
                          <label className="cred-select-field">
                            <span>Abrir em nova aba</span>
                            <Select
                              value={toSelectValue(ad.openInNewTab)}
                              onChange={(nextValue) => updateAd(index, { openInNewTab: nextValue === 'true' })}
                              options={BOOLEAN_OPTIONS}
                              placeholder=""
                            />
                          </label>
                          <label className="cred-select-field">
                            <span>Ativo</span>
                            <Select
                              value={toSelectValue(ad.active)}
                              onChange={(nextValue) => updateAd(index, { active: nextValue === 'true' })}
                              options={BOOLEAN_OPTIONS}
                              placeholder=""
                            />
                          </label>
                          <Input
                            label="Periodo inicial"
                            type="datetime-local"
                            value={ad.startsAt || ''}
                            onChange={(event) => updateAd(index, { startsAt: event.target.value })}
                          />
                          <Input
                            label="Periodo final"
                            type="datetime-local"
                            value={ad.endsAt || ''}
                            onChange={(event) => updateAd(index, { endsAt: event.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <PublicityEmptyState
                  title="Nenhum anuncio configurado"
                  description="Adicione um banner ou varios anuncios para ocupar a lateral da pagina publica deste evento."
                  action={<Button variant="secondary" size="sm" onClick={() => commitAds([createEmptyAd()])}>Criar primeiro anuncio</Button>}
                />
              )}
            </div>
          </>
        ) : null}

        {['sponsors', 'both'].includes(value.displayType) ? (
          <>
            <div className="cred-card-divider" />

            <div className="cred-card-block">
              <div className="cred-card-block__head">
                <strong>Patrocinadores</strong>
                <span>Cadastre quantos patrocinadores forem necessarios e organize a ordem que deve aparecer na pagina publica.</span>
              </div>

              {errors.promotional ? <span className="cred-field-error">{errors.promotional}</span> : null}

              <div className="cred-promotional-toolbar">
                <strong>Lista de patrocinadores</strong>
                <Button variant="secondary" size="sm" onClick={() => commitSponsors([...value.sponsors, createEmptySponsor()])}>
                  + Adicionar patrocinador
                </Button>
              </div>

              {value.sponsors.length ? (
                <div className="cred-promotional-list">
                  {value.sponsors.map((sponsor, index) => (
                    <div key={sponsor.id} className="cred-promotional-item">
                      <div className="cred-promotional-item__head">
                        <div>
                          <strong>{sponsor.name?.trim() || `Patrocinador ${index + 1}`}</strong>
                          <span>Logo e link que serao exibidos na secao de patrocinadores do evento.</span>
                        </div>

                        <div className="cred-promotional-item__actions">
                          <Button variant="secondary" size="sm" onClick={() => commitSponsors(reorderItems(value.sponsors, index, index - 1))} disabled={index === 0}>
                            Subir
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => commitSponsors(reorderItems(value.sponsors, index, index + 1))} disabled={index === value.sponsors.length - 1}>
                            Descer
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => commitSponsors(value.sponsors.filter((_, itemIndex) => itemIndex !== index))}>
                            Remover
                          </Button>
                        </div>
                      </div>

                      <div className="cred-promotional-item__body">
                        <Upload
                          label="Logo"
                          description="Prefira logos com fundo transparente para manter a composicao leve."
                          value={sponsor.logoUrl || ''}
                          onChange={(nextValue) => updateSponsor(index, { logoUrl: nextValue })}
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          helperText="Upload local e URL continuam disponiveis."
                          buttonText="Selecionar logo"
                        />

                        <div className="cred-promotional-grid">
                          <Input
                            label="Nome"
                            value={sponsor.name || ''}
                            onChange={(event) => updateSponsor(index, { name: event.target.value })}
                            placeholder="Ex.: Patrocinador Ouro"
                          />
                          <Input
                            label="Categoria"
                            value={sponsor.tier || ''}
                            onChange={(event) => updateSponsor(index, { tier: event.target.value })}
                            placeholder="Ex.: Ouro, Prata ou Apoio"
                          />
                          <Input
                            label="Site ou link"
                            value={sponsor.targetUrl || ''}
                            onChange={(event) => updateSponsor(index, { targetUrl: event.target.value })}
                            placeholder="https://empresa.com"
                          />
                          <label className="cred-select-field">
                            <span>Ativo</span>
                            <Select
                              value={toSelectValue(sponsor.active)}
                              onChange={(nextValue) => updateSponsor(index, { active: nextValue === 'true' })}
                              options={BOOLEAN_OPTIONS}
                              placeholder=""
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <PublicityEmptyState
                  title="Nenhum patrocinador configurado"
                  description="Adicione logos, links e categorias para exibir a grade de patrocinadores deste evento."
                  action={<Button variant="secondary" size="sm" onClick={() => commitSponsors([createEmptySponsor()])}>Criar primeiro patrocinador</Button>}
                />
              )}
            </div>
          </>
        ) : null}
      </div>
    </Card>
  )
}
