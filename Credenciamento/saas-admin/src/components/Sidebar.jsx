import React from 'react'
import { useTheme } from '../design/ThemeProvider'
import { ADMIN_NAVIGATION, canAccessAdminItem } from '../navigation/adminNavigation'
import { getAdminUser } from '../services/adminSession'
import { sanitizeAssetUrl } from '../utils/assetUrl'
import AdminNavIcon from './AdminNavIcon'
import './sidebar.css'

const SECTION_TITLES = {
  operation: 'Operação',
  management: 'Gestão'
}

function CollapseIcon({ collapsed }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={collapsed ? 'is-flipped' : ''}>
      <path d="M15 6l-6 6 6 6" />
    </svg>
  )
}

export default function Sidebar({ collapsed, open, activeKey, onNavigate, onToggleCollapse }) {
  const { tenant } = useTheme() || {}
  const companyName = tenant?.settings?.brandingSettings?.companyName || tenant?.name || 'Credenciamento'
  const logoUrl = sanitizeAssetUrl(tenant?.settings?.customSettings?.admin?.branding?.logoUrl || tenant?.settings?.logoUrl || tenant?.settings?.faviconUrl || '')
  const initial = companyName.trim().charAt(0).toUpperCase() || 'C'
  const items = ADMIN_NAVIGATION.filter((item) => canAccessAdminItem(item, getAdminUser()))

  return (
    <aside className={`app-sidebar ${collapsed ? 'collapsed' : ''} ${open ? 'open' : ''}`}>
      <div className="sidebar-brand">
        <div className={`logo ${logoUrl ? 'has-image' : ''}`} title={collapsed ? companyName : undefined}>
          {logoUrl ? <img src={logoUrl} alt={companyName} className="logo-image" /> : <span>{initial}</span>}
        </div>
        {!collapsed ? (
          <div className="brand-copy">
            <strong className="brand-name">{companyName}</strong>
            <span className="brand-subtitle">Credenciamento de eventos</span>
          </div>
        ) : null}
      </div>

      <nav className="sidebar-nav" aria-label="Menu principal">
        {items.map((item, index) => {
          const section = item.section || 'operation'
          const previousSection = index > 0 ? (items[index - 1].section || 'operation') : null
          return (
            <React.Fragment key={item.key}>
              {section !== previousSection ? (
                collapsed
                  ? (index > 0 ? <div className="sidebar-divider" role="separator" /> : null)
                  : <div className="sidebar-section">{SECTION_TITLES[section] || section}</div>
              ) : null}
              <button
                type="button"
                className={`nav-item ${activeKey === item.key ? 'active' : ''}`}
                onClick={() => onNavigate?.(item.path)}
                title={collapsed ? item.title : undefined}
                aria-current={activeKey === item.key ? 'page' : undefined}
              >
                <span className="nav-icon">
                  <AdminNavIcon name={item.icon} label={item.title} />
                </span>
                {!collapsed ? <span className="nav-title">{item.title}</span> : null}
              </button>
            </React.Fragment>
          )
        })}
      </nav>

      <div className="sidebar-footer">
        <button type="button" className="sidebar-collapse" onClick={onToggleCollapse} title={collapsed ? 'Expandir menu' : 'Recolher menu'}>
          <CollapseIcon collapsed={collapsed} />
          {!collapsed ? <span>Recolher menu</span> : null}
        </button>
        {!collapsed ? <small className="sidebar-version">v0.6</small> : null}
      </div>
    </aside>
  )
}
