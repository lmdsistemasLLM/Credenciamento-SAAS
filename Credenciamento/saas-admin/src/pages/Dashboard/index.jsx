import React, { useEffect, useState } from 'react'
import Layout from '../../components/Layout'
import { Skeleton, useToast } from '../../components/ui'
import { AreaChart, Donut, Sparkline } from '../../components/Dashboard/charts'
import { authorizedJsonFetch, getAdminUser, isSessionExpiredResponse } from '../../services/adminSession'
import './dashboard-page.css'

const numberFormat = new Intl.NumberFormat('pt-BR')

function formatNumber(value) {
  return numberFormat.format(Number(value) || 0)
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

function todayLabel() {
  const text = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function Icon({ name }) {
  const paths = {
    users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 19.5c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5" /><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.4c1.5.8 2.6 2.6 3 5.1" /></>,
    check: <><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M8 12.5l2.7 2.7L16.5 9" /></>,
    percent: <><path d="M6 18L18 6" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    chart: <path d="M4 20V10m6 10V4m6 16v-7m4 7H3" />,
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
    trophy: <><path d="M7 4h10v4a5 5 0 0 1-10 0z" /><path d="M7 6H4.5a2.5 2.5 0 0 0 2.5 4M17 6h2.5a2.5 2.5 0 0 1-2.5 4M9.5 20h5M12 13v7" /></>
  }
  return <svg className="db-icon" viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>
}

function KpiCard({ icon, tone, label, value, hint, spark }) {
  return (
    <article className={`db-card db-kpi db-tone-${tone}`}>
      <div className="db-kpi-top">
        <span className="db-kpi-icon"><Icon name={icon} /></span>
        <span className="db-kpi-label">{label}</span>
      </div>
      <div className="db-kpi-body">
        <div>
          <strong className="db-kpi-value">{value}</strong>
          {hint ? <span className="db-kpi-hint">{hint}</span> : null}
        </div>
        {spark ? <Sparkline data={spark} color={`var(--db-${tone})`} /> : null}
      </div>
    </article>
  )
}

function SectionHead({ title, subtitle, action }) {
  return (
    <div className="db-section-head">
      <div>
        <h2>{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {action || null}
    </div>
  )
}

function formatEventDate(value) {
  if (!value) return { day: '--', month: '', time: 'Sem data' }
  const date = new Date(value)
  return {
    day: new Intl.DateTimeFormat('pt-BR', { day: '2-digit' }).format(date),
    month: new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(date).replace('.', ''),
    time: new Intl.DateTimeFormat('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(date)
  }
}

function DashboardSkeleton() {
  return (
    <div className="db-grid-kpi">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="db-card db-kpi">
          <Skeleton width="40%" height={14} />
          <Skeleton width="55%" height={34} />
          <Skeleton width="70%" height={12} />
        </div>
      ))}
    </div>
  )
}

export default function DashboardPage({ route, activeKey, navigateTo, onLogout }) {
  const { add } = useToast()
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState(null)
  const user = getAdminUser()
  const firstName = String(user?.name || '').trim().split(/\s+/)[0]

  useEffect(() => {
    let active = true

    async function loadSummary() {
      setLoading(true)

      try {
        const { response, body } = await authorizedJsonFetch('/api/v1/admin/dashboard/summary')

        if (isSessionExpiredResponse(response, body)) {
          return
        }

        if (!response.ok) {
          throw new Error(body?.message || 'Não foi possível carregar o dashboard.')
        }

        if (!active) return
        setSummary(body.data)
      } catch (error) {
        if (!active) return
        add({ message: error.message || 'Erro ao carregar o dashboard.', type: 'error' })
      } finally {
        if (active) setLoading(false)
      }
    }

    loadSummary()

    return () => {
      active = false
    }
  }, [add, onLogout])

  const registrations = summary?.registrations
  const checkins = summary?.checkins
  const events = summary?.events
  const topEvents = summary?.highlights?.topEvents || []
  const upcoming = events?.upcomingList || []
  const maxTop = Math.max(1, ...topEvents.map((item) => item.registrations))

  return (
    <Layout
      title={route.title}
      breadcrumb={route.breadcrumb}
      activeKey={activeKey}
      onNavigate={navigateTo}
      onLogout={onLogout}
    >
      <section className="db-page">
        <header className="db-welcome">
          <div>
            <p className="db-eyebrow">{todayLabel()}</p>
            <h1>{greeting()}{firstName ? `, ${firstName}` : ''}</h1>
            <p className="db-welcome-sub">Acompanhe inscrições, presenças e a agenda dos seus eventos.</p>
          </div>
          <div className="db-actions">
            <button type="button" className="db-btn db-btn-ghost" onClick={() => navigateTo?.('/relatorios')}>
              <Icon name="chart" />
              Relatórios
            </button>
            <button type="button" className="db-btn db-btn-primary" onClick={() => navigateTo?.('/eventos')}>
              <Icon name="plus" />
              Novo evento
            </button>
          </div>
        </header>

        {loading || !summary ? (
          <DashboardSkeleton />
        ) : (
          <>
            <div className="db-grid-kpi">
              <KpiCard
                icon="users"
                tone="blue"
                label="Inscritos"
                value={formatNumber(registrations.total)}
                hint={`+${formatNumber(registrations.today)} hoje · ${formatNumber(registrations.week)} na semana`}
                spark={registrations.byDay}
              />
              <KpiCard
                icon="check"
                tone="green"
                label="Check-ins"
                value={formatNumber(checkins.present)}
                hint={`${formatNumber(checkins.today)} hoje · ${formatNumber(checkins.waiting)} aguardando`}
                spark={checkins.byDay}
              />
              <KpiCard
                icon="percent"
                tone="violet"
                label="Comparecimento"
                value={`${checkins.attendanceRate}%`}
                hint="Presentes sobre o total de inscritos"
              />
              <KpiCard
                icon="calendar"
                tone="amber"
                label="Eventos ativos"
                value={formatNumber(events.active)}
                hint={`${formatNumber(events.upcoming)} próximos · ${formatNumber(events.total)} no total`}
              />
            </div>

            <div className="db-grid-main">
              <article className="db-card db-chart-card">
                <SectionHead
                  title="Inscrições e check-ins"
                  subtitle="Últimos 14 dias"
                  action={(
                    <div className="db-legend">
                      <span><i style={{ background: 'var(--db-blue)' }} />Inscrições</span>
                      <span><i style={{ background: 'var(--db-green)' }} />Check-ins</span>
                    </div>
                  )}
                />
                <AreaChart
                  series={[
                    { name: 'Inscrições', color: 'var(--db-blue)', data: registrations.byDay },
                    { name: 'Check-ins', color: 'var(--db-green)', data: checkins.byDay }
                  ]}
                />
              </article>

              <article className="db-card db-attendance">
                <SectionHead title="Presença" subtitle="Situação atual dos inscritos" />
                <div className="db-attendance-body">
                  <Donut value={checkins.attendanceRate} color="var(--db-green)">
                    <strong>{checkins.attendanceRate}%</strong>
                    <span>compareceram</span>
                  </Donut>
                  <ul className="db-attendance-list">
                    <li><i style={{ background: 'var(--db-green)' }} /><span>Presentes</span><strong>{formatNumber(checkins.present)}</strong></li>
                    <li><i style={{ background: 'var(--surface-3)' }} /><span>Aguardando</span><strong>{formatNumber(checkins.waiting)}</strong></li>
                    <li><i style={{ background: 'var(--db-blue)' }} /><span>Inscritos no mês</span><strong>{formatNumber(registrations.month)}</strong></li>
                  </ul>
                </div>
              </article>
            </div>

            <div className="db-grid-bottom">
              <article className="db-card">
                <SectionHead title="Eventos com mais inscritos" subtitle="Ranking e taxa de comparecimento" />
                {topEvents.length ? (
                  <ol className="db-ranking">
                    {topEvents.map((item) => (
                      <li key={`${item.eventId || item.name}-${item.rank}`}>
                        <span className="db-rank">{item.rank}</span>
                        <div className="db-rank-main">
                          <div className="db-rank-row">
                            <strong>{item.name}</strong>
                            <span>{formatNumber(item.registrations)} inscritos</span>
                          </div>
                          <div className="db-bar"><span style={{ width: `${Math.max((item.registrations / maxTop) * 100, 4)}%` }} /></div>
                        </div>
                        <span className="db-rank-rate" title="Comparecimento">{item.conversion}%</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="db-empty">
                    <Icon name="trophy" />
                    <p>Os eventos com mais inscritos aparecem aqui.</p>
                  </div>
                )}
              </article>

              <article className="db-card">
                <SectionHead
                  title="Próximos eventos"
                  subtitle="O que vem pela frente"
                  action={<button type="button" className="db-link" onClick={() => navigateTo?.('/eventos')}>Ver todos</button>}
                />
                {upcoming.length ? (
                  <ul className="db-agenda">
                    {upcoming.map((item) => {
                      const date = formatEventDate(item.startsAt)
                      return (
                        <li key={item.id}>
                          <span className="db-date"><strong>{date.day}</strong><span>{date.month}</span></span>
                          <div className="db-agenda-main">
                            <strong>{item.name}</strong>
                            <span><Icon name="clock" />{date.time}</span>
                          </div>
                          <div className="db-agenda-stats">
                            <span><b>{formatNumber(item.registrations)}</b> inscritos</span>
                            <span><b>{formatNumber(item.checkins)}</b> check-ins</span>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <div className="db-empty">
                    <Icon name="calendar" />
                    <p>Nenhum evento agendado.</p>
                    <button type="button" className="db-btn db-btn-ghost" onClick={() => navigateTo?.('/eventos')}>
                      <Icon name="plus" />
                      Criar evento
                    </button>
                  </div>
                )}
              </article>
            </div>

            <div className="db-strip">
              <div><span>Eventos criados</span><strong>{formatNumber(events.total)}</strong></div>
              <div><span>Eventos encerrados</span><strong>{formatNumber(events.closed)}</strong></div>
              <div><span>Inscritos na semana</span><strong>{formatNumber(registrations.week)}</strong></div>
              <div><span>Inscritos no mês</span><strong>{formatNumber(registrations.month)}</strong></div>
            </div>
          </>
        )}
      </section>
    </Layout>
  )
}
