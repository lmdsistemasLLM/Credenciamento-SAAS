import React from 'react'
import Layout from '../components/Layout'
import { EmptyState } from '../components/ui'

export default function AccessDeniedPage({ route, activeKey, navigateTo, onLogout }) {
  return <Layout title="Acesso restrito" breadcrumb={['Painel', 'Acesso restrito']} activeKey={activeKey} onNavigate={navigateTo} onLogout={onLogout}>
    <EmptyState title="Voce nao possui permissao para acessar esta area" description={`A rota ${route?.pathname || ''} exige permissoes adicionais do tenant.`} actionLabel="Voltar ao Dashboard" onAction={() => navigateTo('/')} />
  </Layout>
}
