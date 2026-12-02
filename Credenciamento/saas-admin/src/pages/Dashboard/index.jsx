import React, { useEffect, useState } from 'react'
import Layout from '../../components/Layout'
import { Card, Skeleton, useToast } from '../../components/ui'
import MetricCard from '../../components/Dashboard/MetricCard'
import BarChartCard from '../../components/Dashboard/BarChartCard'
import LeaderboardCard from '../../components/Dashboard/LeaderboardCard'
import UpcomingEventsCard from '../../components/Dashboard/UpcomingEventsCard'
import { authorizedJsonFetch, isSessionExpiredResponse } from '../../services/adminSession'
import './dashboard-page.css'

function DashboardSkeleton() {
  return (
    <div className="dashboard-grid">
      {Array.from({ length: 8 }).map((_, index) => (
        <Card key={index} className="dashboard-metric-card">
          <div className="dashboard-skeleton-block">
            <Skeleton width="30%" height={12} />
            <Skeleton width="46%" height={34} />
            <Skeleton width="80%" height={14} />
          </div>
        </Card>
      ))}
    </div>
  )
}

export default function DashboardPage({ route, activeKey, navigateTo, onLogout }) {
  const { add } = useToast()
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState(null)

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
          throw new Error(body?.message || 'Nao foi possivel carregar o dashboard.')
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

  return (
    <Layout
      title={route.title}
      breadcrumb={route.breadcrumb}
      activeKey={activeKey}
      onNavigate={navigateTo}
      onLogout={onLogout}
    >
      <section className="dashboard-page">
        <div className="dashboard-hero">
          <div className="dashboard-hero__copy">
            <span className="dashboard-hero__kicker">Painel principal da operacao</span>
            <h1>Visao real da plataforma em um unico lugar</h1>
            <p>
              Acompanhe o ritmo dos eventos, credenciamentos e check-ins com dados consolidados do tenant.
            </p>
          </div>
        </div>

        {loading || !summary ? (
          <DashboardSkeleton />
        ) : (
          <>
            <div className="dashboard-grid">
              <MetricCard label="Eventos criados" value={summary.events.total} description="Base total de eventos cadastrados no tenant." accent="blue" />
              <MetricCard label="Eventos ativos" value={summary.events.active} description="Eventos em andamento ou ainda disponiveis para operacao." accent="green" />
              <MetricCard label="Eventos encerrados" value={summary.events.closed} description="Eventos concluídos e historico operacional." accent="slate" />
              <MetricCard label="Proximos eventos" value={summary.events.upcoming} description="Eventos que entram na agenda em seguida." accent="amber" />
              <MetricCard label="Inscritos totais" value={summary.registrations.total} description="Todos os credenciamentos registrados ate agora." accent="blue" />
              <MetricCard label="Inscritos hoje" value={summary.registrations.today} description="Novas inscricoes nas ultimas 24 horas." accent="violet" />
              <MetricCard label="Inscritos na semana" value={summary.registrations.week} description="Volume consolidado da semana corrente." accent="purple" />
              <MetricCard label="Inscritos no mes" value={summary.registrations.month} description="Panorama mensal da captacao de participantes." accent="rose" />
              <MetricCard label="Pessoas presentes" value={summary.checkins.present} description="Quantidade total de participantes com check-in efetuado." accent="green" />
              <MetricCard label="Check-ins hoje" value={summary.checkins.today} description="Movimento do dia na operacao de acesso." accent="emerald" />
              <MetricCard label="Taxa de comparecimento" value={`${summary.checkins.attendanceRate}%`} description="Relacao atual entre inscritos e presencas confirmadas." accent="amber" />
              <MetricCard label="Aguardando check-in" value={summary.checkins.waiting} description="Inscritos que ainda nao converteram em presenca." accent="slate" />
            </div>

            <div className="dashboard-analytics-grid">
              <BarChartCard
                title="Inscricoes por dia"
                description="Ultimos 14 dias de captacao para o tenant atual."
                data={summary.registrations.byDay}
                accent="linear-gradient(180deg, rgba(30,111,255,0.95) 0%, rgba(30,111,255,0.32) 100%)"
              />
              <BarChartCard
                title="Evolucao dos check-ins"
                description="Ultimos 14 dias de movimentacao de presencas."
                data={summary.checkins.byDay}
                accent="linear-gradient(180deg, rgba(16,185,129,0.95) 0%, rgba(16,185,129,0.34) 100%)"
              />
            </div>

            <div className="dashboard-analytics-grid">
              <BarChartCard
                title="Inscricoes por evento"
                description="Distribuicao atual de inscritos entre os eventos mais relevantes."
                data={summary.registrations.byEvent.map((item) => ({
                  label: item.name,
                  value: item.registrations
                }))}
                accent="linear-gradient(180deg, rgba(124,58,237,0.92) 0%, rgba(124,58,237,0.28) 100%)"
              />
              <LeaderboardCard
                title="Eventos com maior tracao"
                description="Ranking atual baseado no volume de inscricoes e no comparecimento registrado."
                items={summary.highlights.topEvents}
              />
            </div>

            <UpcomingEventsCard items={summary.events.upcomingList} />
          </>
        )}
      </section>
    </Layout>
  )
}
