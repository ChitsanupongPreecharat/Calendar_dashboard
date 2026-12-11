// เทสต์สคริปต์ Apps Script ทั้งไฟล์ (ที่ build แล้ว) กับ Google Calendar จำลองในหน่วยความจำ
import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { parse } from 'acorn'
import { buildGas } from '../scripts/build-gas.mjs'

// Calendar advanced service จำลอง: เก็บปฏิทิน/รายการปฏิทิน/event ไว้ใน Map
function fakeGoogle({ withCalendar = true } = {}) {
  let n = 0
  const cals = new Map()
  const notFound = () => { throw new Error('API call failed with error: Not Found') }
  const Calendar = {
    CalendarList: {
      list: () => ({ items: [...cals.values()].map((c) => ({ id: c.id, summary: c.summary, description: c.description, backgroundColor: c.bg })) }),
      patch: (res, id, opt) => {
        assert.equal(opt?.colorRgbFormat, true)
        const c = cals.get(id) || notFound()
        c.bg = res.backgroundColor
        c.fg = res.foregroundColor
        return c
      },
    },
    Calendars: {
      insert: (res) => { const c = { id: `cal${++n}`, ...res, bg: '#9fe1e7', events: new Map() }; cals.set(c.id, c); return c },
      patch: (res, id) => Object.assign(cals.get(id) || notFound(), res),
      remove: (id) => { cals.get(id) || notFound(); cals.delete(id) },
    },
    Events: {
      list: (id) => ({ items: [...(cals.get(id) || notFound()).events.values()] }),
      insert: (res, id) => { const e = { id: `ev${++n}`, status: 'confirmed', ...res }; (cals.get(id) || notFound()).events.set(e.id, e); return e },
      update: (res, id, eid) => { const c = cals.get(id); if (!c?.events.has(eid)) notFound(); c.events.set(eid, { id: eid, status: 'confirmed', ...res }) },
      move: (id, eid, to) => { const e = cals.get(id).events.get(eid) || notFound(); cals.get(id).events.delete(eid); cals.get(to).events.set(eid, e) },
      remove: (id, eid) => { const c = cals.get(id); if (!c?.events.has(eid)) notFound(); c.events.delete(eid) },
    },
  }
  const store = new Map()
  const ctx = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => store.get(k) ?? null, setProperty: (k, v) => store.set(k, v), deleteProperty: (k) => store.delete(k) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => ({ body: JSON.parse(s) }) }) },
    Utilities: { sleep: () => {} },
    Logger: { log: () => {} },
    ...(withCalendar ? { Calendar } : {}),
  }
  vm.createContext(ctx)
  vm.runInContext(buildGas().code, ctx)
  const post = (body) => ctx.doPost({ postData: { contents: JSON.stringify(body) } }).body
  const view = () => [...cals.values()].map((c) => ({
    name: c.summary, color: c.bg,
    events: [...c.events.values()].map((e) => `${e.extendedProperties.private.cdTask}:${e.summary}@${e.start.date || e.start.dateTime}`).sort(),
  }))
  return { post, view, ctx }
}

const KEY = 'k'.repeat(32)
const cats = [{ id: 'work', name: 'งาน', color: '#3b6fe0' }, { id: 'meeting', name: 'ประชุม', color: '#e0782f' }]
const T = (o) => ({ id: 'a', title: 'A', notes: '', date: '2026-12-11', time: '', end: '', category: 'work', priority: 'normal', kind: 'task', done: false, ...o })

test('จับคู่แล้วซิงก์: สร้างปฏิทินตามประเภทพร้อมสี และ event ครบ', () => {
  const g = fakeGoogle()
  assert.equal(g.post({ action: 'pair', key: KEY }).ok, true)
  const res = g.post({ action: 'sync', key: KEY, doc: { cats, tasks: [T(), T({ id: 'b', time: '09:00', category: 'meeting' }), T({ id: 'c', date: '' })] } })
  assert.equal(res.ok, true, res.error)
  assert.deepEqual(res.result.calendars, { created: 2, renamed: 0, recolored: 0, removed: 0 })
  assert.equal(res.result.events.added, 2)
  assert.deepEqual(g.view(), [
    { name: 'งาน', color: '#3b6fe0', events: ['a:A@2026-12-11'] },
    { name: 'ประชุม', color: '#e0782f', events: ['b:A@2026-12-11T09:00:00'] },
  ])
  // รันซ้ำด้วยข้อมูลเดิม → ไม่มีอะไรเปลี่ยน
  const again = g.post({ action: 'sync', key: KEY, doc: { cats, tasks: [T(), T({ id: 'b', time: '09:00', category: 'meeting' })] } })
  assert.deepEqual(again.result.events, { added: 0, updated: 0, moved: 0, removed: 0, unchanged: 2 })
})

test('เปลี่ยนสี/ชื่อประเภท ย้ายประเภท ติ๊กเสร็จ ลบงาน ลบประเภท', () => {
  const g = fakeGoogle()
  g.post({ action: 'pair', key: KEY })
  g.post({ action: 'sync', key: KEY, doc: { cats, tasks: [T(), T({ id: 'b', category: 'meeting' })] } })
  const cats2 = [{ ...cats[0], color: '#10a37f' }, { ...cats[1], name: 'ประชุมทีม' }]
  const res = g.post({ action: 'sync', key: KEY, doc: { cats: cats2, tasks: [T({ category: 'meeting', done: true })] } })
  assert.deepEqual(res.result.calendars, { created: 0, renamed: 1, recolored: 1, removed: 0 })
  assert.deepEqual(res.result.events, { added: 0, updated: 0, moved: 1, removed: 1, unchanged: 0 })
  assert.deepEqual(g.view(), [
    { name: 'งาน', color: '#10a37f', events: [] },
    { name: 'ประชุมทีม', color: '#e0782f', events: ['a:✓ A@2026-12-11'] },
  ])
  const res3 = g.post({ action: 'sync', key: KEY, doc: { cats: [cats2[0]], tasks: [T({ category: 'meeting' })] } })
  assert.equal(res3.result.calendars.removed, 1)
  assert.deepEqual(g.view().map((c) => [c.name, c.events]), [['งาน', []], ['อื่นๆ', ['a:A@2026-12-11']]])
})

test('รหัสไม่ตรง / จับคู่ซ้ำด้วยรหัสอื่น → ปฏิเสธ', () => {
  const g = fakeGoogle()
  assert.equal(g.post({ action: 'sync', key: KEY, doc: { cats, tasks: [] } }).code, 'key')
  g.post({ action: 'pair', key: KEY })
  assert.equal(g.post({ action: 'sync', key: 'x'.repeat(32), doc: { cats, tasks: [] } }).code, 'key')
  assert.equal(g.post({ action: 'pair', key: 'x'.repeat(32) }).code, 'paired')
  assert.equal(g.post({ action: 'pair', key: 'short' }).code, 'bad-key')
  g.ctx.resetPairing()
  assert.equal(g.post({ action: 'pair', key: 'x'.repeat(32) }).ok, true)
})

test('ยังไม่ได้เพิ่ม Google Calendar API → บอกให้เพิ่ม', () => {
  const g = fakeGoogle({ withCalendar: false })
  assert.equal(g.post({ action: 'pair', key: KEY }).code, 'service')
})

test('ข้อมูลว่างแต่ใน Google มีงานเยอะ → หยุด ไม่ลบทิ้ง', () => {
  const g = fakeGoogle()
  g.post({ action: 'pair', key: KEY })
  const tasks = Array.from({ length: 8 }, (_, i) => T({ id: `t${i}` }))
  g.post({ action: 'sync', key: KEY, doc: { cats, tasks } })
  const res = g.post({ action: 'sync', key: KEY, doc: { cats, tasks: [] } })
  assert.equal(res.ok, false)
  assert.match(res.error, /หยุดไว้ก่อน/)
  assert.equal(g.view()[0].events.length, 8)
})

test('JSON เสีย → ตอบ error ไม่พัง', () => {
  const g = fakeGoogle()
  assert.equal(g.ctx.doPost({ postData: { contents: '{oops' } }).body.code, 'bad-request')
})

test('โค้ดที่รวมแล้วเป็น ES2017 (Apps Script ไม่รับ ?. ?? 60_000 {...obj})', () => {
  assert.doesNotThrow(() => parse(buildGas().code, { ecmaVersion: 2017 }))
})
