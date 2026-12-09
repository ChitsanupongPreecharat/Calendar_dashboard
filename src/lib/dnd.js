import { useState } from 'react'

// ทำให้ element รับการลากงานมาวางได้ — คืนค่า [props ที่ต้องใส่, กำลังลากทับอยู่ไหม]
export function useDropTarget(onDropTask) {
  const [over, setOver] = useState(false)
  const props = {
    onDragOver: (e) => {
      if (!e.dataTransfer.types.includes('text/plain')) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (!over) setOver(true)
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setOver(false)
    },
    onDrop: (e) => {
      e.preventDefault()
      setOver(false)
      const id = e.dataTransfer.getData('text/plain')
      if (id) onDropTask(id)
    },
  }
  return [props, over]
}
