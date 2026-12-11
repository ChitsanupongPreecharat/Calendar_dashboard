// ส่งงานไป Google Calendar ผ่าน Google Apps Script ในบัญชี Google ของผู้ใช้เอง (โค้ดอยู่ที่ gas/)
//
// - แอปส่งงานทั้งหมด (snapshot) ไปที่ Web app ของสคริปต์ แล้วสคริปต์สร้าง/แก้/ลบ event ให้ตรงกัน
// - ส่งหลังข้อมูลขึ้น GitHub แล้ว รอ 5 วินาทีเพื่อรวมการแก้หลายครั้งติดกัน
// - ส่งไม่สำเร็จ (ออฟไลน์/ปิดแอปก่อน) จะค้างไว้ แล้วส่งตอนเปิดแอปหรือกลับมาออนไลน์ครั้งถัดไป
// - ลิงก์ + รหัสจับคู่ ({ url, key }) เก็บในไฟล์ข้อมูล (private repo) ทุกเครื่องจึงใช้ร่วมกันได้

export const SCRIPT_FILE = 'google-apps-script.js' // สร้างตอน build จาก gas/ (scripts/build-gas.mjs)
export const SCRIPT_VERSION = import.meta.env.VITE_GAS_VERSION || ''
export const APPS_SCRIPT_HOME = 'https://script.google.com/home'
export const SYNCSELECT_URL = 'https://calendar.google.com/calendar/syncselect'
export const WEBAPP_RE = /^https:\/\/script\.google\.com\/(macros|a\/macros\/[^/]+)\/s\/[\w-]{20,}\/exec\/?$/

const RESULT_KEY = 'calendar-dashboard:gcal-last'
const PENDING_KEY = 'calendar-dashboard:gcal-pending'
const DEBOUNCE_MS = 5_000
const KEEPALIVE_MAX = 60_000 // fetch keepalive ส่งได้ไม่เกิน 64KB

export const newPairKey = () => {
  const b = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// ส่งเฉพาะข้อมูลที่ใช้สร้าง event (ไม่ส่งงานที่ลบแล้ว)
export const snapshot = (doc) => ({
  cats: (doc.cats || []).map(({ id, name, color }) => ({ id, name, color })),
  tasks: (doc.tasks || [])
    .filter((t) => !t.deleted)
    .map(({ id, title, notes, date, time, end, category, priority, kind, done }) => ({ id, title, notes, date, time, end, category, priority, kind, done })),
})

// Content-Type text/plain = ไม่มี preflight จึงเรียก Apps Script จากเว็บได้ตรงๆ
export async function postToScript(url, body, { keepalive = false } = {}) {
  const payload = JSON.stringify(body)
  let r
  try {
    r = await fetch(url, { method: 'POST', body: payload, keepalive: keepalive && payload.length < KEEPALIVE_MAX, cache: 'no-store' })
  } catch {
    const e = new Error(navigator.onLine
      ? 'ติดต่อสคริปต์ไม่ได้ — ตรวจว่า Deploy เป็น Web app และตั้ง Who has access: Anyone'
      : 'ออฟไลน์อยู่ จะส่งให้เมื่อกลับมาออนไลน์')
    e.network = true
    throw e
  }
  let j
  try {
    j = await r.json()
  } catch {
    throw new Error(r.ok ? 'สคริปต์ตอบกลับไม่ถูกต้อง — ตรวจว่าใช้ลิงก์ Web app (ลงท้าย /exec) และตั้ง Who has access: Anyone' : `สคริปต์ตอบ HTTP ${r.status}`)
  }
  if (!j.ok) {
    const e = new Error(j.error || 'สคริปต์แจ้งข้อผิดพลาด')
    e.code = j.code
    throw e
  }
  return j
}

// ผลการส่งล่าสุดของเครื่องนี้ { state: 'ok'|'error', at, result?, error?, version? }
export const lastResult = () => {
  try { return JSON.parse(localStorage.getItem(RESULT_KEY)) } catch { return null }
}

export function createGcalPusher({ getGcal, getDoc }) {
  let timer = null
  let running = null
  let again = false
  const listeners = new Set()

  const setPending = (on) => {
    try { on ? localStorage.setItem(PENDING_KEY, '1') : localStorage.removeItem(PENDING_KEY) } catch { /* โหมดส่วนตัว */ }
  }
  const isPending = () => {
    try { return !!localStorage.getItem(PENDING_KEY) } catch { return false }
  }
  const emit = (st) => {
    if (st.state !== 'sending') {
      try { localStorage.setItem(RESULT_KEY, JSON.stringify(st)) } catch { /* เต็ม */ }
    }
    listeners.forEach((fn) => fn(st))
  }
  const schedule = (delay) => {
    clearTimeout(timer)
    timer = setTimeout(() => send(), delay)
  }

  async function send(opts = {}) {
    clearTimeout(timer)
    timer = null
    const g = getGcal()
    if (!g?.url) return setPending(false)
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      emit({ state: 'sending', at: Date.now() })
      try {
        const j = await postToScript(g.url, { action: 'sync', key: g.key, doc: snapshot(getDoc()) }, opts)
        setPending(false)
        emit({ state: 'ok', at: Date.now(), result: j.result, version: j.version })
        if (j.result?.incomplete) again = true // งานเยอะจนหมดเวลา → ส่งต่ออีกรอบ
      } catch (e) {
        emit({ state: 'error', at: Date.now(), error: e.message, code: e.code || '' })
        if (e.code === 'busy') again = true
        else if (!e.network) setPending(false) // ตั้งค่าผิด → ไม่ลองซ้ำเอง (กดส่งใหม่ในหน้าตั้งค่าได้)
      }
    })()
    try {
      await running
    } finally {
      running = null
      if (again) {
        again = false
        schedule(2_000)
      }
    }
  }

  return {
    // เรียกหลังข้อมูลขึ้น GitHub สำเร็จ
    kick(delay = DEBOUNCE_MS) {
      if (!getGcal()?.url) return
      setPending(true)
      schedule(delay)
    },
    sendNow: () => send(),
    // เปิดแอป / กลับมาออนไลน์: ถ้ามีรอบที่ค้างจากครั้งก่อน ส่งเลย
    resume() {
      if (!timer && !running && isPending() && getGcal()?.url) schedule(1_500)
    },
    // กำลังสลับแอป/ปิดหน้า: ถ้ารออยู่ ส่งทันที
    flush() {
      if (timer) send({ keepalive: true })
    },
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
}
