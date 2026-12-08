import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Layout from '../../components/Layout'
import { Badge, Button, EmptyState, Select, Skeleton, Table, useToast } from '../../components/ui'
import { authorizedJsonFetch, buildApiUrl, getAdminToken, getApiErrorMessage } from '../../services/adminSession'
import CredIcon from '../Credenciamento/CredIcon'
import '../Credenciamento/credenciamento-shell.css'
import '../../design/admin-page.css'
import './imports-page.css'
import { useEventContext } from '../../context/EventContext'

const STATUS_LABELS = { ready: 'Pronta para importar', validation_blocked: 'Bloqueada', processing: 'Processando', completed: 'Concluída', completed_with_errors: 'Concluída com erros', failed: 'Falhou', valid: 'Válido', invalid: 'Com erro', duplicate: 'Duplicado', imported: 'Importado', updated: 'Atualizado', skipped: 'Ignorado' }
const FILTERS = [['all', 'Todas'], ['valid', 'Válidas'], ['invalid', 'Com erro'], ['duplicate', 'Duplicadas']]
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
      if (!historyResult.response.ok) throw new Error(getApiErrorMessage(historyResult.body, 'Não foi possível carregar o histórico.'))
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
    if (nextFile.size > 10 * 1024 * 1024) return add({ type: 'error', message: 'O arquivo deve ter no máximo 10 MB.' })
    setFile(nextFile)
    setJob(null)
  }

  async function authenticatedDownload(path, filename) {
    const response = await fetch(buildApiUrl(path), { credentials: 'include', headers: { Authorization: `Bearer ${getAdminToken()}` } })
    if (!response.ok) throw new Error('Não foi possível baixar o arquivo.')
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
      if (!response.ok) throw new Error(getApiErrorMessage(body, 'Não foi possível analisar a planilha.'))
      setJob(body.data)
      add({ type: body.data?.status === 'ready' ? 'success' : 'warning', message: body.data?.status === 'ready' ? 'Planilha pronta para importar.' : 'Existem pendências que impedem a importação.' })
      await loadContext()
    } catch (error) { add({ type: 'error', message: error.message }) } finally { setValidating(false) }
  }

  async function executeImport() {
    if (!job?.id || job.status !== 'ready' || executing) return
    setExecuting(true)
    try {
      const { response, body } = await authorizedJsonFetch(`/api/v1/admin/imports/registrants/${job.id}/execute`, { method: 'POST', body: { duplicatePolicy } })
      if (!response.ok) throw new Error(getApiErrorMessage(body, 'Não foi possível importar os cadastros.'))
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
    { key: 'event', title: 'Evento', render: (row) => row.event?.name || '-' }, { key: 'user', title: 'Usuário', render: (row) => row.user?.name || '-' },
    { key: 'totalRows', title: 'Total' }, { key: 'importedRows', title: 'Importados' },
    { key: 'errors', title: 'Erros', render: (row) => Number(row.invalidRows || 0) + Number(row.duplicateRows || 0) },
    { key: 'status', title: 'Status', render: (row) => <Badge tone={tone(row.status)}>{STATUS_LABELS[row.status] || row.status}</Badge> },
    { key: 'actions', title: 'Ações', render: (row) => <Button variant="secondary" size="sm" disabled={!row.invalidRows && !row.duplicateRows} onClick={() => authenticatedDownload(`/api/v1/admin/imports/registrants/${row.id}/errors`, `erros-${row.id}.csv`).catch((error) => add({ type: 'error', message: error.message }))}>Baixar erros</Button> }
  ]

  const downloadTemplate = () => authenticatedDownload('/api/v1/admin/imports/registrants/template', 'modelo-importacao-credenciados.xlsx').catch((error) => add({ type: 'error', message: error.message }))
  const counts = { all: job?.rows?.length || 0, valid: 0, invalid: 0, duplicate: 0 }
  ;(job?.rows || []).forEach((row) => { if (counts[row.status] !== undefined) counts[row.status] += 1 })

  return <Layout title={route.title} breadcrumb={route.breadcrumb} activeKey={activeKey} onNavigate={navigateTo} onLogout={onLogout} hideTopbarPageMeta>
    <section className="imports-page cp-page">
      <header className="cp-head">
        <div className="cp-head__copy">
          <p className="cp-eyebrow">Cadastros por planilha</p>
          <h1>Importação</h1>
          <p className="cp-head__sub">
            {selectedEvent
              ? <>Importe participantes para <strong>{selectedEvent.name}</strong> usando a planilha modelo.</>
              : 'Importe participantes em massa usando a planilha modelo.'}
          </p>
        </div>
        <div className="cp-head__links">
          <button type="button" className="cp-btn cp-btn--ghost" onClick={downloadTemplate}><CredIcon name="download" />Baixar modelo</button>
        </div>
      </header>

      {(loading || eventsLoading) ? <Skeleton height={180} /> : eventsError ? (
        <EmptyState title="Eventos indisponíveis" description={eventsError} />
      ) : !eventId ? (
        <EmptyState title="Selecione um evento" description="Escolha o evento no seletor do topo para importar participantes." />
      ) : <>
        <div className="ap-steps">
          <div className="ap-step">
            <span className="ap-step__num">1</span>
            <div>
              <strong>Baixe o modelo</strong>
              <p>Planilha oficial com a aba ATIVOS e as colunas certas.</p>
              <button type="button" className="cp-btn cp-btn--ghost" onClick={downloadTemplate}><CredIcon name="download" />Baixar modelo Excel</button>
            </div>
          </div>
          <div className="ap-step">
            <span className="ap-step__num">2</span>
            <div>
              <strong>Preencha uma pessoa por linha</strong>
              <ul>
                <li>Não altere os cabeçalhos.</li>
                <li>Nome é obrigatório e o CPF deve ser válido.</li>
                <li>Celular com DDD. Sem fórmulas ou células mescladas.</li>
              </ul>
            </div>
          </div>
          <div className="ap-step">
            <span className="ap-step__num">3</span>
            <div>
              <strong>Envie e confira</strong>
              <p>O sistema mostra cada linha antes de importar. Nada é gravado até você confirmar.</p>
            </div>
          </div>
        </div>

        <section className="ap-card">
          <div className="ap-card__head">
            <div>
              <span className="ap-eyebrow">Enviar planilha</span>
              <h2>Arquivo XLSX</h2>
              <p>Até 10 MB e 10.000 linhas.</p>
            </div>
          </div>
          <div
            className={`ap-dropzone ${dragging ? 'is-dragging' : ''} ${file ? 'has-file' : ''}`}
            onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); acceptFile(event.dataTransfer.files?.[0]) }}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click() }}
            role="button"
            tabIndex={0}
          >
            <input ref={inputRef} type="file" accept=".xlsx" hidden onChange={(event) => { acceptFile(event.target.files?.[0]); event.target.value = '' }} />
            <span className="ap-dropzone__icon"><CredIcon name={file ? 'sheet' : 'upload'} /></span>
            <strong>{file ? file.name : 'Arraste a planilha aqui ou clique para escolher'}</strong>
            <span>{file ? `${formatBytes(file.size)} · pronto para analisar` : 'Somente arquivos .xlsx'}</span>
          </div>
          {file ? <div className="imports-file-actions">
            <button type="button" className="cp-btn cp-btn--quiet" onClick={() => { setFile(null); setJob(null) }}>Trocar arquivo</button>
            <button type="button" className="cp-btn cp-btn--primary" onClick={validateSpreadsheet} disabled={validating}><CredIcon name="filter" />{validating ? 'Analisando...' : 'Analisar planilha'}</button>
          </div> : null}
        </section>

        {job ? <section className="ap-card">
          <div className="ap-card__head">
            <div>
              <span className="ap-eyebrow">Conferência</span>
              <h2>{job.fileName}</h2>
              <p>Confira as linhas antes de importar para {job.event?.name || selectedEvent?.name}.</p>
            </div>
            <Badge tone={tone(job.status)}>{STATUS_LABELS[job.status] || job.status}</Badge>
          </div>
          <div className="ap-stats">
            <div className="ap-stat"><span>Linhas</span><strong>{job.totalRows}</strong></div>
            <div className="ap-stat is-success"><span>Válidas</span><strong>{job.validRows}</strong></div>
            <div className={`ap-stat ${job.invalidRows ? 'is-danger' : ''}`}><span>Com erro</span><strong>{job.invalidRows}</strong></div>
            <div className={`ap-stat ${job.duplicateRows ? 'is-warning' : ''}`}><span>Duplicadas</span><strong>{job.duplicateRows}</strong></div>
          </div>
          {job.warnings?.length ? <div className="ap-note is-warning"><strong>A importação está bloqueada pelo formulário do evento</strong>{job.warnings.map((warning) => <p key={warning.fieldKey}>{warning.message}</p>)}</div> : null}
          <div className="ap-segmented" role="group" aria-label="Filtrar linhas">
            {FILTERS.map(([value, label]) => <button key={value} type="button" className={filter === value ? 'is-active' : ''} onClick={() => setFilter(value)}>{label}<span>{counts[value]}</span></button>)}
          </div>
          {rows.length ? <Table columns={previewColumns} data={rows} rowKey="rowNumber" /> : <div className="ap-empty"><strong>Nenhuma linha neste filtro</strong>Escolha outro filtro acima.</div>}
          <div className="imports-confirm">
            <div className="imports-confirm__policy">
              <strong>Se o participante já existir</strong>
              <div className="ap-segmented" role="radiogroup" aria-label="Duplicidade">
                <button type="button" role="radio" aria-checked={duplicatePolicy === 'ignore'} className={duplicatePolicy === 'ignore' ? 'is-active' : ''} onClick={() => setDuplicatePolicy('ignore')}>Manter o cadastro atual</button>
                <button type="button" role="radio" aria-checked={duplicatePolicy === 'update'} className={duplicatePolicy === 'update' ? 'is-active' : ''} onClick={() => setDuplicatePolicy('update')}>Atualizar com a planilha</button>
              </div>
            </div>
            <button type="button" className="cp-btn cp-btn--primary" onClick={executeImport} disabled={job.status !== 'ready' || executing}><CredIcon name="upload" />{executing ? 'Importando...' : 'Importar cadastros'}</button>
          </div>
        </section> : null}

        <section className="ap-card">
          <div className="ap-card__head">
            <div>
              <span className="ap-eyebrow">Histórico</span>
              <h2>Importações recentes</h2>
              <p>As 20 últimas planilhas analisadas, de todos os eventos.</p>
            </div>
          </div>
          {history.length ? <Table columns={historyColumns} data={history} rowKey="id" /> : <div className="ap-empty"><strong>Nenhuma importação ainda</strong>As planilhas analisadas aparecem aqui.</div>}
        </section>
      </>}
    </section>
  </Layout>
}
