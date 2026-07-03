import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'
import './toast.css'

const ToastContext = createContext(null)

export function ToastProvider({ children }){
  const [toasts, setToasts] = useState([])
  const add = useCallback((t)=>{
    const id = Date.now().toString()
    setToasts(s=>[...s,{id, ...t}])
    return id
  },[])
  const remove = useCallback((id)=> setToasts(s=>s.filter(x=>x.id!==id)),[])

  useEffect(()=>{
    const timers = toasts.map(t=>{
      if(t.duration===0) return null
      const ms = t.duration || 4000
      const id = setTimeout(()=> remove(t.id), ms)
      return id
    })
    return ()=> timers.forEach(i=>i && clearTimeout(i))
  },[toasts,remove])

  return (
    <ToastContext.Provider value={{add,remove}}>
      {children}
      <div className="ds-toast-root" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`ds-toast ds-toast-${t.type||'info'}`}><div className="ds-toast-msg">{t.message}</div><button className="ds-toast-close" onClick={()=>remove(t.id)}>✕</button></div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(){
  const ctx = useContext(ToastContext)
  if(!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}

export default ToastProvider
