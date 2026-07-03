import React, { useEffect } from 'react'
import './modal.css'

export default function Modal({ open, onClose, children, title }){
  useEffect(()=>{
    function onKey(e){ if(e.key==='Escape') onClose && onClose() }
    if(open) window.addEventListener('keydown', onKey)
    return ()=> window.removeEventListener('keydown', onKey)
  },[open,onClose])

  if(!open) return null
  return (
    <div className="ds-modal-overlay" onMouseDown={(e)=>{ if(e.target.classList.contains('ds-modal-overlay')) onClose && onClose() }}>
      <div className="ds-modal">
        {title && <div className="ds-modal-header"><h3>{title}</h3><button className="ds-modal-close" onClick={()=>onClose && onClose()}>✕</button></div>}
        <div className="ds-modal-body">{children}</div>
      </div>
    </div>
  )
}
