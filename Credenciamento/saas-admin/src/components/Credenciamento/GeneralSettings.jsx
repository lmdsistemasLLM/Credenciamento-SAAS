import React from 'react'
import { Card, ColorPicker, Input, Select, Textarea, Upload } from '../ui'

const BACKGROUND_OPTIONS = [
  { value: 'gradient', label: 'Gradiente' },
  { value: 'color', label: 'Cor' },
  { value: 'image', label: 'Imagem' }
]

const BANNER_POSITION_X_OPTIONS = [
  { value: 'left', label: 'Esquerda' },
  { value: 'center', label: 'Centro' },
  { value: 'right', label: 'Direita' }
]

const BANNER_POSITION_Y_OPTIONS = [
  { value: 'top', label: 'Topo' },
  { value: 'center', label: 'Centro' },
  { value: 'bottom', label: 'Base' }
]

const BANNER_IMAGE_FIT_OPTIONS = [
  { value: 'cover', label: 'Preencher area' },
  { value: 'contain', label: 'Exibir imagem completa' }
]

const PUBLIC_PAGE_LAYOUTS = [
  {
    value: 'classic',
    title: 'Hero com Banner',
    description: 'Banner protagonista, apresentacao do evento e painel elegante antes do formulario.'
  },
  {
    value: 'full-banner',
    title: 'Banner Vertical',
    description: 'Banner lateral e formulario maior em destaque para uma experiencia de landing page.'
  },
  {
    value: 'corporate',
    title: 'Formulario em Destaque',
    description: 'Formulario dominante a esquerda e banner complementar para priorizar conversao.'
  }
]

function LayoutWireframe({ layout }) {
  return (
    <div className={`cred-layout-wireframe cred-layout-wireframe--${layout}`} aria-hidden="true">
      <span className="cred-layout-wireframe__banner" />
      <span className="cred-layout-wireframe__info" />
      <span className="cred-layout-wireframe__title" />
      <span className="cred-layout-wireframe__description" />
      <span className="cred-layout-wireframe__form" />
      <span className="cred-layout-wireframe__button" />
    </div>
  )
}

export default function GeneralSettings({ publicPage, errors, onPublicPageChange }) {
  const backgroundType = publicPage.backgroundType || 'gradient'

  return (
    <Card className="cred-section-card">
      <div className="cred-section-head">
        <div>
          <span className="cred-section-kicker">Página pública</span>
          <h2 className="cred-section-title">Página pública</h2>
        </div>
        <p className="cred-section-description">
          Configure como os participantes visualizarão seu evento antes mesmo de abrir o formulário.
        </p>
      </div>

      <div className="cred-card-stack">
        <div className="cred-card-block">
          <div className="cred-card-block__head">
            <strong>Layout da Pagina Publica</strong>
            <span>Escolha como o evento sera apresentado aos participantes. A alteracao aparece imediatamente na pre-visualizacao.</span>
          </div>

          <div className="cred-layout-options" role="radiogroup" aria-label="Layout da pagina publica">
            {PUBLIC_PAGE_LAYOUTS.map((option) => {
              const selected = (publicPage.publicPageLayout || 'classic') === option.value

              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`cred-layout-option ${selected ? 'is-selected' : ''}`}
                  onClick={() => onPublicPageChange('publicPageLayout', option.value)}
                >
                  <LayoutWireframe layout={option.value} />
                  <span className="cred-layout-option__copy">
                    <strong>{option.title}</strong>
                    <small>{option.description}</small>
                  </span>
                  <span className="cred-layout-option__indicator" aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </div>

        <div className="cred-card-divider" />

        <div className="cred-card-block">
          <div className="cred-card-block__head">
            <strong>Banner</strong>
            <span>Envie a imagem principal da página pública e ajuste o enquadramento ao lado.</span>
          </div>

          <div className="cred-banner-studio">
            <div className="cred-banner-studio__source">
              <Upload
                label="Banner do evento"
                description="Imagem principal da página pública de credenciamento."
                value={publicPage.bannerUrl || ''}
                onChange={(nextValue) => onPublicPageChange('bannerUrl', nextValue)}
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                helperText="Uma imagem horizontal ajuda a dar contexto ao evento."
                buttonText="Selecionar banner"
              />
              {errors.bannerUrl ? <span className="cred-field-error">{errors.bannerUrl}</span> : null}
            </div>

            <div className="cred-banner-studio__workspace">
              <div className="cred-banner-studio__workspace-head">
                <div>
                  <strong>Enquadramento do banner</strong>
                  <span>Ajuste como a imagem será posicionada na página pública.</span>
                </div>
              </div>

              <div className="cred-banner-studio__controls">
                <label className="cred-select-field">
                  <span>Horizontal</span>
                  <Select
                    value={publicPage.bannerPositionX || 'center'}
                    onChange={(value) => onPublicPageChange('bannerPositionX', value)}
                    options={BANNER_POSITION_X_OPTIONS}
                    placeholder=""
                  />
                </label>

                <label className="cred-select-field">
                  <span>Vertical</span>
                  <Select
                    value={publicPage.bannerPositionY || 'center'}
                    onChange={(value) => onPublicPageChange('bannerPositionY', value)}
                    options={BANNER_POSITION_Y_OPTIONS}
                    placeholder=""
                  />
                </label>

                <label className="cred-select-field">
                  <span>Ajuste</span>
                  <Select
                    value={publicPage.bannerImageFit || 'cover'}
                    onChange={(value) => onPublicPageChange('bannerImageFit', value)}
                    options={BANNER_IMAGE_FIT_OPTIONS}
                    placeholder=""
                  />
                </label>

                <ColorPicker
                  label="Fundo"
                  description="Aparece quando a imagem não ocupa toda a área."
                  value={publicPage.bannerBackgroundColor || '#071d4d'}
                  onChange={(value) => onPublicPageChange('bannerBackgroundColor', value)}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="cred-card-divider" />

        <div className="cred-card-block">
          <div className="cred-card-block__head">
            <strong>Informações do evento</strong>
            <span>Defina o texto principal que será visto pelo participante assim que abrir o link público.</span>
          </div>

          <div className="cred-form-grid cred-form-grid--compact">
            <Input
              label="Título do evento"
              value={publicPage.eventTitle || ''}
              onChange={(event) => onPublicPageChange('eventTitle', event.target.value)}
              placeholder="Ex.: Summit de Credenciamento 2026"
            />

            <Textarea
              label="Descrição do evento"
              value={publicPage.eventDescription || ''}
              onChange={(event) => onPublicPageChange('eventDescription', event.target.value)}
              rows={4}
              placeholder="Descreva em poucas linhas o que o participante vai encontrar."
            />

            <Input
              label="Texto do botão principal"
              value={publicPage.ctaLabel || ''}
              onChange={(event) => onPublicPageChange('ctaLabel', event.target.value)}
              placeholder="Quero me inscrever"
            />
          </div>
        </div>

        <div className="cred-card-divider" />

        <div className="cred-card-block">
          <div className="cred-card-block__head">
            <strong>Formulário</strong>
            <span>Organize o convite para preenchimento antes do participante iniciar a inscrição.</span>
          </div>

          <div className="cred-form-grid cred-form-grid--compact">
            <Input
              label="Título do formulário"
              value={publicPage.formTitle || ''}
              onChange={(event) => onPublicPageChange('formTitle', event.target.value)}
              placeholder="Complete seus dados"
            />

            <Textarea
              label="Texto de apoio do formulário"
              value={publicPage.formDescription || ''}
              onChange={(event) => onPublicPageChange('formDescription', event.target.value)}
              rows={3}
              placeholder="Explique o motivo da coleta ou o que acontece após o cadastro."
            />
          </div>
        </div>

        <div className="cred-card-divider" />

        <div className="cred-card-block">
          <div className="cred-card-block__head">
            <strong>Fundo da página pública</strong>
            <span>Escolha se o ambiente usará cor sólida, imagem ou gradiente para reforçar a identidade do evento.</span>
          </div>

          <label className="cred-select-field">
            <span>Tipo de fundo</span>
            <Select
              value={backgroundType}
              onChange={(value) => onPublicPageChange('backgroundType', value)}
              options={BACKGROUND_OPTIONS}
              placeholder=""
            />
          </label>

          {backgroundType === 'color' ? (
            <ColorPicker
              label="Cor de fundo"
              description="Cor base usada atrás do container principal da página pública."
              value={publicPage.backgroundColor || '#edf3ff'}
              onChange={(value) => onPublicPageChange('backgroundColor', value)}
            />
          ) : null}

          {backgroundType === 'image' ? (
            <>
              <Upload
                label="Imagem de fundo"
                description="Use uma arte ampla para compor o fundo da página pública."
                value={publicPage.backgroundImageUrl || ''}
                onChange={(nextValue) => onPublicPageChange('backgroundImageUrl', nextValue)}
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                helperText="Evite imagens muito pesadas para manter a página pública rápida."
                buttonText="Selecionar fundo"
              />
              {errors.backgroundImageUrl ? <span className="cred-field-error">{errors.backgroundImageUrl}</span> : null}
            </>
          ) : null}

          {backgroundType === 'gradient' ? (
            <div className="cred-background-colors">
              <ColorPicker
                label="Cor inicial"
                description="Tom que inicia o gradiente da página pública."
                value={publicPage.backgroundGradientFrom || '#edf3ff'}
                onChange={(value) => onPublicPageChange('backgroundGradientFrom', value)}
              />
              <ColorPicker
                label="Cor final"
                description="Tom que finaliza o gradiente da página pública."
                value={publicPage.backgroundGradientTo || '#e5edf9'}
                onChange={(value) => onPublicPageChange('backgroundGradientTo', value)}
              />
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  )
}
