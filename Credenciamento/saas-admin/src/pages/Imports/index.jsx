import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Layout from '../../components/Layout'
import { Badge, Button, EmptyState, Select, Skeleton, Table, useToast } from '../../components/ui'
import { authorizedJsonFetch, buildApiUrl, getAdminToken, getApiErrorMessage } from '../../services/adminSession'
import './imports-page.css'
import { useEventContext } from '../../context/EventContext'

const STATUS_LABELS = { ready: 'Pronto', validation_blocked: 'Bloqueado', processing: 'Processando', completed: 'Concluido', completed_with_errors: 'Concluido com erros', failed: 'Falhou', valid: 'Valido', invalid: 'Com erro', duplicate: 'Duplicado', imported: 'Importado', updated: 'Atualizado', skipped: 'Ignorado' }
const FILTERS = [['all', 'Todos'], ['valid', 'Validos'], ['invalid', 'Com erro'], ['duplicate', 'Duplicados']]
const tone = (status) => ['ready', 'valid', 'completed', 'imported', 'updated'].includes(status) ? 'success' : ['invalid', 'failed', 'validation_blocked'].includes(status) ? 'danger' : ['duplicate', 'completed_with_errors', 'skipped'].includes(status) ? 'warning' : 'neutral'
const formatBytes = (bytes) => Number(bytes || 0) < 1024 * 1024 ? `${(Number(bytes || 0) / 1024).toFixed(1)} KB` : `${(Number(bytes || 0) / 1024 / 1024).toFixed(1)} MB`

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export default function ImportsPage({ route, activeKey, navigateTo, onLogout }) {
  const { add } = useToast()
  const {
    events,
    eventsLoading,
    eventsError,
    selectedEventId: eventId,
    selectedEvent
  } = useEventContext()
  const inputRef = useRef(null)
  const [history, setHistory] = useState([])
  const [file, setFile] = useState(null)
  const [job, setJob] = useState(null)
  const [filter, setFilter] = useState('all')
  const [duplicatePolicy, setDuplicatePolicy] = useState('ignore')
  const [loading, setLoading] = useState(true)
  const [validating, setValidating] = useState(false)
  const [executing, setExecuting] = useState(false)
  const [dragging, setDragging] = useState(false)

  const loadContext = useCallback(async () => {
    setLoading(true)
    try {
      const historyResult = await authorizedJsonFetch('/api/v1/admin/imports/registrants?limit=20')
      if (!historyResult.response.ok) throw new Error(getApiErrorMessage(historyResult.body, 'Nao foi possivel carregar o historico.'))
      setHistory(Array.isArray(historyResult.body?.data) ? historyResult.body.data : [])
    } catch (error) { add({ type: 'error', message: error.message }) } finally { setLoading(false) }
  }, [add])

  useEffect(() => { loadContext() }, [loadContext])

  useEffect(() => {
    setJob(null)
    setFile(null)
  }, [eventId])

  function acceptFile(nextFile) {
    if (!nextFile) return
    if (!nextFile.name.toLowerCase().endsWith('.xlsx')) return add({ type: 'error', message: 'Selecione um arquivo XLSX.' })
    if (nextFile.size > 10 * 1024 * 1024) return add({ type: 'error', message: 'O arquivo deve possuir no maximo 10 MB.' })
    setFile(nextFile)
    setJob(null)
  }

  async function authenticatedDownload(path, filename) {
    const response = await fetch(buildApiUrl(path), { credentials: 'include', headers: { Authorization: `Bearer ${getAdminToken()}` } })
    if (!response.ok) throw new Error('Nao foi possivel baixar o arquivo.')
    downloadBlob(await response.blob(), filename)
  }

  async function validateSpreadsheet() {
    if (!eventId || !file || validating) return
    setValidating(true)
    const form = new FormData()
    form.append('eventId', eventId)
    form.append('file', file)
    try {
      const { response, body } = await authorizedJsonFetch('/api/v1/admin/imports/registrants/validate', { method: 'POST', body: form })
      if (!response.ok) throw new Error(getApiErrorMessage(body, 'Nao foi possivel analisar a planilha.'))
      setJob(body.data)
      add({ type: body.data?.status === 'ready' ? 'success' : 'warning', message: body.data?.status === 'ready' ? 'Planilha pronta para importacao.' : 'Existem pendencias que bloqueiam a importacao.' })
      await loadContext()
    } catch (error) { add({ type: 'error', message: error.message }) } finally { setValidating(false) }
  }

  async function executeImport() {
    if (!job?.id || job.status !== 'ready' || executing) return
    setExecuting(true)
    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/imports/registrants/${job.id}/execute`, { method: 'POST', body: { duplicatePolicy } })
      if (!response.ok) throw new Error(getApiErrorMessage(body, 'Nao foi possivel importar os cadastros.'))
      setJob(body.data)
      add({ type: body.data.status === 'completed' ? 'success' : 'warning', message: `${body.data.importedRows} importados, ${body.data.updatedRows} atualizados e ${body.data.skippedRows} ignorados.` })
      await loadContext()
    } catch (error) { add({ type: 'error', message: error.message }) } finally { setExecuting(false) }
  }

  const rows = useMemo(() => (job?.rows || []).filter((row) => filter === 'all' || row.status === filter), [filter, job])
  const previewColumns = [
    { key: 'rowNumber', title: 'Linha' }, { key: 'name', title: 'Nome', render: (row) => row.data?.nome || '-' },
    { key: 'cpf', title: 'CPF', render: (row) => row.data?.cpf || '-' }, { key: 'email', title: 'E-mail', render: (row) => row.data?.email || '-' },
    { key: 'phone', title: 'Celular', render: (row) => row.data?.telefone || '-' },
    { key: 'status', title: 'Status', render: (row) => <div className="import-status"><Badge tone={tone(row.status)}>{STATUS_LABELS[row.status] || row.status}</Badge>{row.errors?.[0]?.message ? <small>{row.errors[0].message}</small> : null}</div> }
  ]
  const historyColumns = [
    { key: 'createdAt', title: 'Data', render: (row) => new Date(row.createdAt).toLocaleString('pt-BR') }, { key: 'fileName', title: 'Arquivo' },
    { key: 'event', title: 'Evento', render: (row) => row.event?.name || '-' }, { key: 'user', title: 'Usuario', render: (row) => row.user?.name || '-' },
    { key: 'totalRows', title: 'Total' }, { key: 'importedRows', title: 'Importados' },
    { key: 'errors', title: 'Erros', render: (row) => Number(row.invalidRows || 0) + Number(row.duplicateRows || 0) },
    { key: 'status', title: 'Status', render: (row) => <Badge tone={tone(row.status)}>{STATUS_LABELS[row.status] || row.status}</Badge> },
    { key: 'actions', title: 'Acoes', render: (row) => <Button variant="secondary" size="sm" disabled={!row.invalidRows && !row.duplicateRows} onClick={() => authenticatedDownload(`/api/v1/admin/imports/registrants/${row.id}/errors`, `erros-${row.id}.csv`).catch((error) => add({ type: 'error', message: error.message }))}>Baixar erros</Button> }
  ]

  return <Layout title={route.title} breadcrumb={route.breadcrumb} activeKey={activeKey} onNavigate={navigateTo} onLogout={onLogout}>
    <section className="imports-page">
      <header className="imports-hero"><span>Cadastros por Excel</span><h1>Importacao de credenciados</h1><p>Importe participantes em massa por meio da planilha oficial.</p></header>
      {(loading || eventsLoading) ? <Skeleton height={180} /> : eventsError ? (
        <EmptyState title="Eventos indisponiveis" description={eventsError} />
      ) : <>
        <section className="imports-event-card imports-event-card--global">
          <div>
            <strong>Evento de destino</strong>
            <span>{selectedEvent?.name || 'Nenhum evento selecionado'}</span>
          </div>
          <p>Para trocar o evento, use o seletor global no topo do sistema.</p>
        </section>
        <div className="imports-steps"><section className="imports-card"><b className="imports-step-number">1</b><h2>Baixe o modelo</h2><p>Use o modelo oficial com a aba ATIVOS e as seis colunas padronizadas.</p><Button variant="secondary" onClick={() => authenticatedDownload('/api/v1/admin/imports/registrants/template', 'modelo-importacao-credenciados.xlsx').catch((error) => add({ type: 'error', message: error.message }))}>Baixar modelo Excel</Button></section><section className="imports-card"><b className="imports-step-number">2</b><h2>Preencha corretamente</h2><ul><li>Nao altere os cabecalhos.</li><li>Preencha uma pessoa por linha.</li><li>Nome e obrigatorio e CPF deve ser valido.</li><li>Celular deve conter DDD.</li><li>Nao use formulas, macros ou celulas mescladas.</li></ul></section></div>
        <section className="imports-card imports-upload-card"><b className="imports-step-number">3</b><h2>Envie a planilha</h2><div className={`imports-dropzone ${dragging ? 'is-dragging' : ''} ${!eventId ? 'is-disabled' : ''}`} onDragOver={(event) => { event.preventDefault(); if (eventId) setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); if (eventId) acceptFile(event.dataTransfer.files?.[0]) }} onClick={() => eventId && inputRef.current?.click()} role="button" tabIndex={eventId ? 0 : -1}><input ref={inputRef} type="file" accept=".xlsx" hidden onChange={(event) => acceptFile(event.target.files?.[0])} /><strong>{file ? file.name : 'Arraste a planilha preenchida ou clique para selecionar.'}</strong><span>{file ? formatBytes(file.size) : 'XLSX · maximo 10 MB · ate 10.000 linhas'}</span></div>{file ? <div className="imports-file-actions"><span>Evento: <strong>{selectedEvent?.name}</strong></span><Button variant="secondary" onClick={() => { setFile(null); setJob(null) }}>Remover</Button><Button onClick={validateSpreadsheet} disabled={validating}>{validating ? 'Analisando...' : 'Analisar planilha'}</Button></div> : null}</section>
        {job ? <section className="imports-review"><div className="imports-review-head"><div><span>Revisao</span><h2>{job.fileName}</h2><p>Evento: {job.event?.name}</p></div><Badge tone={tone(job.status)}>{STATUS_LABELS[job.status] || job.status}</Badge></div><div className="imports-metrics"><div><span>Linhas</span><strong>{job.totalRows}</strong></div><div><span>Validas</span><strong>{job.validRows}</strong></div><div><span>Com erro</span><strong>{job.invalidRows}</strong></div><div><span>Duplicadas</span><strong>{job.duplicateRows}</strong></div></div>{job.warnings?.length ? <div className="imports-warning"><strong>Importacao bloqueada pelo formulario</strong>{job.warnings.map((warning) => <p key={warning.fieldKey}>{warning.message}</p>)}</div> : null}<div className="imports-filter-row">{FILTERS.map(([value, label]) => <Button key={value} size="sm" variant={filter === value ? 'primary' : 'secondary'} onClick={() => setFilter(value)}>{label}</Button>)}</div>{rows.length ? <Table columns={previewColumns} data={rows} rowKey="rowNumber" /> : <EmptyState title="Nenhuma linha neste filtro" description="Selecione outro filtro." />}<div className="imports-confirm"><div><strong>Ao encontrar duplicidade</strong><label><input type="radio" checked={duplicatePolicy === 'ignore'} onChange={() => setDuplicatePolicy('ignore')} /> Ignorar existente</label><label><input type="radio" checked={duplicatePolicy === 'update'} onChange={() => setDuplicatePolicy('update')} /> Atualizar existente</label></div><Button onClick={executeImport} disabled={job.status !== 'ready' || executing}>{executing ? 'Importando...' : 'Importar cadastros'}</Button></div></section> : null}
        <section className="imports-history"><div><span>Auditoria</span><h2>Importacoes recentes</h2></div>{history.length ? <Table columns={historyColumns} data={history} rowKey="id" /> : <EmptyState title="Nenhuma importacao realizada" description="As planilhas analisadas aparecerao aqui." />}</section>
      </>}
    </section>
  </Layout>
}
