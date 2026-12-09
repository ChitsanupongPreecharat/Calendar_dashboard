import { useState } from 'react'
import { IconBell, IconCheck, IconPlus } from './Icons'

// ช่องพิมพ์เพิ่มงานเร็ว: พิมพ์แล้วกด Enter
// ใส่เวลานำหน้าได้ เช่น "09:30 ประชุมทีม" หรือ "14.00-15.30 นำเสนองาน"
const TIME_RE = /^(\d{1,2})[:.](\d{2})(?:\s*[-–]\s*(\d{1,2})[:.](\d{2}))?\s+(.+)$/

export const parseQuick = (text) => {
  const m = text.trim().match(TIME_RE)
  const fix = (h, mm) => `${String(Math.min(+h, 23)).padStart(2, '0')}:${String(Math.min(+mm, 59)).padStart(2, '0')}`
  if (!m) return { title: text.trim() }
  return { title: m[5].trim(), time: fix(m[1], m[2]), end: m[3] ? fix(m[3], m[4]) : '' }
}

const LAST_CAT = 'calendar-dashboard:last-cat'
const LAST_KIND = 'calendar-dashboard:last-kind'

// cats: รายการประเภทให้เลือก / preferCat: ประเภทที่กรองอยู่ (ถ้ามี) จะถูกเลือกไว้ก่อน
export default function QuickAdd({ placeholder, onAdd, cats = [], preferCat, children }) {
  const [text, setText] = useState('')
  const [picked, setPicked] = useState(() => {
    try { return localStorage.getItem(LAST_CAT) || '' } catch { return '' }
  })
  const [kind, setKind] = useState(() => {
    try { return localStorage.getItem(LAST_KIND) === 'note' ? 'note' : 'task' } catch { return 'task' }
  })
  const pickKind = (k) => {
    setKind(k)
    try { localStorage.setItem(LAST_KIND, k) } catch { /* ข้าม */ }
  }
  const valid = (id) => cats.some((c) => c.id === id)
  const cat = valid(preferCat) ? preferCat : valid(picked) ? picked : cats[0]?.id

  const pick = (id) => {
    setPicked(id)
    try { localStorage.setItem(LAST_CAT, id) } catch { /* ข้าม */ }
  }

  const submit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    onAdd({ ...parseQuick(text), kind, ...(cat ? { category: cat } : {}) })
    setText('')
  }

  return (
    <form className="quick-add-wrap" onSubmit={submit}>
      <div className="quick-add">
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
      </div>
      {text.trim() && (<>
      <div className="qa-kind" role="radiogroup" aria-label="ชนิด">
        <button type="button" role="radio" aria-checked={kind === 'task'} className={kind === 'task' ? 'on' : ''} onClick={() => pickKind('task')}>
          <IconCheck />ต้องทำ (มีติ๊ก)
        </button>
        <button type="button" role="radio" aria-checked={kind === 'note'} className={kind === 'note' ? 'on' : ''} onClick={() => pickKind('note')}>
          <IconBell />เตือนความจำ
        </button>
      </div>
      {cats.length > 0 && (
        <div className="qa-cats" role="radiogroup" aria-label="ประเภทของงาน">
          <span className="qa-label">ประเภท</span>
          {cats.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={cat === c.id}
              className={cat === c.id ? 'on' : ''}
              style={{ '--c': c.color }}
              onClick={() => pick(c.id)}
            >
              <i />{c.name}
            </button>
          ))}
        </div>
      )}
      </>)}
    </form>
  )
}
