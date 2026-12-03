import React, { useId, useMemo, useState } from 'react'

// Graficos simples em SVG, sem bibliotecas: linha pequena (sparkline), area com duas
// series e rosca de porcentagem. As cores vem das variaveis do tema.

export function Sparkline({ data = [], color = 'var(--primary)' }) {
  const id = useId().replace(/:/g, '')
  const values = data.map((item) => item.value)
  const max = Math.max(...values, 1)
  const width = 120
  const height = 36
  const step = values.length > 1 ? width / (values.length - 1) : width
  const points = values.map((value, index) => [index * step, height - 4 - (value / max) * (height - 8)])
  if (!points.length) return null
  const line = points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const area = `${line} L${width} ${height} L0 ${height} Z`

  return (
    <svg className="db-spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function smoothPath(points) {
  if (points.length < 2) return points.length ? `M${points[0][0]} ${points[0][1]}` : ''
  let path = `M${points[0][0]} ${points[0][1]}`
  for (let index = 1; index < points.length; index += 1) {
    const [x0, y0] = points[index - 1]
    const [x1, y1] = points[index]
    const mid = (x0 + x1) / 2
    path += ` C${mid} ${y0}, ${mid} ${y1}, ${x1} ${y1}`
  }
  return path
}

export function AreaChart({ series = [], height = 260 }) {
  const id = useId().replace(/:/g, '')
  const [hover, setHover] = useState(null)
  const width = 720
  const padding = { top: 16, right: 12, bottom: 28, left: 34 }
  const labels = series[0]?.data.map((item) => item.label) || []
  const count = labels.length

  const { max, ticks } = useMemo(() => {
    const highest = Math.max(1, ...series.flatMap((serie) => serie.data.map((item) => item.value)))
    const stepSize = Math.max(1, Math.ceil(highest / 4))
    return { max: stepSize * 4, ticks: [0, 1, 2, 3, 4].map((index) => index * stepSize) }
  }, [series])

  const innerWidth = width - padding.left - padding.right
  const innerHeight = height - padding.top - padding.bottom
  const xFor = (index) => padding.left + (count > 1 ? (index / (count - 1)) * innerWidth : innerWidth / 2)
  const yFor = (value) => padding.top + innerHeight - (value / max) * innerHeight

  return (
    <div className="db-area">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="db-area-svg"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(event) => {
          if (!count) return
          const rect = event.currentTarget.getBoundingClientRect()
          const x = ((event.clientX - rect.left) / rect.width) * width
          const index = Math.round(((x - padding.left) / innerWidth) * (count - 1))
          setHover(Math.min(Math.max(index, 0), count - 1))
        }}
        role="img"
        aria-label={series.map((serie) => `${serie.name}: ${serie.data.reduce((sum, item) => sum + item.value, 0)} no período`).join('; ')}
      >
        <defs>
          {series.map((serie, index) => (
            <linearGradient key={serie.name} id={`area-${id}-${index}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={serie.color} stopOpacity="0.32" />
              <stop offset="100%" stopColor={serie.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>

        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={padding.left} x2={width - padding.right} y1={yFor(tick)} y2={yFor(tick)} className="db-grid" />
            <text x={padding.left - 8} y={yFor(tick) + 4} textAnchor="end" className="db-axis">{tick}</text>
          </g>
        ))}

        {labels.map((label, index) => (
          index % 2 === 0 || count <= 8
            ? <text key={`${label}-${index}`} x={xFor(index)} y={height - 8} textAnchor="middle" className="db-axis">{label}</text>
            : null
        ))}

        {series.map((serie, index) => {
          const points = serie.data.map((item, pointIndex) => [xFor(pointIndex), yFor(item.value)])
          const line = smoothPath(points)
          const area = points.length ? `${line} L${xFor(count - 1)} ${yFor(0)} L${xFor(0)} ${yFor(0)} Z` : ''
          return (
            <g key={serie.name}>
              <path d={area} fill={`url(#area-${id}-${index})`} />
              <path d={line} fill="none" stroke={serie.color} strokeWidth="2.5" strokeLinecap="round" />
            </g>
          )
        })}

        {hover !== null ? (
          <g>
            <line x1={xFor(hover)} x2={xFor(hover)} y1={padding.top} y2={yFor(0)} className="db-hover-line" />
            {series.map((serie) => (
              <circle key={serie.name} cx={xFor(hover)} cy={yFor(serie.data[hover]?.value || 0)} r="4.5" fill="var(--surface)" stroke={serie.color} strokeWidth="2.5" />
            ))}
          </g>
        ) : null}
      </svg>

      {hover !== null ? (
        <div className="db-tooltip" style={{ left: `${(xFor(hover) / width) * 100}%` }}>
          <strong>{labels[hover]}</strong>
          {series.map((serie) => (
            <span key={serie.name}><i style={{ background: serie.color }} />{serie.name}: {serie.data[hover]?.value || 0}</span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function Donut({ value = 0, size = 168, stroke = 16, color = 'var(--primary)', children }) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const safe = Math.min(Math.max(Number(value) || 0, 0), 100)

  return (
    <div className="db-donut" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        {safe > 0 ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${(safe / 100) * circumference} ${circumference}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            className="db-donut-arc"
          />
        ) : null}
      </svg>
      <div className="db-donut-center">{children}</div>
    </div>
  )
}
