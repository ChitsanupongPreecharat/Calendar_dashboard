// สั่ง GitHub Actions (.github/workflows/gcal-sync.yml) ให้ส่งงานไป Google Calendar
//
// - หลังข้อมูลขึ้น GitHub แล้ว รอ 5 วินาที (รวมการแก้หลายครั้งติดกัน) แล้วสั่งรัน workflow
// - ใช้ token แยก (actionsToken ใน vault) ที่มีสิทธิ์แค่ Actions ของ repo เว็บนี้
// - ถ้าไม่มี token หรือสั่งไม่สำเร็จ GitHub ก็ยังส่งให้เองทุก 15 นาที

const API = 'https://api.github.com'
const WORKFLOW = 'gcal-sync.yml'
const PENDING_KEY = 'calendar-dashboard:gcal-pending'
const DEBOUNCE_MS = 5_000

// เว็บอยู่ที่ name.github.io/Calendar_dashboard → name/Calendar_dashboard
const pagesRepo = () => {
  const m = location.hostname.match(/^([^.]+)\.github\.io$/i)
  const seg = location.pathname.split('/').filter(Boolean)[0]
  return m && seg ? `${m[1]}/${seg}` : ''
}

export const appRepoOf = (cfg) => cfg.appRepo || pagesRepo() || `${cfg.owner}/Calendar_dashboard`
export const canDispatch = (cfg) => !!cfg.actionsToken
export const actionsUrl = (cfg) => `https://github.com/${appRepoOf(cfg)}/actions/workflows/${WORKFLOW}`
export const guideUrl = (cfg) => `https://github.com/${appRepoOf(cfg)}#google-calendar`
export const SYNCSELECT_URL = 'https://calendar.google.com/calendar/syncselect'

async function call(cfg, path, { method = 'GET', body, keepalive = false } = {}) {
  let r
  try {
    r = await fetch(`${API}/repos/${appRepoOf(cfg)}${path}`, {
      method,
      cache: 'no-store',
      keepalive,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(cfg.actionsToken ? { Authorization: `Bearer ${cfg.actionsToken}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    const e = new Error('เชื่อมต่อ GitHub ไม่ได้ (ออฟไลน์?)')
    e.network = true
    throw e
  }
  if (r.ok) return r.status === 204 ? null : r.json()
  let msg = ''
  try { msg = (await r.json()).message } catch { /* ไม่มี body */ }
  const e = new Error(
    r.status === 401 ? 'token สั่งซิงก์ (CAL_ACTIONS_TOKEN) ไม่ถูกต้องหรือหมดอายุ'
      : r.status === 403 ? 'token สั่งซิงก์ไม่มีสิทธิ์ Actions: Read and write'
        : r.status === 404 ? 'ไม่พบ workflow gcal-sync (ยังไม่ได้ push โค้ด หรือ token ไม่ได้เลือก repo นี้)'
          : msg || `HTTP ${r.status}`,
  )
  e.status = r.status
  throw e
}

export const dispatchNow = (cfg, opts) =>
  call(cfg, `/actions/workflows/${WORKFLOW}/dispatches`, { method: 'POST', body: { ref: 'main' }, ...opts })

// รอบล่าสุดของ workflow → { state, at, url } หรือ null ถ้ายังไม่เคยรัน
export async function lastRun(cfg) {
  let j
  try {
    j = await call(cfg, `/actions/workflows/${WORKFLOW}/runs?per_page=1`)
  } catch (e) {
    if (e.status === 404) return null
    throw e
  }
  const run = j.workflow_runs?.[0]
  if (!run) return null
  const state = run.status !== 'completed' ? 'running' : run.conclusion
  return { state, at: run.run_started_at || run.created_at, url: run.html_url }
}

export function createGcalTrigger(cfg) {
  let timer = null
  const enabled = canDispatch(cfg)
  const setPending = (on) => {
    try { on ? localStorage.setItem(PENDING_KEY, '1') : localStorage.removeItem(PENDING_KEY) } catch { /* โหมดส่วนตัว */ }
  }
  const isPending = () => {
    try { return !!localStorage.getItem(PENDING_KEY) } catch { return false }
  }

  const fire = async (opts) => {
    clearTimeout(timer)
    timer = null
    if (!navigator.onLine) return // ค้างไว้ ส่งตอนกลับมาออนไลน์
    try {
      await dispatchNow(cfg, opts)
      setPending(false)
    } catch (e) {
      // token ใช้ไม่ได้ → ไม่ต้องลองซ้ำ (รอบสำรองทุก 15 นาทียังทำงาน)
      if (!e.network) setPending(false)
      console.warn('สั่งส่งงานไป Google Calendar ไม่สำเร็จ:', e.message)
    }
  }

  return {
    enabled,
    // เรียกหลังข้อมูลขึ้น GitHub สำเร็จ
    kick(delay = DEBOUNCE_MS) {
      if (!enabled) return
      setPending(true)
      clearTimeout(timer)
      timer = setTimeout(fire, delay)
    },
    // เปิดแอป / กลับมาออนไลน์: ถ้ามีรอบที่ค้างจากครั้งก่อน ส่งเลย
    resume() {
      if (enabled && !timer && isPending()) timer = setTimeout(fire, 1_000)
    },
    // กำลังสลับแอป/ปิดหน้า: ถ้ารออยู่ ส่งทันที (keepalive ให้ส่งได้แม้หน้าปิด)
    flush() {
      if (timer) fire({ keepalive: true })
    },
  }
}
