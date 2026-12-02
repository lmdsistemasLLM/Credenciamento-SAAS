import React from 'react'
import { Card } from '../ui'

function formatDate(value) {
  if (!value) return 'Sem data'
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(new Date(value))
}

export default function UpcomingEventsCard({ items = [] }) {
  return (
    <Card className="dashboard-chart-card">
      <div className="dashboard-section-head">
        <div>
          <span className="dashboard-section-kicker">Agenda</span>
          <h2 className="dashboard-section-title">Proximos eventos</h2>
        </div>
        <p className="dashboard-section-description">
          Eventos que entram na operacao em seguida, com o volume atual de inscritos e check-ins.
        </p>
      </div>

      <div className="dashboard-upcoming-list">
        {items.map((item) => (
          <div key={item.id} className="dashboard-upcoming-item">
            <div>
              <strong>{item.name}</strong>
              <span>{formatDate(item.startsAt)}</span>
            </div>
            <div className="dashboard-upcoming-metrics">
              <span>{item.registrations} inscritos</span>
              <span>{item.checkins} check-ins</span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}
