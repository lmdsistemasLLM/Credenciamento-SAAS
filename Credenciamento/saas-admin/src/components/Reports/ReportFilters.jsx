import React from 'react'
import { Button, Input, Select } from '../ui'

export default function ReportFilters({ value, onChange, onApply, loading }) {
  const safeValue = value && typeof value === 'object' ? value : {}
  const update = (key, nextValue) => onChange?.({ ...safeValue, [key]: nextValue ?? '' })
  return (
    <details className="reports-card reports-filters" open>
      <summary><span>Filtros do relatorio</span><small>Os filtros sao processados no servidor.</small></summary>
      <div className="reports-filter-grid">
        <Input label="Buscar participante" value={safeValue.search ?? ''} onChange={(event) => update('search', event.target.value)} placeholder="Nome, CPF/CNPJ, telefone, e-mail ou empresa" />
        <label className="reports-field-label"><span>Status da inscricao</span><Select value={safeValue.registrationStatus ?? ''} onChange={(next) => update('registrationStatus', next)} options={[{ value: 'pending', label: 'Pendente' }, { value: 'approved', label: 'Aprovada' }, { value: 'cancelled', label: 'Cancelada' }]} placeholder="Todos" /></label>
        <label className="reports-field-label"><span>Status do check-in</span><Select value={safeValue.checkinStatus ?? 'all'} onChange={(next) => update('checkinStatus', next)} options={[{ value: 'all', label: 'Todos' }, { value: 'checked_in', label: 'Com check-in' }, { value: 'not_checked_in', label: 'Sem check-in' }]} placeholder="" /></label>
        <Input type="datetime-local" label="Inscritos a partir de" value={safeValue.registeredFrom ?? ''} onChange={(event) => update('registeredFrom', event.target.value)} />
        <Input type="datetime-local" label="Inscritos ate" value={safeValue.registeredTo ?? ''} onChange={(event) => update('registeredTo', event.target.value)} />
        <label className="reports-field-label"><span>Ordenar por</span><Select value={safeValue.sortBy ?? 'registeredAt'} onChange={(next) => update('sortBy', next)} options={[{ value: 'registeredAt', label: 'Data da inscricao' }, { value: 'name', label: 'Nome' }, { value: 'email', label: 'E-mail' }, { value: 'status', label: 'Status' }]} placeholder="" /></label>
        <label className="reports-field-label"><span>Ordem</span><Select value={safeValue.sortOrder ?? 'desc'} onChange={(next) => update('sortOrder', next)} options={[{ value: 'asc', label: 'Crescente' }, { value: 'desc', label: 'Decrescente' }]} placeholder="" /></label>
      </div>
      <Button onClick={onApply} disabled={Boolean(loading)}>Aplicar filtros</Button>
    </details>
  )
}
