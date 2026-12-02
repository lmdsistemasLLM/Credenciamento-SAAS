import React from 'react'
import { useTheme } from '../design/ThemeProvider'
import { ADMIN_NAVIGATION, canAccessAdminItem } from '../navigation/adminNavigation'
import { getAdminUser } from '../services/adminSession'
import { sanitizeAssetUrl } from '../utils/assetUrl'
import AdminNavIcon from './AdminNavIcon'
import './sidebar.css'

function getNavCaption(key) {
  if (key === 'imports') return 'Cadastros por Excel'
  if (key === 'credenciamento') return 'Página pública e formulário'
  if (key === 'eventos') return 'Operação dos eventos'
  if (key === 'totem') return 'Configurações do terminal'
  if (key === 'reports') return 'Dados e exportacoes'
  if (key === 'settings') return 'Empresa e dominio'
  return 'Resumo da plataforma'
}

export default function Sidebar({ collapsed, open, activeKey, onNavigate }) {
  const { tenant } = useTheme() || {}
  const companyName = tenant?.settings?.brandingSettings?.companyName || tenant?.name || 'Empresa Teste'
  const logoUrl = sanitizeAssetUrl(tenant?.settings?.customSettings?.admin?.branding?.logoUrl || tenant?.settings?.logoUrl || tenant?.settings?.faviconUrl || '')
  const initial = companyName.trim().charAt(0).toUpperCase() || 'P'

  return (
    <aside className={`app-sidebar ${collapsed ? 'collapsed' : ''} ${open ? 'open' : ''}`} aria-hidden={open ? 'false' : 'true'}>
      <div className="sidebar-brand">
        <div className={`logo ${logoUrl ? 'has-image' : ''}`} title={collapsed ? companyName : undefined}>
          {logoUrl ? <img src={logoUrl} alt={companyName} className="logo-image" /> : <span>{initial}</span>}
        </div>
        {!collapsed ? (
          <div className="brand-copy">
            <strong className="brand-name">{companyName}</strong>
            <span className="brand-subtitle">White Label controlado por tenant</span>
          </div>
        ) : null}
      </div>

      <nav className="sidebar-nav">
        {ADMIN_NAVIGATION.filter((item) => canAccessAdminItem(item, getAdminUser())).map((item, index, items) => (
          <React.Fragment key={item.key}>
          {item.section === 'management' && items[index - 1]?.section !== 'management' ? <div className="sidebar-divider" role="separator" /> : null}
          <button
            className={`nav-item ${activeKey === item.key ? 'active' : ''}`}
            onClick={() => onNavigate?.(item.path)}
            title={collapsed ? item.title : undefined}
          >
            <span className="nav-icon">
              <AdminNavIcon name={item.icon} label={item.title} />
            </span>
            {!collapsed ? (
              <span className="nav-copy">
                <span className="nav-title">{item.title}</span>
                <span className="nav-caption">{getNavCaption(item.key)}</span>
              </span>
            ) : null}
          </button>
          </React.Fragment>
        ))}
      </nav>

      <div className="sidebar-footer">
        {!collapsed ? (
          <>
            <small className="muted">{tenant?.slug || 'Tenant nao informado'}</small>
            <small className="sidebar-version">v0.5</small>
          </>
        ) : (
          <small className="sidebar-version">v0.5</small>
        )}
      </div>
    </aside>
  )
}
