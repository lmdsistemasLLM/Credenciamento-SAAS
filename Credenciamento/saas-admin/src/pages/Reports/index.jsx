import React, { useEffect, useMemo, useRef, useState } from 'react'
import Layout from '../../components/Layout'
import { Button, EmptyState, Select, Skeleton, useToast } from '../../components/ui'
import ReportFieldSelector from '../../components/Reports/ReportFieldSelector'
import ReportFilters from '../../components/Reports/ReportFilters'
import ReportPreviewTable from '../../components/Reports/ReportPreviewTable'
import { authorizedJsonFetch, getAdminUser, getApiErrorMessage, isSessionExpiredResponse } from '../../services/adminSession'
import './reports-page.css'
import { useEventContext } from '../../context/EventContext'

const EMPTY_FILTERS = { search: '', registrationStatus: '', checkinStatus: 'all', registeredFrom: '', registeredTo: '', sortBy: 'registeredAt', sortOrder: 'desc' }

function normalizeFilters(value) {
  const source = value && typeof value === 'object' ? value : {}
  return Object.fromEntries(Object.entries(EMPTY_FILTERS).map(([key, fallback]) => [key, String(source[key] ?? fallback)]))
}

function toIso(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

export default function ReportsPage({ route, activeKey, navigateTo, onLogout }) {
  const { add } = useToast()
  const {
    eventsLoading,
    eventsError,
    selectedEventId: eventId,
    selectedEvent
  } = useEventContext()
  const [context, setContext] = useState(null)
  const [selected, setSelected] = useState([])
  const [filters, setFilters] = useState(() => normalizeFilters(EMPTY_FILTERS))
  const [rows, setRows] = useState([])
  const [fields, setFields] = useState([])
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 0 })
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [contextState, setContextState] = useState({ status: 'idle', message: '' })
  const previewLoaderRef = useRef(null)
  const user = getAdminUser()
  const canExport = user?.role?.slug === 'super-admin' || (user?.permissions || []).includes('inscricao.exportar')

  useEffect(() => {
    if (!eventId) { setContext(null); setRows([]); setFields([]); setSelected([]); setContextState({ status: 'idle', message: '' }); return }
    let active = true
    setLoading(true)
    setContextState({ status: 'loading', message: '' })
    authorizedJsonFetch(`/api/v1/admin/reports/events/${eventId}/context`).then(({ response, body }) => {
      if (!active || isSessionExpiredResponse(response, body)) return
      if (!response.ok) throw new Error(getApiErrorMessage(body, 'Nao foi possivel carregar os campos.'))
      const nextContext = body?.data && typeof body.data === 'object' ? body.data : {}
      const defaultFields = Array.isArray(nextContext.defaultFields) ? nextContext.defaultFields : []
      setContext({ ...nextContext, fields: Array.isArray(nextContext.fields) ? nextContext.fields : [] }); setSelected(defaultFields)
      setContextState({ status: 'loaded', message: '' })
      if (defaultFields.length) previewLoaderRef.current?.(1, defaultFields)
    }).catch((error) => {
      if (!active) return
      setContext(null); setContextState({ status: 'error', message: error.message }); add({ type: 'error', message: error.message })
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [add, eventId])

  async function loadPreview(page = 1, selectedOverride = selected) {
    const safeSelected = Array.isArray(selectedOverride) ? selectedOverride : []
    const safeFilters = normalizeFilters(filters)
    if (!eventId || !safeSelected.length) { setRows([]); setFields([]); return }
    setLoading(true)
    const params = new URLSearchParams({ page: String(Number(page) || 1), limit: '25', fields: safeSelected.join(','), checkinStatus: safeFilters.checkinStatus || 'all', sortBy: safeFilters.sortBy, sortOrder: safeFilters.sortOrder })
    if (safeFilters.search) params.set('search', safeFilters.search)
    if (safeFilters.registrationStatus) params.set('registrationStatus', safeFilters.registrationStatus)
    if (toIso(safeFilters.registeredFrom)) params.set('registeredFrom', toIso(safeFilters.registeredFrom))
    if (toIso(safeFilters.registeredTo)) params.set('registeredTo', toIso(safeFilters.registeredTo))
    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/reports/events/${eventId}/preview?${params}`)
      if (!response.ok) return add({ type: 'error', message: getApiErrorMessage(body, 'Nao foi possivel gerar a pre-visualizacao.') })
      setRows(Array.isArray(body?.data?.rows) ? body.data.rows : [])
      setFields(Array.isArray(body?.data?.fields) ? body.data.fields : [])
      setMeta(body?.meta && typeof body.meta === 'object' ? body.meta : { page: 1, total: 0, totalPages: 0 })
    } catch {
      add({ type: 'error', message: 'Nao foi possivel conectar ao servidor para gerar a pre-visualizacao.' })
    } finally { setLoading(false) }
  }
  previewLoaderRef.current = loadPreview

  async function exportCsv() {
    if (!eventId || !Array.isArray(selected) || !selected.length) return
    setExporting(true)
    const safeFilters = normalizeFilters(filters)
    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/reports/events/${eventId}/export/csv`, { method: 'POST', body: { ...safeFilters, registeredFrom: toIso(safeFilters.registeredFrom) || undefined, registeredTo: toIso(safeFilters.registeredTo) || undefined, fields: selected ?? [] } })
      if (!response.ok) return add({ type: 'error', message: getApiErrorMessage(body, 'Nao foi possivel exportar o CSV.') })
      const blob = new Blob([String(body?.data?.content ?? '')], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob); const link = document.createElement('a')
      link.href = url; link.download = String(body?.data?.filename ?? 'relatorio.csv').replace(/[\\/:*?"<>|]/g, '-') || 'relatorio.csv'; link.hidden = true
      document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 0)
      add({ type: 'success', message: `${Number(body?.data?.total || 0)} participantes exportados.` })
    } catch {
      add({ type: 'error', message: 'Nao foi possivel conectar ao servidor para exportar o CSV.' })
    } finally { setExporting(false) }
  }

  return <Layout title={route.title} breadcrumb={route.breadcrumb} activeKey={activeKey} onNavigate={navigateTo} onLogout={onLogout}>
    <section className="reports-page">
      <header className="reports-hero"><span>Dados do credenciamento</span><h1>Relatorios</h1><p>Monte relatorios personalizados utilizando as informacoes coletadas nos credenciamentos dos seus eventos.</p></header>
      <section className="reports-card reports-event-selector reports-event-selector--global">
        <div>
          <span>Evento atual</span>
          <strong>{selectedEvent?.name || 'Nenhum evento selecionado'}</strong>
        </div>
        <small>Para trocar o evento, use o seletor global no topo do sistema.</small>
      </section>
      {eventsLoading ? <Skeleton height={80} /> : null}
      {eventsError ? <EmptyState title="Eventos indisponiveis" description={eventsError} /> : null}
      {contextState.status === 'loading' ? <div className="reports-card"><Skeleton height={180} /></div> : null}
      {contextState.status === 'error' ? <EmptyState title="Relatorio indisponivel" description={contextState.message} /> : null}
      {context ? <>
        <div className="reports-summary"><span>Participantes encontrados: <strong>{meta?.total ?? 0}</strong></span><span>Colunas selecionadas: <strong>{selected?.length ?? 0}</strong></span><span>Evento: <strong>{selectedEvent?.name ?? ''}</strong></span></div>
        <ReportFieldSelector fields={context?.fields ?? []} selected={selected ?? []} onChange={(value) => setSelected(value ?? [])} />
        <ReportFilters value={filters ?? EMPTY_FILTERS} onChange={(value) => setFilters(normalizeFilters(value))} onApply={() => loadPreview(1)} loading={loading} />
        <div className="reports-export"><div><strong>Exportacao</strong><span>O CSV respeita campos, ordem e filtros aplicados.</span></div><Button onClick={exportCsv} disabled={!canExport || exporting || !selected.length}>{exporting ? 'Exportando...' : 'Exportar CSV'}</Button></div>
        <ReportPreviewTable fields={fields} rows={rows} meta={meta} loading={loading} onPageChange={loadPreview} />
      </> : null}
    </section>
  </Layout>
}
