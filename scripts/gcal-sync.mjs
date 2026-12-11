// ซิงก์งานจาก calendar-data.json ไป Google Calendar (รันบน GitHub Actions: .github/workflows/gcal-sync.yml)
//
// ใช้ service account ของ Google (ไม่มี token หมดอายุ) สร้างปฏิทินแยกตามประเภท แล้วแชร์ให้อีเมลใน GCAL_SHARE_WITH
// ทุกรอบจะเทียบ event ใน Google กับงานในไฟล์ แล้วสร้าง/แก้/ย้าย/ลบให้ตรงกัน
//
// repo นี้เป็น public log ของ Actions ทุกคนอ่านได้ → พิมพ์แค่ตัวเลข ห้ามพิมพ์ชื่องานหรือรายละเอียด
//
// ใช้: node scripts/gcal-sync.mjs <calendar-data.json> [--dry-run]
// env: GCAL_SERVICE_ACCOUNT  (JSON key ทั้งไฟล์)
//      GCAL_SHARE_WITH       (อีเมล Google ที่จะแชร์ปฏิทินให้ คั่นด้วย , ได้)

import { readFileSync } from 'node:fs'
import { createSign } from 'node:crypto'
import {
  TZ, buildDesired, planCalendars, planEvents, tooManyDeletes, calDescription, catKeyFromDescription,
} from './gcal-lib.mjs'

const API = 'https://www.googleapis.com/calendar/v3'
const SCOPE = 'https://www.googleapis.com/auth/calendar'
const CONCURRENCY = 3

const args = process.argv.slice(2)
const DRY = args.includes('--dry-run')
const file = args.find((a) => !a.startsWith('--'))

const fail = (msg) => {
  console.error(`::error::${msg}`)
  process.exit(1)
}

// ---------- ล็อกอินด้วย service account (JWT → access token) ----------
const b64url = (x) => Buffer.from(x).toString('base64url')

async function accessToken(sa) {
  const now = Math.floor(Date.now() / 1000)
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: sa.token_uri, iat: now, exp: now + 3600 }))
  const sig = createSign('RSA-SHA256').update(`${head}.${claims}`).sign(sa.private_key).toString('base64url')
  const r = await fetch(sa.token_uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claims}.${sig}` }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.access_token) fail(`ล็อกอิน Google ไม่สำเร็จ (HTTP ${r.status} ${j.error || ''}) — ตรวจ GCAL_SERVICE_ACCOUNT และเปิด Google Calendar API ในโปรเจกต์แล้วหรือยัง`)
  return j.access_token
}

// ---------- เรียก API (retry เมื่อโดน rate limit / server error) ----------
let token = ''
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function api(method, path, { query, body, okStatus = [] } = {}) {
  const url = new URL(API + path)
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined) url.searchParams.set(k, v)
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (r.ok) return r.status === 204 ? null : r.json()
    if (okStatus.includes(r.status)) return null
    const j = await r.json().catch(() => ({}))
    const reason = j.error?.errors?.[0]?.reason || j.error?.status || ''
    const retry = r.status === 429 || r.status >= 500 || (r.status === 403 && /rateLimit|userRateLimit|quotaExceeded/i.test(reason))
    if (retry && attempt < 5) {
      await sleep(1000 * 2 ** attempt + Math.random() * 500)
      continue
    }
    const e = new Error(`${method} ${path.split('/')[1] || ''}: HTTP ${r.status} ${reason}`.trim())
    e.status = r.status
    throw e
  }
}

async function listAll(path, query) {
  const items = []
  let pageToken
  do {
    const j = await api('GET', path, { query: { ...query, pageToken } })
    items.push(...(j.items || []))
    pageToken = j.nextPageToken
  } while (pageToken)
  return items
}

// ทำงานทีละ CONCURRENCY รายการ เก็บจำนวนที่ล้มเหลว
async function runAll(list, fn) {
  let failed = 0
  const errors = new Map()
  let i = 0
  const worker = async () => {
    while (i < list.length) {
      const item = list[i++]
      try {
        await fn(item)
      } catch (e) {
        failed++
        errors.set(e.message, (errors.get(e.message) || 0) + 1)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, worker))
  for (const [msg, n] of errors) console.error(`::warning::${msg} (${n} ครั้ง)`)
  return failed
}

const enc = encodeURIComponent

// ---------- main ----------
if (!file) fail('ต้องระบุไฟล์ข้อมูล เช่น node scripts/gcal-sync.mjs data/calendar-data.json')
let sa
try {
  sa = JSON.parse(process.env.GCAL_SERVICE_ACCOUNT || '')
} catch {
  fail('GCAL_SERVICE_ACCOUNT ไม่ใช่ JSON — ให้วางเนื้อหาไฟล์ key ทั้งไฟล์ (ที่ขึ้นต้นด้วย { "type": "service_account" ...)')
}
if (!sa?.client_email || !sa?.private_key) fail('GCAL_SERVICE_ACCOUNT ไม่มี client_email / private_key')
sa.token_uri ||= 'https://oauth2.googleapis.com/token'
const shareWith = (process.env.GCAL_SHARE_WITH || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)

let doc
try {
  doc = JSON.parse(readFileSync(file, 'utf8'))
} catch (e) {
  fail(`อ่านไฟล์ข้อมูลไม่ได้: ${e.code || 'JSON ผิดรูปแบบ'}`)
}
let desired
try {
  desired = buildDesired(doc)
} catch (e) {
  fail(e.message)
}

token = await accessToken(sa)
console.log(`service account: ${sa.client_email}${DRY ? ' (dry-run ไม่เขียนอะไร)' : ''}`)

// 1) ปฏิทิน
const calList = await listAll('/users/me/calendarList', { minAccessRole: 'owner', showHidden: 'true' })
const existingCals = calList
  .map((c) => ({ key: catKeyFromDescription(c.description), id: c.id, summary: c.summary }))
  .filter((c) => c.key)
const cp = planCalendars(desired.calendars, existingCals)
let failed = 0
if (!DRY) {
  for (const c of cp.create) {
    const made = await api('POST', '/calendars', { body: { summary: c.name, description: calDescription(c.key), timeZone: TZ } })
    cp.byKey[c.key] = made.id
  }
  failed += await runAll(cp.rename, (c) => api('PATCH', `/calendars/${enc(c.id)}`, { body: { summary: c.name } }))
  failed += await runAll(cp.remove, (c) => api('DELETE', `/calendars/${enc(c.id)}`, { okStatus: [404, 410] }))
}
console.log(`ปฏิทิน: ${Object.keys(cp.byKey).length} (สร้างใหม่ ${cp.create.length}, เปลี่ยนชื่อ ${cp.rename.length}, ลบ ${cp.remove.length})`)

// 2) แชร์ให้อีเมลของผู้ใช้ (สิทธิ์ owner → ขึ้นใน "ปฏิทินของฉัน" และซิงก์ไป iPhone ได้)
const calIds = Object.entries(cp.byKey).filter(([, id]) => id)
if (!shareWith.length) {
  console.log('::warning::ยังไม่ได้ตั้งตัวแปร GCAL_SHARE_WITH — ปฏิทินยังไม่ได้แชร์ให้ใคร')
} else if (!DRY) {
  let shared = 0
  failed += await runAll(calIds, async ([, id]) => {
    const rules = await listAll(`/calendars/${enc(id)}/acl`)
    for (const email of shareWith) {
      const rule = rules.find((r) => r.scope?.type === 'user' && r.scope.value?.toLowerCase() === email)
      if (rule?.role === 'owner') continue
      if (rule) await api('PATCH', `/calendars/${enc(id)}/acl/${enc(rule.id)}`, { body: { role: 'owner' } })
      else await api('POST', `/calendars/${enc(id)}/acl`, { query: { sendNotifications: 'true' }, body: { role: 'owner', scope: { type: 'user', value: email } } })
      shared++
    }
  })
  if (shared) console.log(`แชร์ปฏิทินใหม่ ${shared} รายการ — เปิดอีเมลแล้วกด "Add this calendar"`)
}

// 3) event
const existing = []
for (const [key, id] of calIds) {
  if (DRY && !id) continue
  const items = await listAll(`/calendars/${enc(id)}/events`, {
    maxResults: '2500',
    showDeleted: 'false',
    fields: 'nextPageToken,items(id,status,summary,description,start,end,extendedProperties)',
  })
  for (const e of items) if (e.status !== 'cancelled') existing.push({ ...e, calKey: key })
}
if (tooManyDeletes(desired.events.length, existing.length)) {
  fail(`ไฟล์ข้อมูลไม่มีงานที่มีวันที่เลย แต่ใน Google มี ${existing.length} รายการ — หยุดไว้ก่อนเพื่อไม่ให้ลบทั้งหมด`)
}
const ep = planEvents(desired.events, existing)
console.log(`event: เพิ่ม ${ep.insert.length}, แก้ ${ep.update.length}, ย้ายประเภท ${ep.move.length}, ลบ ${ep.remove.length}, ไม่เปลี่ยน ${ep.unchanged}`)

if (!DRY) {
  const calId = (key) => cp.byKey[key]
  failed += await runAll(ep.remove, (x) => api('DELETE', `/calendars/${enc(calId(x.calKey))}/events/${enc(x.eventId)}`, { okStatus: [404, 410] }))
  failed += await runAll(ep.move, async (x) => {
    await api('POST', `/calendars/${enc(calId(x.fromCalKey))}/events/${enc(x.eventId)}/move`, { query: { destination: calId(x.toCalKey) } })
    if (x.needsUpdate) await api('PUT', `/calendars/${enc(calId(x.toCalKey))}/events/${enc(x.eventId)}`, { body: x.body })
  })
  failed += await runAll(ep.update, (x) => api('PUT', `/calendars/${enc(calId(x.calKey))}/events/${enc(x.eventId)}`, { body: x.body }))
  failed += await runAll(ep.insert, (x) => api('POST', `/calendars/${enc(calId(x.calKey))}/events`, { body: x.body }))
}

if (failed) fail(`ทำไม่สำเร็จ ${failed} รายการ — รอบถัดไปจะลองใหม่ให้เอง`)
console.log('เสร็จ ✓')
