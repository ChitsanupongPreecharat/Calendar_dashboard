// แปลงงานในแอปเป็น event ของ Google Calendar และคำนวณว่าต้องสร้าง/แก้/ย้าย/ลบอะไร
// ไม่มีการเรียก API ในไฟล์นี้ — ส่วนที่คุยกับ Google อยู่ใน gas/main.js
// ไฟล์นี้ถูกรวมเข้าไปใน Google Apps Script (scripts/build-gas.mjs) จึงห้าม import อะไรเพิ่ม
// และเขียนแบบ ES2017 เท่านั้น: Apps Script ไม่รับ ?. ?? 60_000 {...obj} (เทสต์ใน main.test.mjs ตรวจให้)

export const TZ = 'Asia/Bangkok'
const TZ_OFFSET = '+07:00' // ประเทศไทยไม่มีเวลาออมแสง
export const OTHER_KEY = '__other'
export const OTHER_CAL = { key: OTHER_KEY, name: 'อื่นๆ', color: '#8a8f98' }
const MARK = 'calendar-dashboard:cat='
const DEFAULT_MINUTES = 60

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const pad = (n) => String(n).padStart(2, '0')

const validDate = (s) => {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}
const validTime = (s) => typeof s === 'string' && TIME_RE.test(s)

// วันที่ + เวลา บวกนาที → { date, time } (ข้ามวัน/เดือน/ปีได้)
function shift(date, time, minutes) {
  const [y, m, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d, h, mi) + minutes * 60000)
  return {
    date: `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`,
    time: `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`,
  }
}

const summaryOf = (t) => {
  const title = String(t.title || '').trim() || '(ไม่มีชื่อ)'
  if (t.kind !== 'note' && t.done) return `✓ ${title}`
  if (t.priority === 'high') return `❗ ${title}`
  return title
}

// งาน → body ของ event (null = ไม่ส่ง เช่น ไม่มีวันที่)
export function taskToEvent(t) {
  if (!t || t.deleted || !validDate(t.date)) return null
  const base = {
    summary: summaryOf(t),
    description: String(t.notes || '').trim(),
    extendedProperties: { private: { cdTask: String(t.id) } },
  }
  if (!validTime(t.time)) {
    return Object.assign(base, { start: { date: t.date }, end: { date: shift(t.date, '00:00', 24 * 60).date } })
  }
  const end = validTime(t.end) && t.end > t.time ? { date: t.date, time: t.end } : shift(t.date, t.time, DEFAULT_MINUTES)
  return Object.assign(base, {
    start: { dateTime: `${t.date}T${t.time}:00`, timeZone: TZ },
    end: { dateTime: `${end.date}T${end.time}:00`, timeZone: TZ },
  })
}

export const calKeyFor = (t, cats) => (cats.some((c) => c.id === t.category) ? t.category : OTHER_KEY)

// ข้อมูลทั้งไฟล์ → ปฏิทินที่ควรมี + event ที่ควรมี
export function buildDesired(doc) {
  if (!doc || !Array.isArray(doc.cats) || doc.cats.length === 0) throw new Error('ไฟล์ข้อมูลไม่มีรายการประเภท — หยุดไว้ก่อนเพื่อไม่ให้ลบปฏิทินทิ้ง')
  if (!Array.isArray(doc.tasks)) throw new Error('ไฟล์ข้อมูลไม่มี tasks')
  const cats = doc.cats.filter((c) => c && c.id)
  const events = []
  for (const t of doc.tasks) {
    const body = taskToEvent(t)
    if (body) events.push({ taskId: String(t.id), calKey: calKeyFor(t, cats), body })
  }
  const calendars = cats.map((c) => ({ key: String(c.id), name: String(c.name || 'ประเภท').trim(), color: c.color }))
  if (events.some((e) => e.calKey === OTHER_KEY)) calendars.push(OTHER_CAL)
  return { calendars, events }
}

// ---------- เทียบกับของที่อยู่ใน Google ----------
const toEpoch = (dt) => Date.parse(/(Z|[+-]\d{2}:\d{2})$/.test(dt) ? dt : dt + TZ_OFFSET)
const when = (x) => (x && x.date ? `D:${x.date}` : x && x.dateTime ? `T:${toEpoch(x.dateTime)}` : '-')

export const sameEvent = (g, body) =>
  (g.summary || '') === body.summary &&
  (g.description || '') === body.description &&
  when(g.start) === when(body.start) &&
  when(g.end) === when(body.end)

const taskIdOf = (e) => (e.extendedProperties && e.extendedProperties.private ? e.extendedProperties.private.cdTask : undefined)

// desired: [{ taskId, calKey, body }]
// existing: [{ calKey, id, summary, description, start, end, extendedProperties }]
export function planEvents(desired, existing) {
  const groups = new Map()
  for (const e of existing) {
    const id = taskIdOf(e)
    if (!id) continue // event ที่ไม่ได้มาจากแอป — ไม่แตะ
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id).push(e)
  }
  const plan = { insert: [], update: [], move: [], remove: [], unchanged: 0 }
  for (const d of desired) {
    const found = groups.get(d.taskId) || []
    groups.delete(d.taskId)
    if (!found.length) {
      plan.insert.push(d)
      continue
    }
    const keep = found.find((e) => e.calKey === d.calKey) || found[0]
    for (const e of found) if (e !== keep) plan.remove.push({ calKey: e.calKey, eventId: e.id })
    const same = sameEvent(keep, d.body)
    if (keep.calKey !== d.calKey) {
      plan.move.push({ taskId: d.taskId, eventId: keep.id, fromCalKey: keep.calKey, toCalKey: d.calKey, body: d.body, needsUpdate: !same })
    } else if (!same) {
      plan.update.push({ taskId: d.taskId, calKey: d.calKey, eventId: keep.id, body: d.body })
    } else {
      plan.unchanged++
    }
  }
  for (const rest of groups.values()) for (const e of rest) plan.remove.push({ calKey: e.calKey, eventId: e.id })
  return plan
}

// กันพลาด: ข้อมูลว่างเปล่าแต่ใน Google มีหลายรายการ น่าจะอ่านไฟล์ผิด ไม่ใช่ผู้ใช้ลบทุกงาน
export const tooManyDeletes = (desiredCount, existingCount) => desiredCount === 0 && existingCount > 5

// ---------- ปฏิทิน ----------
export const calDescription = (key) => `สร้างโดยแอปปฏิทินงาน (Calendar_dashboard) — งานในปฏิทินนี้จะถูกเขียนทับจากแอป\n${MARK}${key}`
export const catKeyFromDescription = (desc) => {
  const m = typeof desc === 'string' && desc.match(/calendar-dashboard:cat=(\S+)/)
  return m ? m[1] : null
}

const HEX_RE = /^#[0-9a-f]{6}$/i
export const textColorFor = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.6 ? '#000000' : '#ffffff'
}

// desired: [{ key, name, color }] · existing: [{ key, id, summary, color }]
export function planCalendars(desired, existing) {
  const byKey = {}
  const remove = []
  for (const c of existing) {
    if (byKey[c.key]) remove.push({ id: c.id, key: c.key }) // ซ้ำ
    else byKey[c.key] = c.id
  }
  const want = new Set(desired.map((c) => c.key))
  for (const c of existing) {
    if (byKey[c.key] === c.id && !want.has(c.key) && c.key !== OTHER_KEY) {
      remove.push({ id: c.id, key: c.key })
      delete byKey[c.key]
    }
  }
  const create = []
  const rename = []
  const recolor = []
  for (const d of desired) {
    const id = byKey[d.key]
    if (!id) create.push(d)
    else {
      const cur = existing.find((c) => c.id === id)
      if (cur && cur.summary !== d.name) rename.push({ id, key: d.key, name: d.name })
      if (cur && HEX_RE.test(d.color || '') && String(cur.color || '').toLowerCase() !== d.color.toLowerCase()) {
        recolor.push({ id, key: d.key, color: d.color })
      }
    }
  }
  return { create, rename, recolor, remove, byKey }
}
