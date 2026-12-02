import React from 'react'
import { Card } from '../ui'

export default function LeaderboardCard({ title, description, items = [] }) {
  const maxValue = Math.max(...items.map((item) => item.registrations), 1)

  return (
    <Card className="dashboard-chart-card">
      <div className="dashboard-section-head">
        <div>
          <span className="dashboard-section-kicker">Ranking atual</span>
          <h2 className="dashboard-section-title">{title}</h2>
        </div>
        <p className="dashboard-section-description">{description}</p>
      </div>

      <div className="dashboard-leaderboard">
        {items.map((item) => (
          <div key={item.name} className="dashboard-leaderboard__row">
            <div className="dashboard-leaderboard__meta">
              <span className="dashboard-leaderboard__rank">{String(item.rank).padStart(2, '0')}</span>
              <div>
                <strong>{item.name}</strong>
                <span>{item.registrations} inscritos e {item.checkins} check-ins</span>
              </div>
            </div>
            <div className="dashboard-leaderboard__progress">
              <div
                className="dashboard-leaderboard__progress-fill"
                style={{ width: `${Math.max((item.registrations / maxValue) * 100, 10)}%` }}
              />
            </div>
            <span className="dashboard-leaderboard__conversion">{item.conversion}%</span>
          </div>
        ))}
      </div>
    </Card>
  )
}
