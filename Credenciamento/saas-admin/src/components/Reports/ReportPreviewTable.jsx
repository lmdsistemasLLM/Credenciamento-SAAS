import React from 'react'
import { Skeleton } from '../ui'

export default function ReportPreviewTable({ fields, rows, meta, loading, onPageChange }) {
  const safeFields = Array.isArray(fields) ? fields : []
  const safeRows = Array.isArray(rows) ? rows : []
  const safeMeta = meta && typeof meta === 'object' ? meta : {}
  return <section className="ap-card reports-preview">
    <div className="ap-card__head">
      <div><span className="ap-eyebrow">Prévia</span><h2>Resultado</h2><p>Até 25 participantes por página. O CSV exporta todos.</p></div>
    </div>
    {loading ? <div className="reports-loading"><Skeleton height={42} /><Skeleton height={160} /></div> : !safeRows.length ? <div className="ap-empty"><strong>Nenhum participante encontrado</strong>Ajuste os filtros ou as colunas.</div> : <div className="ap-table-scroll">
      <table className="ap-table"><thead><tr>{safeFields.map((field) => <th key={field.key}>{field.label}</th>)}</tr></thead><tbody>{safeRows.map((row, index) => <tr key={`${safeMeta.page ?? 1}-${index}`}>{safeFields.map((field) => <td key={field.key} title={String(row?.[field.key] ?? '')}>{row?.[field.key] ?? '—'}</td>)}</tr>)}</tbody></table>
    </div>}
    <div className="ap-pagination"><span>Página {safeMeta.page ?? 1} de {Math.max(1, safeMeta.totalPages ?? 1)}</span><div className="ap-actions">
      <button type="button" className="cp-btn cp-btn--ghost" disabled={!safeMeta.hasPrevPage || loading} onClick={() => onPageChange?.((safeMeta.page ?? 1) - 1)}>Anterior</button>
      <button type="button" className="cp-btn cp-btn--ghost" disabled={!safeMeta.hasNextPage || loading} onClick={() => onPageChange?.((safeMeta.page ?? 1) + 1)}>Próxima</button>
    </div></div>
  </section>
}
