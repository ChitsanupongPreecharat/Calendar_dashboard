import { useEffect, useRef } from 'react'

// ห่อ <dialog> ของเบราว์เซอร์: ปิดด้วย Esc หรือแตะพื้นหลังได้
export default function Modal({ open, onClose, className = '', labelledBy, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={labelledBy}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose() }}
    >
      {open && children}
    </dialog>
  )
}
