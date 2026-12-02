import React from 'react'
import { Card, Select } from '../ui'

const LOCALE_OPTIONS = [
  { value: 'pt-BR', label: 'Português (Brasil)' },
  { value: 'en-US', label: 'English (US)' },
  { value: 'es-ES', label: 'Español' }
]

const TIMEZONE_OPTIONS = [
  { value: 'America/Araguaina', label: 'America/Araguaina' },
  { value: 'America/Sao_Paulo', label: 'America/Sao_Paulo' },
  { value: 'UTC', label: 'UTC' }
]

const DATE_FORMAT_OPTIONS = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' }
]

const TIME_FORMAT_OPTIONS = [
  { value: '24h', label: '24 horas' },
  { value: '12h', label: '12 horas' }
]

export default function AdvancedSettingsCard({ values, onFieldChange }) {
  return (
    <Card className="cred-section-card">
      <div className="cred-section-head">
        <div>
          <span className="cred-section-kicker">Configurações avançadas</span>
          <h2 className="cred-section-title">Localização e formatos</h2>
        </div>
        <p className="cred-section-description">
          Mantivemos aqui apenas o que impacta diretamente a experiência da página pública e dos dados coletados.
        </p>
      </div>

      <div className="cred-advanced-grid">
        <label className="cred-select-field">
          <span>Idioma</span>
          <Select value={values.locale || ''} onChange={(nextValue) => onFieldChange('locale', nextValue)} options={LOCALE_OPTIONS} placeholder="" />
        </label>
        <label className="cred-select-field">
          <span>Timezone</span>
          <Select value={values.timezone || ''} onChange={(nextValue) => onFieldChange('timezone', nextValue)} options={TIMEZONE_OPTIONS} placeholder="" />
        </label>
        <label className="cred-select-field">
          <span>Formato de data</span>
          <Select value={values.dateFormat || ''} onChange={(nextValue) => onFieldChange('dateFormat', nextValue)} options={DATE_FORMAT_OPTIONS} placeholder="" />
        </label>
        <label className="cred-select-field">
          <span>Formato de hora</span>
          <Select value={values.timeFormat || ''} onChange={(nextValue) => onFieldChange('timeFormat', nextValue)} options={TIME_FORMAT_OPTIONS} placeholder="" />
        </label>
      </div>
    </Card>
  )
}
