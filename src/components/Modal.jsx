import { useEffect, useRef } from 'react'

// ห่อ <dialog> ของเบราว์เซอร์: ปิดด้วย Esc หรือแตะพื้นหลัง (นอกกรอบ) ได้
//
// แตะ "นอกกรอบ" เท่านั้นถึงปิด: เดิมเช็กแค่ว่าแตะโดนตัว <dialog> ซึ่งรวมช่องว่าง/ขอบด้านในกรอบด้วย
// บนมือถือเลยแตะตอนเลื่อนหน้าตั้งค่าหรือฟอร์มแล้วปิดเอง (สิ่งที่กรอกไว้หาย)
export default function Modal({ open, onClose, className = '', labelledBy, children }) {
  const ref = useRef(null)
  const downOutside = useRef(false)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  // พื้นหลังของ dialog คือตัว <dialog> เอง ดูจากพิกัดว่าอยู่นอกกรอบหรือไม่
  const isOutside = (e) => {
    const d = ref.current
    if (!d || e.target !== d) return false
    const r = d.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }

  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={labelledBy}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      // ต้องกดลงและปล่อยนอกกรอบทั้งคู่ (ลากเลือกข้อความแล้วปล่อยนอกกรอบจะไม่ปิด)
      onPointerDown={(e) => { downOutside.current = isOutside(e) }}
      onClick={(e) => {
        if (downOutside.current && isOutside(e)) onClose()
        downOutside.current = false
      }}
    >
      {open && children}
    </dialog>
  )
}
