import React from 'react'
import './table.css'

export default function Table({ columns = [], data = [], rowKey = 'id', className = '' }){
  return (
    <div className={`ds-table-wrap ${className}`}>
      <table className="ds-table">
        <thead>
          <tr>
            {columns.map(col=> (
              <th key={col.key}>{col.title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, idx)=> (
            <tr key={row[rowKey] ?? idx}>
              {columns.map(col=> (
                <td key={col.key}>{col.render ? col.render(row) : row[col.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
