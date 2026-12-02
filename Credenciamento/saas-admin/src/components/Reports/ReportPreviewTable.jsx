import React from 'react'
import { Button, EmptyState, Skeleton } from '../ui'

export default function ReportPreviewTable({ fields, rows, meta, loading, onPageChange }) {
  const safeFields = Array.isArray(fields) ? fields : []
  const safeRows = Array.isArray(rows) ? rows : []
  const safeMeta = meta && typeof meta === 'object' ? meta : {}
  return <section className="reports-card reports-preview">
    <div className="reports-card__head"><div><span>Pre-visualizacao</span><h2>Resultados</h2></div></div>
    {loading ? <div className="reports-loading"><Skeleton height={42} /><Skeleton height={160} /></div> : !safeRows.length ? <EmptyState title="Nenhum participante encontrado" description="Ajuste os filtros ou selecione outro evento." /> : <div className="reports-table-scroll">
      <table><thead><tr>{safeFields.map((field) => <th key={field.key}>{field.label}</th>)}</tr></thead><tbody>{safeRows.map((row, index) => <tr key={`${safeMeta.page ?? 1}-${index}`}>{safeFields.map((field) => <td key={field.key}>{row?.[field.key] ?? '—'}</td>)}</tr>)}</tbody></table>
    </div>}
    <div className="reports-pagination"><span>Pagina {safeMeta.page ?? 1} de {safeMeta.totalPages ?? 0}</span><div>
      <Button variant="secondary" size="sm" disabled={!safeMeta.hasPrevPage || loading} onClick={() => onPageChange?.((safeMeta.page ?? 1) - 1)}>Anterior</Button>
      <Button variant="secondary" size="sm" disabled={!safeMeta.hasNextPage || loading} onClick={() => onPageChange?.((safeMeta.page ?? 1) + 1)}>Proxima</Button>
    </div></div>
  </section>
}
