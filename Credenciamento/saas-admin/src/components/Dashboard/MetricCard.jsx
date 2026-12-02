import React from 'react'
import { Card } from '../ui'

export default function MetricCard({ label, value, description, accent = 'blue', emphasis }) {
  return (
    <Card className={`dashboard-metric-card dashboard-metric-card--${accent}`}>
      <div className="dashboard-metric-label">{label}</div>
      <div className="dashboard-metric-value">{value}</div>
      <div className="dashboard-metric-description">{description}</div>
      {emphasis ? <div className="dashboard-metric-emphasis">{emphasis}</div> : null}
    </Card>
  )
}
