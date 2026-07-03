import React from 'react'
import './sidebar.css'

const items = [
  { key: 'dashboard', title: 'Dashboard', icon: '📊' },
  { key: 'empresas', title: 'Empresas', icon: '🏢' },
  { key: 'eventos', title: 'Eventos', icon: '📅' },
  { key: 'credenciamentos', title: 'Credenciamentos', icon: '🎫' },
  { key: 'config', title: 'Configurações', icon: '⚙️' }
]

export default function Sidebar({ collapsed, onNavigate, open, activeKey }){
  // group items example: main and admin
  const groups = [
    { title: null, items: items.slice(0,3) },
    { title: 'Administração', items: items.slice(3) }
  ]

  return (
    <aside className={`app-sidebar ${collapsed? 'collapsed':''} ${open? 'open':''}`} aria-hidden={open? 'false':'true'}>
      <div className="sidebar-brand"> 
        <div className="logo">⚡</div>
        {!collapsed && <div className="brand-name">{/* dynamic brand via ThemeProvider */}Admin</div>}
      </div>
      <nav className="sidebar-nav">
        {groups.map((g, gi)=> (
          <div key={gi} className="nav-group">
            {g.title && !collapsed && <div className="group-title">{g.title}</div>}
            {g.items.map(it=> (
              <button key={it.key} className={`nav-item ${activeKey===it.key? 'active':''}`} onClick={()=>onNavigate && onNavigate(it.key)}>
                <span className="nav-icon">{it.icon}</span>
                {!collapsed && <span className="nav-title">{it.title}</span>}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-footer">{!collapsed && <small className="muted">Versão 0.1</small>}</div>
    </aside>
  )
}
