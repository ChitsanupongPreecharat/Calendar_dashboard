// ---------- ส่วนที่ทำงานใน Google Apps Script ----------
// แอปส่งข้อมูลงานทั้งหมดมาที่นี่ (doPost) → สร้าง/แก้/ลบ event ในปฏิทินของบัญชีนี้ให้ตรงกับแอป
// ใช้ "Google Calendar API" ในเมนู Services (Calendar.*) จึงไม่ต้องตั้งค่าอะไรใน Google Cloud

const KEY_PROP = 'CD_PAIR_KEY'
const MAX_TRIES = 4
const TIME_BUDGET_MS = 4.5 * 60 * 1000 // web app รันได้ไม่เกิน 6 นาที เหลือไว้ส่งคำตอบ

// รันเองในหน้า Apps Script: ขออนุญาตใช้ปฏิทิน และตรวจว่าเพิ่ม Google Calendar API แล้ว
function checkSetup() {
  if (typeof Calendar === 'undefined') throw new Error('ยังไม่ได้เพิ่ม Google Calendar API: กด Services (+) ทางซ้าย → เลือก Google Calendar API → Add')
  const n = (Calendar.CalendarList.list({ maxResults: 250 }).items || []).length
  Logger.log('พร้อมแล้ว ✓ (เห็นปฏิทิน ' + n + ' อัน) ต่อไป: Deploy → New deployment → Web app')
}

function doGet() {
  return json_({ ok: true, app: 'calendar-dashboard', version: SCRIPT_VERSION, paired: !!props_().getProperty(KEY_PROP) })
}

function doPost(e) {
  let req
  try {
    req = JSON.parse(e.postData.contents)
  } catch (err) {
    return json_({ ok: false, code: 'bad-request', error: 'คำขอไม่ใช่ JSON' })
  }
  const p = props_()
  const saved = p.getProperty(KEY_PROP)
  if (req.action === 'pair') {
    if (!/^[A-Za-z0-9_-]{24,}$/.test(req.key || '')) return json_({ ok: false, code: 'bad-key', error: 'รหัสจับคู่ไม่ถูกต้อง' })
    if (saved && saved !== req.key) {
      return json_({ ok: false, code: 'paired', error: 'สคริปต์นี้จับคู่กับแอปไว้แล้ว ถ้าจะจับคู่ใหม่ ให้รันฟังก์ชัน resetPairing ในหน้า Apps Script ก่อน' })
    }
    p.setProperty(KEY_PROP, req.key)
  } else if (!saved || saved !== req.key) {
    return json_({ ok: false, code: 'key', error: 'รหัสเชื่อมต่อไม่ตรงกับสคริปต์ ให้เชื่อมต่อใหม่ในหน้าตั้งค่าของแอป' })
  }
  if (typeof Calendar === 'undefined') {
    return json_({ ok: false, code: 'service', error: 'ยังไม่ได้เพิ่ม Google Calendar API ในเมนู Services ของ Apps Script' })
  }
  if (!req.doc) return json_({ ok: true, version: SCRIPT_VERSION })

  const lock = LockService.getScriptLock()
  if (!lock.tryLock(60 * 1000)) return json_({ ok: false, code: 'busy', error: 'มีการซิงก์อื่นทำงานอยู่ จะลองใหม่ให้' })
  try {
    return json_({ ok: true, version: SCRIPT_VERSION, result: syncDoc_(req.doc) })
  } catch (err) {
    return json_({ ok: false, code: 'sync', error: String((err && err.message) || err) })
  } finally {
    lock.releaseLock()
  }
}

// รันเองถ้าจะจับคู่กับแอปใหม่ (เช่นรหัสเชื่อมต่อหาย)
function resetPairing() {
  props_().deleteProperty(KEY_PROP)
  Logger.log('ยกเลิกการจับคู่แล้ว ไปกด "เชื่อมต่อ" ในแอปใหม่ได้เลย')
}

function props_() {
  return PropertiesService.getScriptProperties()
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)
}

// เรียก API ซ้ำเมื่อโดน rate limit หรือ Google ขัดข้องชั่วคราว
function call_(fn) {
  for (let i = 0; ; i++) {
    try {
      return fn()
    } catch (err) {
      const m = String((err && err.message) || err)
      if (i < MAX_TRIES && /rate limit|quota|backend error|internal error|unavailable|try again/i.test(m)) {
        Utilities.sleep(1000 * Math.pow(2, i))
        continue
      }
      throw err
    }
  }
}

function listAll_(fn) {
  const items = []
  let pageToken
  do {
    const r = call_(() => fn(pageToken))
    for (const x of r.items || []) items.push(x)
    pageToken = r.nextPageToken
  } while (pageToken)
  return items
}

function syncDoc_(doc) {
  const started = Date.now()
  const desired = buildDesired(doc)
  const r = {
    calendars: { created: 0, renamed: 0, recolored: 0, removed: 0 },
    events: { added: 0, updated: 0, moved: 0, removed: 0, unchanged: 0 },
    failed: 0,
    errors: [],
    incomplete: false,
  }
  // ทำทีละรายการ: ล้มเหลวก็นับไว้แล้วทำรายการต่อไป, ใกล้หมดเวลาก็หยุดแล้วให้แอปส่งมาอีกรอบ
  const tryOp = (fn) => {
    if (Date.now() - started > TIME_BUDGET_MS) {
      r.incomplete = true
      return false
    }
    try {
      call_(fn)
      return true
    } catch (err) {
      const m = String((err && err.message) || err)
      if (/not found|has been deleted/i.test(m)) return true // ถูกลบไปแล้ว
      r.failed++
      if (r.errors.length < 5) r.errors.push(m)
      return false
    }
  }
  const setColor = (id, color) =>
    tryOp(() => Calendar.CalendarList.patch({ backgroundColor: color, foregroundColor: textColorFor(color) }, id, { colorRgbFormat: true }))

  // 1) ปฏิทิน: ประเภทละ 1 อัน สีตรงกับในแอป
  const calList = listAll_((pageToken) => Calendar.CalendarList.list({ minAccessRole: 'owner', showHidden: true, maxResults: 250, pageToken }))
  const existingCals = calList
    .map((c) => ({ key: catKeyFromDescription(c.description), id: c.id, summary: c.summary, color: c.backgroundColor }))
    .filter((c) => c.key)
  const cp = planCalendars(desired.calendars, existingCals)
  for (const c of cp.create) {
    const made = call_(() => Calendar.Calendars.insert({ summary: c.name, description: calDescription(c.key), timeZone: TZ }))
    cp.byKey[c.key] = made.id
    r.calendars.created++
    if (/^#[0-9a-f]{6}$/i.test(c.color || '')) setColor(made.id, c.color)
  }
  for (const c of cp.rename) if (tryOp(() => Calendar.Calendars.patch({ summary: c.name }, c.id))) r.calendars.renamed++
  for (const c of cp.recolor) if (setColor(c.id, c.color)) r.calendars.recolored++
  for (const c of cp.remove) if (tryOp(() => Calendar.Calendars.remove(c.id))) r.calendars.removed++

  // 2) event
  const existing = []
  for (const key of Object.keys(cp.byKey)) {
    const id = cp.byKey[key]
    const items = listAll_((pageToken) =>
      Calendar.Events.list(id, {
        maxResults: 2500,
        showDeleted: false,
        pageToken,
        fields: 'nextPageToken,items(id,status,summary,description,start,end,extendedProperties)',
      }),
    )
    for (const e of items) if (e.status !== 'cancelled') existing.push(Object.assign({}, e, { calKey: key }))
  }
  if (tooManyDeletes(desired.events.length, existing.length)) {
    throw new Error('ข้อมูลที่ส่งมาไม่มีงานที่มีวันที่เลย แต่ใน Google มี ' + existing.length + ' รายการ — หยุดไว้ก่อนเพื่อไม่ให้ลบทั้งหมด')
  }
  const ep = planEvents(desired.events, existing)
  const cal = (k) => cp.byKey[k]
  r.events.unchanged = ep.unchanged
  for (const x of ep.remove) if (tryOp(() => Calendar.Events.remove(cal(x.calKey), x.eventId))) r.events.removed++
  for (const x of ep.move) {
    const ok = tryOp(() => {
      Calendar.Events.move(cal(x.fromCalKey), x.eventId, cal(x.toCalKey))
      if (x.needsUpdate) Calendar.Events.update(x.body, cal(x.toCalKey), x.eventId)
    })
    if (ok) r.events.moved++
  }
  for (const x of ep.update) if (tryOp(() => Calendar.Events.update(x.body, cal(x.calKey), x.eventId))) r.events.updated++
  for (const x of ep.insert) if (tryOp(() => Calendar.Events.insert(x.body, cal(x.calKey)))) r.events.added++
  return r
}
