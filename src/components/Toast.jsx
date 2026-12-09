import { useEffect } from 'react'

export default function Toast({ toast, onDone }) {
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(onDone, toast.action ? 6000 : 3500)
    return () => clearTimeout(id)
  }, [toast, onDone])
  if (!toast) return null
  return (
    <div className={`toast${toast.error ? ' error' : ''}`} role="status" aria-live="polite">
      <span>{toast.msg}</span>
      {toast.action && (
        <button type="button" onClick={() => { toast.action.fn(); onDone() }}>{toast.action.label}</button>
      )}
    </div>
  )
}
