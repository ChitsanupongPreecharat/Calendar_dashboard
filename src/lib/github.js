// เก็บข้อมูลเป็นไฟล์ JSON ใน private repo บน GitHub (ผ่าน GitHub REST API)
//
// - ทุกการแก้ไขจะบันทึกในเครื่องก่อน (localStorage) แล้วค่อยส่งขึ้น GitHub ภายในไม่กี่วินาที
// - ถ้าแก้จากหลายเครื่อง จะรวมข้อมูลรายงาน: งานที่แก้ล่าสุด (updatedAt) ชนะ
// - งานที่ลบจะเก็บเป็น "tombstone" ไว้ 90 วัน เพื่อให้เครื่องอื่นรู้ว่าถูกลบ
// - ออฟไลน์ก็ใช้ได้ พอกลับมาออนไลน์จะซิงก์ให้เอง

import { DEFAULT_CATS, newId } from './local'
import { createGcalPusher } from './gcal'

const API = 'https://api.github.com'
const CFG_KEY = 'calendar-dashboard:github'
const CACHE_KEY = 'calendar-dashboard:github-cache'
const TOMBSTONE_DAYS = 90
const POLL_MS = 5_000 // เช็กข้อมูลใหม่จากเครื่องอื่นทุก 5 วินาที (ขณะเปิดแอปอยู่)
const ERROR_BACKOFF_MS = 60_000

// ---------- ตั้งค่าการเชื่อมต่อ (เก็บเฉพาะในเบราว์เซอร์เครื่องนี้) ----------
export const DEFAULT_BRANCH = 'data'
export const DEFAULT_PATH = 'calendar-data.json'

export const readConfig = () => {
  try {
    const c = JSON.parse(localStorage.getItem(CFG_KEY))
    return c?.token && c?.owner && c?.repo ? c : null
  } catch {
    return null
  }
}
export const saveConfig = (c) => localStorage.setItem(CFG_KEY, JSON.stringify(c))
export const clearConfig = () => {
  localStorage.removeItem(CFG_KEY)
  localStorage.removeItem(CACHE_KEY)
}

// เดาชื่อ repo จาก URL ของ GitHub Pages เช่น name.github.io/Calendar_dashboard → name/Calendar_dashboard
export const guessRepo = () => {
  const m = location.hostname.match(/^([^.]+)\.github\.io$/i)
  const seg = location.pathname.split('/').filter(Boolean)[0]
  return m && seg ? `${m[1]}/${seg}` : ''
}

export const fileUrl = (c) => `https://github.com/${c.owner}/${c.repo}/blob/${c.branch}/${c.path}`
export const historyUrl = (c) => `https://github.com/${c.owner}/${c.repo}/commits/${c.branch}/${c.path}`

// ---------- เรียก API ----------
const encPath = (p) => p.split('/').map(encodeURIComponent).join('/')

async function gh(cfg, path, opts = {}) {
  let r
  try {
    r = await fetch(API + path, {
      ...opts,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${cfg.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      },
    })
  } catch {
    const e = new Error('เชื่อมต่อ GitHub ไม่ได้ (ออฟไลน์?)')
    e.network = true
    throw e
  }
  if (!r.ok) {
    let msg = ''
    try { msg = (await r.json()).message } catch { /* ไม่มี body */ }
    const e = new Error(msg || `HTTP ${r.status}`)
    e.status = r.status
    throw e
  }
  return r.status === 204 ? null : r.json()
}

const explain = (e) => {
  if (e.network) return e.message
  if (e.status === 401) return 'token ไม่ถูกต้อง หมดอายุ หรือถูกยกเลิกแล้ว'
  if (e.status === 403 && /rate limit/i.test(e.message)) return 'เรียก GitHub ถี่เกินไป รอสักครู่แล้วลองใหม่'
  if (e.status === 403) return 'token ไม่มีสิทธิ์เขียน repo นี้ (ต้องให้สิทธิ์ Contents: Read and write)'
  if (e.status === 404) return 'ไม่พบ repo หรือ token ไม่มีสิทธิ์เข้าถึง repo นี้'
  return e.message
}

// UTF-8 <-> base64 (ข้อความภาษาไทย)
const b64encode = (str) => {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
const b64decode = (b64) => {
  const bin = atob(b64.replace(/\s/g, ''))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

// ตรวจ token + repo และเตรียม branch สำหรับเก็บข้อมูล — คืนค่า config ที่พร้อมใช้
export async function connect({ token, repoFull, branch = DEFAULT_BRANCH, path = DEFAULT_PATH }) {
  const [owner, repo] = repoFull.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').split('/')
  if (!owner || !repo) throw new Error('ใส่ชื่อ repo ในรูปแบบ ชื่อผู้ใช้/ชื่อrepo')
  const cfg = { token: token.trim(), owner, repo, branch: branch.trim() || DEFAULT_BRANCH, path: path.trim() || DEFAULT_PATH }

  let info
  try {
    info = await gh(cfg, `/repos/${owner}/${repo}`)
  } catch (e) {
    throw new Error(explain(e))
  }
  if (!info.private) {
    throw new Error(`repo ${info.full_name} เป็น public ทุกคนจะอ่านข้อมูลงานได้ ให้ตั้งเป็น private ก่อน หรือใช้ private repo อื่นเก็บข้อมูล`)
  }
  cfg.owner = info.owner.login
  cfg.repo = info.name

  // มี branch สำหรับข้อมูลหรือยัง ถ้ายังไม่มีให้สร้างจาก branch หลัก
  try {
    await gh(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/ref/heads/${encPath(cfg.branch)}`)
  } catch (e) {
    if (e.status !== 404) throw new Error(explain(e))
    let base
    try {
      base = await gh(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/ref/heads/${encPath(info.default_branch)}`)
    } catch (e2) {
      if (e2.status === 409) throw new Error('repo นี้ยังว่างอยู่ ให้ push โค้ดหรือสร้างไฟล์ README ใน repo ก่อน แล้วค่อยเชื่อมต่อ')
      throw new Error(explain(e2))
    }
    try {
      await gh(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/refs`, {
        method: 'POST',
        body: JSON.stringify({ ref: `refs/heads/${cfg.branch}`, sha: base.object.sha }),
      })
    } catch (e3) {
      throw new Error('สร้าง branch สำหรับเก็บข้อมูลไม่ได้: ' + explain(e3))
    }
  }
  return cfg
}

// ---------- รวมข้อมูลจากสองฝั่ง ----------
// gcal = ลิงก์สคริปต์ Google Calendar ({ url, key }) เก็บในไฟล์ข้อมูลเพื่อให้ทุกเครื่องใช้ร่วมกัน
const EMPTY_DOC = () => ({ tasks: [], cats: DEFAULT_CATS, catsUpdatedAt: 0, gcal: null, gcalUpdatedAt: 0 })

export function mergeDocs(a, b) {
  const map = new Map()
  for (const t of [...(a.tasks || []), ...(b.tasks || [])]) {
    const cur = map.get(t.id)
    if (!cur || String(t.updatedAt || '') > String(cur.updatedAt || '')) map.set(t.id, t)
  }
  const cutoff = new Date(Date.now() - TOMBSTONE_DAYS * 864e5).toISOString()
  const tasks = [...map.values()].filter((t) => !(t.deleted && String(t.updatedAt) < cutoff))
  const bNewer = (b.catsUpdatedAt || 0) > (a.catsUpdatedAt || 0)
  const gNewer = (b.gcalUpdatedAt || 0) > (a.gcalUpdatedAt || 0)
  return {
    tasks,
    cats: bNewer ? b.cats : a.cats,
    catsUpdatedAt: Math.max(a.catsUpdatedAt || 0, b.catsUpdatedAt || 0),
    gcal: (gNewer ? b.gcal : a.gcal) || null,
    gcalUpdatedAt: Math.max(a.gcalUpdatedAt || 0, b.gcalUpdatedAt || 0),
  }
}

const serialize = (d) => ({
  app: 'calendar-dashboard',
  version: 1,
  catsUpdatedAt: d.catsUpdatedAt || 0,
  cats: d.cats,
  // ใส่เฉพาะเมื่อเคยตั้งค่า Google Calendar (ไฟล์เดิมจะได้ไม่เปลี่ยน)
  ...(d.gcalUpdatedAt ? { gcalUpdatedAt: d.gcalUpdatedAt, gcal: d.gcal || null } : {}),
  tasks: [...d.tasks].sort((x, y) => (x.id < y.id ? -1 : 1)),
})
const sameDoc = (x, y) => JSON.stringify(serialize(x)) === JSON.stringify(serialize(y))

// ตอนเชื่อมต่อครั้งแรก: เอางานที่เคยเก็บในเครื่องนี้ไปรวมด้วย
export function seedCache(cfg, local) {
  const key = `${cfg.owner}/${cfg.repo}@${cfg.branch}:${cfg.path}`
  let doc = { tasks: [], cats: local.cats || DEFAULT_CATS, catsUpdatedAt: 0 }
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY))
    if (c?.key === key) doc = c.doc
  } catch { /* ไม่มี cache */ }
  const stamp = new Date().toISOString()
  const tasks = (local.tasks || []).map((t) => ({ ...t, updatedAt: t.updatedAt || stamp }))
  doc = mergeDocs(doc, { tasks, cats: doc.cats, catsUpdatedAt: 0 })
  localStorage.setItem(CACHE_KEY, JSON.stringify({ key, doc, dirty: tasks.length > 0 }))
}

// ---------- store ----------
export function createGithubStore(cfg) {
  const cacheKey = `${cfg.owner}/${cfg.repo}@${cfg.branch}:${cfg.path}`
  const base = `/repos/${cfg.owner}/${cfg.repo}/contents/${encPath(cfg.path)}`

  let doc = EMPTY_DOC()
  let hasCache = false
  let dirty = false
  let rev = 0
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY))
    if (c?.key === cacheKey && Array.isArray(c.doc?.tasks)) {
      doc = c.doc
      dirty = !!c.dirty
      hasCache = true
    }
  } catch { /* ไม่มี cache */ }

  let cbs = {}
  let status = { state: 'idle', at: null, error: '', pending: dirty }
  // ส่งงานต่อไป Google Calendar หลังข้อมูลขึ้น GitHub แล้ว
  const gcal = createGcalPusher({ getGcal: () => doc.gcal, getDoc: () => doc })
  let timer = null
  let running = null
  let again = false
  let lastErrorAt = 0

  const setStatus = (s) => {
    status = { ...status, ...s, pending: dirty }
    cbs.onStatus?.(status)
  }
  const persist = () => {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ key: cacheKey, doc, dirty }))
    } catch { /* พื้นที่เต็ม */ }
  }
  const schedule = (ms = 400) => {
    clearTimeout(timer)
    timer = setTimeout(sync, ms)
  }
  const touch = () => {
    rev++
    dirty = true
    persist()
    setStatus({})
    schedule()
  }
  const now = () => new Date().toISOString()

  async function fetchRemote() {
    try {
      const f = await gh(cfg, `${base}?ref=${encodeURIComponent(cfg.branch)}`)
      // ไฟล์ใหญ่กว่า 1MB API จะไม่ส่ง content มา ต้องดึงผ่าน blob แทน
      const b64 = f.content || (await gh(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/blobs/${f.sha}`)).content
      const data = JSON.parse(b64decode(b64))
      return {
        data: {
          tasks: data.tasks || [],
          cats: data.cats?.length ? data.cats : DEFAULT_CATS,
          catsUpdatedAt: data.catsUpdatedAt || 0,
          gcal: data.gcal || null,
          gcalUpdatedAt: data.gcalUpdatedAt || 0,
        },
        sha: f.sha,
      }
    } catch (e) {
      if (e.status === 404) return { data: null, sha: null }
      throw e
    }
  }

  async function syncOnce() {
    const startRev = rev
    const snapshot = doc
    const { data: remote, sha } = await fetchRemote()
    const merged = remote ? mergeDocs(snapshot, remote) : snapshot
    if (!remote || !sameDoc(merged, remote)) {
      await gh(cfg, base, {
        method: 'PUT',
        body: JSON.stringify({
          message: `อัปเดตงาน ${new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })}`,
          content: b64encode(JSON.stringify(serialize(merged), null, 1)),
          branch: cfg.branch,
          ...(sha ? { sha } : {}),
        }),
      })
      gcal.kick()
    }
    // ระหว่างรอ API อาจมีการแก้ไขเพิ่ม → รวมกับของล่าสุดอีกที
    const before = doc
    doc = mergeDocs(doc, merged)
    if (rev === startRev) dirty = false
    else schedule(500)
    hasCache = true
    persist()
    if (!sameDoc(before, doc)) cbs.onReload?.()
  }

  async function sync() {
    clearTimeout(timer)
    if (running) {
      again = true
      return running
    }
    if (!navigator.onLine) {
      setStatus({ state: 'offline' })
      return
    }
    // เช็กเบื้องหลังทุก 5 วินาทีไม่ต้องโชว์ "กำลังซิงก์" ให้กะพริบ — โชว์เฉพาะตอนมีของรอส่ง
    if (dirty || status.state !== 'ok') setStatus({ state: 'syncing' })
    running = (async () => {
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          await syncOnce()
          lastErrorAt = 0
          setStatus({ state: 'ok', at: Date.now(), error: '' })
          return
        } catch (e) {
          // 409/422 = มีเครื่องอื่นเขียนไฟล์พร้อมกัน → ดึงใหม่แล้วรวมอีกรอบ
          if ((e.status === 409 || e.status === 422) && attempt < 3) continue
          lastErrorAt = Date.now()
          setStatus({ state: e.network ? 'offline' : 'error', error: explain(e) })
          if (e.status === 401) cbs.onAuthError?.()
          return
        }
      }
    })()
    try {
      await running
    } finally {
      running = null
      if (again) {
        again = false
        schedule(300)
      }
    }
  }

  const live = () => doc.tasks.filter((t) => !t.deleted)

  return {
    mode: 'github',
    cfg,
    gcal,
    getGcal: () => doc.gcal || null,
    // เชื่อมต่อ/ยกเลิกสคริปต์ Google Calendar (ซิงก์ไปทุกเครื่อง)
    async saveGcal(g) {
      doc = { ...doc, gcal: g, gcalUpdatedAt: Date.now() }
      touch()
    },
    getStatus: () => status,
    syncNow: () => sync(),

    async loadAll() {
      if (!hasCache) await sync()
      return { tasks: live(), cats: doc.cats?.length ? doc.cats : DEFAULT_CATS }
    },

    async createTask(t) {
      const ts = now()
      const task = { ...t, id: t.id || newId(), createdAt: t.createdAt || ts, updatedAt: ts }
      delete task.deleted
      doc = { ...doc, tasks: [...doc.tasks.filter((x) => x.id !== task.id), task] }
      touch()
      return task
    },

    async createMany(list) {
      const ts = now()
      const created = list.map((t) => ({ ...t, id: newId(), createdAt: t.createdAt || ts, updatedAt: ts }))
      doc = { ...doc, tasks: [...doc.tasks, ...created] }
      touch()
      return created
    },

    async updateTask(id, patch) {
      const old = doc.tasks.find((x) => x.id === id && !x.deleted)
      if (!old) throw new Error('ไม่พบงานนี้ (อาจถูกลบจากเครื่องอื่น)')
      const task = { ...old, ...patch, updatedAt: now() }
      doc = { ...doc, tasks: doc.tasks.map((x) => (x.id === id ? task : x)) }
      touch()
      return task
    },

    async deleteTask(id) {
      doc = { ...doc, tasks: doc.tasks.map((x) => (x.id === id ? { id, deleted: true, updatedAt: now() } : x)) }
      touch()
    },

    async saveCats(cats) {
      doc = { ...doc, cats, catsUpdatedAt: Date.now() }
      touch()
    },

    // เริ่มซิงก์: ตอนเปิดแอป, ทุก 5 วินาที, ตอนกลับมาที่แอป และตอนกลับมาออนไลน์
    subscribe(_userId, callbacks) {
      cbs = callbacks
      cbs.onStatus?.(status)
      sync()
      gcal.resume()
      // ดึงข้อมูลใหม่: ทุก 5 วินาทีขณะเปิดหน้าอยู่ (ถ้าเพิ่ง error ให้เว้น 1 นาที กันโดน rate limit)
      const poll = setInterval(() => {
        if (document.visibilityState !== 'visible') return
        if (lastErrorAt && Date.now() - lastErrorAt < ERROR_BACKOFF_MS) return
        sync()
      }, POLL_MS)
      // กลับมาที่แอป (สลับแอปบน iPad, เปิดฝาโน้ตบุ๊ก, กลับมาที่แท็บ) → ดึงทันที
      const onVis = () => {
        if (document.visibilityState === 'visible') sync()
        else {
          if (dirty) sync() // กำลังสลับแอป/ปิดจอ ส่งที่ค้างก่อน
          gcal.flush()
        }
      }
      const onFocus = () => sync()
      const onOnline = () => { sync(); gcal.resume() }
      const onStorage = (e) => {
        if (e.key !== CACHE_KEY) return
        try {
          const c = JSON.parse(e.newValue)
          if (c?.key === cacheKey) { doc = mergeDocs(doc, c.doc); cbs.onReload?.() }
        } catch { /* ข้าม */ }
      }
      document.addEventListener('visibilitychange', onVis)
      window.addEventListener('focus', onFocus)
      window.addEventListener('pageshow', onFocus)
      window.addEventListener('online', onOnline)
      window.addEventListener('storage', onStorage)
      return () => {
        cbs = {}
        clearInterval(poll)
        clearTimeout(timer)
        document.removeEventListener('visibilitychange', onVis)
        window.removeEventListener('focus', onFocus)
        window.removeEventListener('pageshow', onFocus)
        window.removeEventListener('online', onOnline)
        window.removeEventListener('storage', onStorage)
      }
    },
  }
}
