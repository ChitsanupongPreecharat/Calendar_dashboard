import { useState } from 'react'
import { IconPlus } from './Icons'

// ช่องพิมพ์เพิ่มงานเร็ว: พิมพ์แล้วกด Enter
// ใส่เวลานำหน้าได้ เช่น "09:30 ประชุมทีม" หรือ "14.00-15.30 นำเสนองาน"
const TIME_RE = /^(\d{1,2})[:.](\d{2})(?:\s*[-–]\s*(\d{1,2})[:.](\d{2}))?\s+(.+)$/

export const parseQuick = (text) => {
  const m = text.trim().match(TIME_RE)
  const fix = (h, mm) => `${String(Math.min(+h, 23)).padStart(2, '0')}:${String(Math.min(+mm, 59)).padStart(2, '0')}`
  if (!m) return { title: text.trim() }
  return { title: m[5].trim(), time: fix(m[1], m[2]), end: m[3] ? fix(m[3], m[4]) : '' }
}

export default function QuickAdd({ placeholder, onAdd, children }) {
  const [text, setText] = useState('')
  const submit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    onAdd(parseQuick(text))
    setText('')
  }
  return (
    <form className="quick-add" onSubmit={submit}>
      <IconPlus />
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label="เพิ่มงานใหม่"
        enterKeyHint="done"
        maxLength={300}
      />
      {children}
      <button type="submit" className="btn primary sm" disabled={!text.trim()}>เพิ่ม</button>
    </form>
  )
}
