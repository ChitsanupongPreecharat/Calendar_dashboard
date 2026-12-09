// ตัวช่วยจัดการรายการงาน
import { todayStr } from './dates'

// เรียง: ยังไม่เสร็จก่อน → งานทั้งวัน (ไม่มีเวลา) ก่อน → ตามเวลา → งานสำคัญก่อน → สร้างก่อน
export const sortTasks = (a, b) =>
  (a.done - b.done) ||
  ((a.time ? 1 : 0) - (b.time ? 1 : 0)) ||
  (a.time || '').localeCompare(b.time || '') ||
  ((b.priority === 'high') - (a.priority === 'high')) ||
  String(a.createdAt || '').localeCompare(String(b.createdAt || ''))

export const groupByDate = (tasks) => {
  const m = {}
  for (const t of tasks) {
    if (!t.date) continue
    ;(m[t.date] ||= []).push(t)
  }
  for (const k in m) m[k].sort(sortTasks)
  return m
}

export const matchesQuery = (t, q) => {
  if (!q) return true
  const s = q.trim().toLowerCase()
  return t.title.toLowerCase().includes(s) || (t.notes || '').toLowerCase().includes(s)
}

export const isOverdue = (t) => !t.done && !!t.date && t.date < todayStr()
