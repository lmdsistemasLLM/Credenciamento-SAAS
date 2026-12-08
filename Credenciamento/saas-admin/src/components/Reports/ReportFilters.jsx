import React from 'react'
import { Input, Select } from '../ui'

export default function ReportFilters({ value, onChange, onApply, loading }) {
  const safeValue = value && typeof value === 'object' ? value : {}
  const update = (key, nextValue) => onChange?.({ ...safeValue, [key]: nextValue ?? '' })
  return (
    <section className="ap-card reports-filters">
      <div className="ap-card__head">
        <div><span className="ap-eyebrow">Filtros</span><h2>Quem entra no relatório</h2></div>
      </div>
      <form className="reports-filter-grid" onSubmit={(event) => { event.preventDefault(); onApply?.() }}>
        <Input label="Buscar participante" value={safeValue.search ?? ''} onChange={(event) => update('search', event.target.value)} placeholder="Nome, CPF, telefone, e-mail ou empresa" />
        <label className="reports-field-label"><span>Inscrição</span><Select value={safeValue.registrationStatus ?? ''} onChange={(next) => update('registrationStatus', next)} options={[{ value: 'pending', label: 'Pendente' }, { value: 'approved', label: 'Aprovada' }, { value: 'cancelled', label: 'Cancelada' }]} placeholder="Todas" /></label>
        <label className="reports-field-label"><span>Check-in</span><Select value={safeValue.checkinStatus ?? 'all'} onChange={(next) => update('checkinStatus', next)} options={[{ value: 'all', label: 'Todos' }, { value: 'checked_in', label: 'Com check-in' }, { value: 'not_checked_in', label: 'Sem check-in' }]} placeholder="" /></label>
        <div className="reports-filter-pair">
          <Input type="datetime-local" label="Inscritos a partir de" value={safeValue.registeredFrom ?? ''} onChange={(event) => update('registeredFrom', event.target.value)} />
          <Input type="datetime-local" label="Inscritos até" value={safeValue.registeredTo ?? ''} onChange={(event) => update('registeredTo', event.target.value)} />
        </div>
        <div className="reports-filter-pair">
          <label className="reports-field-label"><span>Ordenar por</span><Select value={safeValue.sortBy ?? 'registeredAt'} onChange={(next) => update('sortBy', next)} options={[{ value: 'registeredAt', label: 'Data da inscrição' }, { value: 'name', label: 'Nome' }, { value: 'email', label: 'E-mail' }, { value: 'status', label: 'Status' }]} placeholder="" /></label>
          <label className="reports-field-label"><span>Ordem</span><Select value={safeValue.sortOrder ?? 'desc'} onChange={(next) => update('sortOrder', next)} options={[{ value: 'asc', label: 'Crescente' }, { value: 'desc', label: 'Decrescente' }]} placeholder="" /></label>
        </div>
        <button type="submit" className="cp-btn cp-btn--primary" disabled={Boolean(loading)}>{loading ? 'Aplicando...' : 'Aplicar filtros'}</button>
      </form>
    </section>
  )
}
