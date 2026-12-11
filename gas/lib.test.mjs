// เทสต์ส่วนแปลงงานเป็น event และส่วนเทียบความต่าง — รัน: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  OTHER_KEY, taskToEvent, calKeyFor, buildDesired, sameEvent, planEvents, planCalendars, catKeyFromDescription, calDescription, tooManyDeletes, textColorFor,
} from './lib.mjs'

const cats = [
  { id: 'work', name: 'งาน', color: '#3b6fe0' },
  { id: 'meeting', name: 'ประชุม', color: '#e0782f' },
]
const T = (o) => ({ id: 'a1', title: 'ส่งเอกสาร', notes: '', date: '2026-12-11', time: '', end: '', category: 'work', priority: 'normal', kind: 'task', done: false, ...o })

test('งานไม่มีเวลา = event ทั้งวัน (end = วันถัดไป)', () => {
  const e = taskToEvent(T())
  assert.deepEqual(e.start, { date: '2026-12-11' })
  assert.deepEqual(e.end, { date: '2026-12-12' })
  assert.equal(e.summary, 'ส่งเอกสาร')
  assert.equal(e.extendedProperties.private.cdTask, 'a1')
})

test('ข้ามเดือน/ปีของ event ทั้งวัน', () => {
  assert.deepEqual(taskToEvent(T({ date: '2026-12-31' })).end, { date: '2027-01-01' })
})

test('มีเวลาเริ่มและจบ ใช้เขตเวลา Asia/Bangkok', () => {
  const e = taskToEvent(T({ time: '09:30', end: '11:00' }))
  assert.deepEqual(e.start, { dateTime: '2026-12-11T09:30:00', timeZone: 'Asia/Bangkok' })
  assert.deepEqual(e.end, { dateTime: '2026-12-11T11:00:00', timeZone: 'Asia/Bangkok' })
})

test('ไม่มีเวลาจบ หรือเวลาจบไม่หลังเวลาเริ่ม = ยาว 1 ชั่วโมง', () => {
  assert.equal(taskToEvent(T({ time: '09:30' })).end.dateTime, '2026-12-11T10:30:00')
  assert.equal(taskToEvent(T({ time: '09:30', end: '09:00' })).end.dateTime, '2026-12-11T10:30:00')
  assert.equal(taskToEvent(T({ time: '09:30', end: '09:30' })).end.dateTime, '2026-12-11T10:30:00')
})

test('เริ่ม 23:30 ไม่มีเวลาจบ = จบ 00:30 ของวันถัดไป', () => {
  assert.equal(taskToEvent(T({ date: '2026-12-31', time: '23:30' })).end.dateTime, '2027-01-01T00:30:00')
})

test('ไม่มีวันที่ หรือวันที่/เวลาผิดรูปแบบ = ไม่ส่ง', () => {
  assert.equal(taskToEvent(T({ date: '' })), null)
  assert.equal(taskToEvent(T({ date: '11/12/2026' })), null)
  assert.equal(taskToEvent(T({ deleted: true })), null)
  // เวลาผิดรูปแบบ → ถือเป็นงานทั้งวัน
  assert.deepEqual(taskToEvent(T({ time: '9.30' })).start, { date: '2026-12-11' })
})

test('งานเสร็จขึ้นต้นด้วย ✓ งานสำคัญขึ้นต้นด้วย ❗ ชื่อว่างใช้ (ไม่มีชื่อ)', () => {
  assert.equal(taskToEvent(T({ done: true })).summary, '✓ ส่งเอกสาร')
  assert.equal(taskToEvent(T({ priority: 'high' })).summary, '❗ ส่งเอกสาร')
  assert.equal(taskToEvent(T({ priority: 'high', done: true })).summary, '✓ ส่งเอกสาร')
  assert.equal(taskToEvent(T({ kind: 'note', done: true })).summary, 'ส่งเอกสาร')
  assert.equal(taskToEvent(T({ title: '  ' })).summary, '(ไม่มีชื่อ)')
})

test('รายละเอียดงาน → description', () => {
  assert.equal(taskToEvent(T({ notes: ' ลิงก์ https://x ' })).description, 'ลิงก์ https://x')
  assert.equal(taskToEvent(T()).description, '')
})

test('ประเภทที่ถูกลบไปแล้ว → ปฏิทิน อื่นๆ', () => {
  assert.equal(calKeyFor(T(), cats), 'work')
  assert.equal(calKeyFor(T({ category: 'gone' }), cats), OTHER_KEY)
  assert.equal(calKeyFor(T({ category: undefined }), cats), OTHER_KEY)
})

test('buildDesired: ทุกประเภทได้ปฏิทิน อื่นๆ มีเมื่อจำเป็น ข้ามงานที่ลบ/ไม่มีวัน', () => {
  const d = buildDesired({ cats, tasks: [T(), T({ id: 'b', category: 'gone' }), T({ id: 'c', date: '' }), { id: 'd', deleted: true, updatedAt: 'x' }] })
  assert.deepEqual(d.calendars.map((c) => c.key), ['work', 'meeting', OTHER_KEY])
  assert.deepEqual(d.events.map((e) => [e.taskId, e.calKey]), [['a1', 'work'], ['b', OTHER_KEY]])
  const d2 = buildDesired({ cats, tasks: [T()] })
  assert.deepEqual(d2.calendars.map((c) => c.key), ['work', 'meeting'])
})

test('ข้อมูลไม่มีรายการประเภท → โยน error (กันลบปฏิทินทิ้งหมด)', () => {
  assert.throws(() => buildDesired({ tasks: [] }), /ประเภท/)
  assert.throws(() => buildDesired({ cats }), /tasks/)
})

test('sameEvent: เวลาเดียวกันแต่เขียน offset ต่างกัน ถือว่าเหมือน', () => {
  const body = taskToEvent(T({ time: '09:00', end: '10:00' }))
  const fromGoogle = { summary: 'ส่งเอกสาร', start: { dateTime: '2026-12-11T02:00:00Z' }, end: { dateTime: '2026-12-11T10:00:00+07:00', timeZone: 'Asia/Bangkok' } }
  assert.equal(sameEvent(fromGoogle, body), true)
})

test('sameEvent: เปลี่ยนชื่อ / รายละเอียด / ทั้งวัน↔มีเวลา / เวลา ถือว่าต่าง', () => {
  const body = taskToEvent(T({ time: '09:00' }))
  const g = { summary: 'ส่งเอกสาร', start: { dateTime: '2026-12-11T09:00:00+07:00' }, end: { dateTime: '2026-12-11T10:00:00+07:00' } }
  assert.equal(sameEvent(g, body), true)
  assert.equal(sameEvent({ ...g, summary: 'อื่น' }, body), false)
  assert.equal(sameEvent({ ...g, description: 'x' }, body), false)
  assert.equal(sameEvent({ ...g, start: { date: '2026-12-11' }, end: { date: '2026-12-12' } }, body), false)
  assert.equal(sameEvent({ ...g, end: { dateTime: '2026-12-11T11:00:00+07:00' } }, body), false)
})

const ev = (o) => ({ calKey: 'work', id: 'e1', summary: 'ส่งเอกสาร', start: { date: '2026-12-11' }, end: { date: '2026-12-12' }, extendedProperties: { private: { cdTask: 'a1' } }, ...o })

test('planEvents: สร้าง / ไม่เปลี่ยน / แก้', () => {
  const desired = buildDesired({ cats, tasks: [T(), T({ id: 'b', title: 'ใหม่' })] }).events
  const p = planEvents(desired, [ev()])
  assert.deepEqual(p.insert.map((x) => x.taskId), ['b'])
  assert.equal(p.update.length, 0)
  assert.equal(p.unchanged, 1)
  const p2 = planEvents(desired.slice(0, 1), [ev({ summary: 'เก่า' })])
  assert.deepEqual(p2.update.map((x) => [x.eventId, x.calKey]), [['e1', 'work']])
})

test('planEvents: ย้ายประเภท = move ไปปฏิทินใหม่ (แก้ด้วยถ้าข้อมูลต่าง)', () => {
  const desired = buildDesired({ cats, tasks: [T({ category: 'meeting' })] }).events
  const p = planEvents(desired, [ev()])
  assert.deepEqual(p.move.map((x) => [x.eventId, x.fromCalKey, x.toCalKey, x.needsUpdate]), [['e1', 'work', 'meeting', false]])
  assert.equal(p.insert.length + p.update.length + p.remove.length, 0)
})

test('planEvents: event ซ้ำของงานเดียวกัน → เก็บตัวที่อยู่ปฏิทินถูกไว้ ลบที่เหลือ', () => {
  const desired = buildDesired({ cats, tasks: [T({ category: 'meeting' })] }).events
  const p = planEvents(desired, [ev({ id: 'x' }), ev({ id: 'y', calKey: 'meeting' }), ev({ id: 'z', calKey: 'meeting' })])
  assert.equal(p.move.length, 0)
  assert.equal(p.unchanged, 1)
  assert.deepEqual(p.remove.map((x) => x.eventId).sort(), ['x', 'z'])
})

test('planEvents: งานที่ถูกลบ → ลบ event · event ที่ไม่ได้มาจากแอป → ไม่แตะ', () => {
  const p = planEvents([], [ev(), ev({ id: 'mine', extendedProperties: undefined })])
  assert.deepEqual(p.remove.map((x) => x.eventId), ['e1'])
})

test('tooManyDeletes: ไม่มีงานเหลือแต่ใน Google มีหลายรายการ → หยุด', () => {
  assert.equal(tooManyDeletes(0, 10), true)
  assert.equal(tooManyDeletes(0, 3), false)
  assert.equal(tooManyDeletes(5, 100), false)
})

test('calendar description มีรหัสประเภท และอ่านกลับได้', () => {
  assert.equal(catKeyFromDescription(calDescription('work')), 'work')
  assert.equal(catKeyFromDescription('ปฏิทินของฉัน'), null)
  assert.equal(catKeyFromDescription(undefined), null)
})

test('planCalendars: สร้างที่ขาด เปลี่ยนชื่อ ลบของประเภทที่ถูกลบ แต่ไม่ลบ อื่นๆ', () => {
  const desired = [{ key: 'work', name: 'งานหลัก' }, { key: 'meeting', name: 'ประชุม' }]
  const existing = [
    { key: 'work', id: 'c1', summary: 'งาน' },
    { key: 'study', id: 'c2', summary: 'เรียน' },
    { key: OTHER_KEY, id: 'c3', summary: 'อื่นๆ' },
  ]
  const p = planCalendars(desired, existing)
  assert.deepEqual(p.create.map((c) => c.key), ['meeting'])
  assert.deepEqual(p.rename, [{ id: 'c1', key: 'work', name: 'งานหลัก' }])
  assert.deepEqual(p.remove.map((c) => c.id), ['c2'])
  assert.deepEqual(Object.keys(p.byKey).sort(), [OTHER_KEY, 'work'])
})

test('planCalendars: ปฏิทินซ้ำของประเภทเดียวกัน → เก็บอันแรก ลบอันที่เหลือ', () => {
  const p = planCalendars([{ key: 'work', name: 'งาน' }], [{ key: 'work', id: 'c1', summary: 'งาน' }, { key: 'work', id: 'c9', summary: 'งาน' }])
  assert.equal(p.byKey.work, 'c1')
  assert.deepEqual(p.remove.map((c) => c.id), ['c9'])
})

test('planCalendars: สีปฏิทินไม่ตรงกับสีประเภท → ตั้งสีใหม่ (ไม่สนตัวพิมพ์เล็ก/ใหญ่)', () => {
  const desired = [{ key: 'work', name: 'งาน', color: '#3b6fe0' }, { key: 'meeting', name: 'ประชุม', color: '#e0782f' }]
  const existing = [{ key: 'work', id: 'c1', summary: 'งาน', color: '#3B6FE0' }, { key: 'meeting', id: 'c2', summary: 'ประชุม', color: '#9fe1e7' }]
  const p = planCalendars(desired, existing)
  assert.deepEqual(p.recolor, [{ id: 'c2', key: 'meeting', color: '#e0782f' }])
})

test('planCalendars: ปฏิทินที่สร้างใหม่ต้องได้สีด้วย / สีผิดรูปแบบไม่ตั้ง', () => {
  const p = planCalendars([{ key: 'work', name: 'งาน', color: '#3b6fe0' }, { key: 'x', name: 'X', color: 'red' }], [{ key: 'x', id: 'c9', summary: 'X', color: '#000000' }])
  assert.deepEqual(p.create, [{ key: 'work', name: 'งาน', color: '#3b6fe0' }])
  assert.deepEqual(p.recolor, [])
})

test('textColorFor: พื้นเข้มใช้ตัวอักษรขาว พื้นอ่อนใช้ดำ', () => {
  assert.equal(textColorFor('#3b6fe0'), '#ffffff')
  assert.equal(textColorFor('#f5e663'), '#000000')
})
