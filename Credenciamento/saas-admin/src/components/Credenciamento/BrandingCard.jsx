import React from 'react'
import { Card, ColorPicker, Input, Textarea, Upload } from '../ui'

const BRAND_COLORS = [
  { key: 'primaryColor', label: 'Cor primária', description: 'Principal CTA e destaques principais.' },
  { key: 'secondaryColor', label: 'Cor secundária', description: 'Apoio visual para cards e tags.' },
  { key: 'accentColor', label: 'Cor de destaque', description: 'Bordas, badges e microdestaques.' },
  { key: 'menuColor', label: 'Cor do menu', description: 'Cabeçalho e navegação da página pública.' },
  { key: 'buttonColor', label: 'Cor dos botões', description: 'Tom principal do botão de inscrição.' }
]

export default function BrandingCard({ values, errors, onFieldChange, onBrandingChange }) {
  const branding = values.brandingSettings || {}

  return (
    <Card className="cred-section-card">
      <div className="cred-section-head">
        <div>
          <span className="cred-section-kicker">Identidade visual</span>
          <h2 className="cred-section-title">Marca da plataforma</h2>
        </div>
        <p className="cred-section-description">
          A identidade do tenant continua centralizada aqui, refletindo o ThemeProvider e toda a experiência pública.
        </p>
      </div>

      <div className="cred-form-grid">
        <Input
          label="Nome da empresa"
          value={branding.companyName || ''}
          onChange={(event) => onBrandingChange('companyName', event.target.value)}
          placeholder="Ex.: Credenciamento LMD"
        />

        <Input
          label="Tagline"
          value={branding.tagline || ''}
          onChange={(event) => onBrandingChange('tagline', event.target.value)}
          placeholder="Uma frase curta para apresentar a marca"
        />

        <div className="cred-upload-grid">
          <div className="cred-upload-field">
            <Upload
              label="Logo"
              description="Usada no cabeçalho e em blocos institucionais."
              value={values.logoUrl || ''}
              onChange={(nextValue) => onFieldChange('logoUrl', nextValue)}
              accept="image/png,image/svg+xml,image/webp"
              helperText="PNG ou SVG recomendado."
              buttonText="Selecionar logo"
            />
            {errors.logoUrl ? <span className="cred-field-error">{errors.logoUrl}</span> : null}
          </div>

          <div className="cred-upload-field">
            <Upload
              label="Favicon"
              description="Exibido na aba do navegador e nos favoritos."
              value={values.faviconUrl || ''}
              onChange={(nextValue) => onFieldChange('faviconUrl', nextValue)}
              accept="image/png,image/svg+xml,image/x-icon,image/vnd.microsoft.icon"
              helperText="PNG, SVG ou ICO recomendado."
              buttonText="Selecionar favicon"
              maxSizeMb={1}
            />
            {errors.faviconUrl ? <span className="cred-field-error">{errors.faviconUrl}</span> : null}
          </div>
        </div>

        <Textarea
          label="Texto do rodapé"
          value={values.footerText || ''}
          onChange={(event) => onFieldChange('footerText', event.target.value)}
          rows={3}
          placeholder="Mensagem institucional exibida no rodapé da página pública"
        />
      </div>

      <div className="cred-color-grid">
        {BRAND_COLORS.map((color) => (
          <ColorPicker
            key={color.key}
            label={color.label}
            description={color.description}
            value={branding[color.key]}
            onChange={(nextValue) => onBrandingChange(color.key, nextValue)}
          />
        ))}
      </div>
    </Card>
  )
}
