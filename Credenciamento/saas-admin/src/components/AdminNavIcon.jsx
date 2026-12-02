import React from 'react'

const ICONS = {
  dashboard: (
    <path
      d="M4.75 5.75A1.5 1.5 0 0 1 6.25 4.25h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5zm7.5 0a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5zm-7.5 8.5a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5zm7.5 1.5a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5v2.5a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5z"
      fill="currentColor"
    />
  ),
  events: (
    <path
      d="M7.25 3.75a.75.75 0 0 1 .75.75v1h8v-1a.75.75 0 0 1 1.5 0v1h.75A2.75 2.75 0 0 1 21 8.25v9A2.75 2.75 0 0 1 18.25 20h-12.5A2.75 2.75 0 0 1 3 17.25v-9A2.75 2.75 0 0 1 5.75 5.5h.75v-1a.75.75 0 0 1 .75-.75M4.5 10v7.25c0 .69.56 1.25 1.25 1.25h12.5c.69 0 1.25-.56 1.25-1.25V10zm1.25-3c-.69 0-1.25.56-1.25 1.25V8.5h15v-.25c0-.69-.56-1.25-1.25-1.25z"
      fill="currentColor"
    />
  ),
  credentialing: (
    <path
      d="M6.25 4.5A2.75 2.75 0 0 0 3.5 7.25v9.5a2.75 2.75 0 0 0 2.75 2.75h11.5a2.75 2.75 0 0 0 2.75-2.75v-9.5A2.75 2.75 0 0 0 17.75 4.5zm0 1.5h11.5c.69 0 1.25.56 1.25 1.25v9.5c0 .69-.56 1.25-1.25 1.25H6.25c-.69 0-1.25-.56-1.25-1.25v-9.5C5 6.56 5.56 6 6.25 6m2 2.25a.75.75 0 0 0 0 1.5h7.5a.75.75 0 0 0 0-1.5zm0 3.5a.75.75 0 0 0 0 1.5h7.5a.75.75 0 0 0 0-1.5zm0 3.5a.75.75 0 0 0 0 1.5h4.5a.75.75 0 0 0 0-1.5z"
      fill="currentColor"
    />
  ),
  totem: (
    <path
      d="M6.75 4.25A2.75 2.75 0 0 0 4 7v8a2.75 2.75 0 0 0 2.75 2.75h3.5v1.5H8.5a.75.75 0 0 0 0 1.5h7a.75.75 0 0 0 0-1.5h-1.75v-1.5h3.5A2.75 2.75 0 0 0 20 15V7a2.75 2.75 0 0 0-2.75-2.75zm0 1.5h10.5c.69 0 1.25.56 1.25 1.25v8c0 .69-.56 1.25-1.25 1.25H6.75c-.69 0-1.25-.56-1.25-1.25V7c0-.69.56-1.25 1.25-1.25"
      fill="currentColor"
    />
  ),
  imports: <path d="M7 3.75h7l3 3V11m-10-7.25v16.5h10V16m-8-7h6M9 12h4m3.5 1.5v7m-3-3.5 3-3.5 3 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />,
  reports: <path d="M5 19V9h3v10zm5 0V5h3v14zm5 0v-7h3v7zM4 21h16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />,
  settings: <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7m7.1 3.5 1.4 1-1.5 2.6-1.6-.7a7 7 0 0 1-1.5.9l-.2 1.7h-3l-.2-1.7a7 7 0 0 1-1.5-.9l-1.6.7L3.9 13l1.4-1a7 7 0 0 1 0-2l-1.4-1L5.4 6.4l1.6.7a7 7 0 0 1 1.5-.9l.2-1.7h3l.2 1.7a7 7 0 0 1 1.5.9l1.6-.7L20.5 9l-1.4 1a7 7 0 0 1 0 2Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
}

export default function AdminNavIcon({ name, label }) {
  const path = ICONS[name]

  if (!path) {
    return (
      <span className="nav-icon__fallback" aria-hidden="true">
        {String(label || '?').trim().charAt(0).toUpperCase()}
      </span>
    )
  }

  return (
    <svg
      className="nav-icon__svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {path}
    </svg>
  )
}
