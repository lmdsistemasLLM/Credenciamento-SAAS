import React from 'react'
import { Card } from '../ui'

export default function BarChartCard({ title, description, data = [], accent = 'var(--primary)', valueSuffix = '' }) {
  const maxValue = Math.max(...data.map((item) => item.value), 1)

  return (
    <Card className="dashboard-chart-card">
      <div className="dashboard-section-head">
        <div>
          <span className="dashboard-section-kicker">Estatisticas</span>
          <h2 className="dashboard-section-title">{title}</h2>
        </div>
        <p className="dashboard-section-description">{description}</p>
      </div>

      <div className="dashboard-bar-chart">
        {data.map((item) => (
          <div key={item.label} className="dashboard-bar-chart__item">
            <span className="dashboard-bar-chart__value">
              {item.value}
              {valueSuffix}
            </span>
            <div className="dashboard-bar-chart__track">
              <div
                className="dashboard-bar-chart__fill"
                style={{
                  height: `${Math.max((item.value / maxValue) * 100, item.value ? 12 : 4)}%`,
                  background: accent
                }}
              />
            </div>
            <span className="dashboard-bar-chart__label">{item.label}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}
