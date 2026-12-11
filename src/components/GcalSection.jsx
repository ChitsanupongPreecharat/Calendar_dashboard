import { useEffect, useState } from 'react'
import { IconCalendar } from './Icons'
import {
  APPS_SCRIPT_HOME, SCRIPT_FILE, SCRIPT_VERSION, SYNCSELECT_URL, WEBAPP_RE, lastResult, newPairKey, postToScript,
} from '../lib/gcal'

const fmt = (ms) => new Date(ms).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const summary = (res) => {
  const e = res?.events
  if (!e) return ''
  const parts = [['เพิ่ม', e.added], ['แก้', e.updated + e.moved], ['ลบ', e.removed]].filter(([, n]) => n > 0)
  return parts.length ? ` (${parts.map(([l, n]) => `${l} ${n}`).join(' · ')})` : ' (ไม่มีอะไรเปลี่ยน)'
}

const describe = (st) => {
  if (!st) return ['', 'ยังไม่ได้ส่งจากเครื่องนี้ — แก้งานหรือกด "ส่งทั้งหมด"']
  if (st.state === 'sending') return ['', 'กำลังส่ง…']
  if (st.state === 'ok') {
    const r = st.result || {}
    if (r.failed) return ['err', `ส่งแล้วแต่ไม่สำเร็จ ${r.failed} รายการ (${fmt(st.at)}): ${r.errors?.[0] || ''}`]
    return ['ok', `ส่งล่าสุด ${fmt(st.at)} ✓${summary(r)}${r.incomplete ? ' — ยังเหลือ กำลังส่งต่อ' : ''}`]
  }
  return ['err', `ส่งไม่สำเร็จ (${fmt(st.at)}): ${st.error}`]
}

// ปุ่มคัดลอกโค้ด Apps Script (โหลดโค้ดไว้ก่อน เพื่อให้คัดลอกได้ทันทีตอนแตะ — Safari ต้องการแบบนี้)
function CopyScript({ notify, label = 'คัดลอกโค้ดสคริปต์' }) {
  const [code, setCode] = useState('')
  useEffect(() => {
    fetch(SCRIPT_FILE, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then(setCode).catch(() => {})
  }, [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      notify('คัดลอกโค้ดแล้ว ไปวางใน Apps Script ได้เลย')
    } catch {
      notify('คัดลอกไม่ได้ — กด "เปิดดูโค้ด" แล้วคัดลอกเอง', true)
    }
  }
  return (
    <>
      <button type="button" className="btn primary sm" onClick={copy} disabled={!code}>{label}</button>
      <a className="btn ghost sm" href={SCRIPT_FILE} target="_blank" rel="noreferrer">เปิดดูโค้ด</a>
    </>
  )
}

// ตั้งค่า → Google Calendar: ขั้นตอนติดตั้งสคริปต์ / สถานะการส่ง
export default function GcalSection({ store, cats, notify }) {
  const gcal = store.getGcal()
  const [st, setSt] = useState(lastResult)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => store.gcal.subscribe(setSt), [store])

  const connect = async (e) => {
    e.preventDefault()
    const u = url.trim()
    if (/\/dev\/?$/.test(u)) return notify('ลิงก์นี้ลงท้าย /dev ใช้ไม่ได้ — ให้ใช้ Web app URL ที่ลงท้าย /exec จากหน้า Deploy', true)
    if (!WEBAPP_RE.test(u)) return notify('ลิงก์ไม่ถูกต้อง — ต้องเป็น Web app URL รูปแบบ https://script.google.com/macros/s/…/exec', true)
    setBusy(true)
    try {
      const key = newPairKey()
      await postToScript(u, { action: 'pair', key })
      await store.saveGcal({ url: u.replace(/\/$/, ''), key })
      notify('เชื่อมต่อแล้ว กำลังส่งงานทั้งหมดไป Google Calendar…')
      setUrl('')
      store.gcal.sendNow()
    } catch (err) {
      notify('เชื่อมต่อไม่สำเร็จ: ' + err.message, true)
    } finally {
      setBusy(false)
    }
  }

  const disconnect = async () => {
    if (!confirm('ยกเลิกการเชื่อมต่อ Google Calendar ทุกเครื่อง?\nปฏิทินที่สร้างไว้ใน Google จะยังอยู่ แต่จะไม่อัปเดตอีก')) return
    await store.saveGcal(null)
    notify('ยกเลิกการเชื่อมต่อแล้ว')
  }

  if (!gcal?.url) {
    return (
      <div className="gcal-setup">
        <p className="hint">
          ส่งงานไปขึ้น Google Calendar อัตโนมัติ (แยกปฏิทินและสีตามประเภท) เพื่อให้วิดเจ็ตปฏิทินบน iPhone เห็นงาน
          ใช้สคริปต์ในบัญชี Google ของคุณเอง ไม่ต้องสมัครอะไรเพิ่ม · ตั้งค่าบนคอมครั้งเดียว ประมาณ 5 นาที
        </p>
        <ol className="gcal-steps">
          <li>
            <div className="row-actions"><CopyScript notify={notify} /></div>
          </li>
          <li>
            เปิด <a href={APPS_SCRIPT_HOME} target="_blank" rel="noreferrer">script.google.com</a> → <b>New project</b> →
            ลบโค้ดเดิมทั้งหมด แล้ววางโค้ด → กด 💾 Save
          </li>
          <li>ทางซ้ายกด <b>Services ＋</b> → เลือก <b>Google Calendar API</b> → <b>Add</b></li>
          <li>
            ด้านบนเลือกฟังก์ชัน <b>checkSetup</b> → <b>Run</b> → อนุญาตสิทธิ์
            (ถ้าขึ้น “Google hasn’t verified this app” กด <b>Advanced → Go to … (unsafe) → Allow</b> — เป็นสคริปต์ของคุณเอง)
          </li>
          <li>
            <b>Deploy → New deployment</b> → ⚙ เลือก <b>Web app</b> → Execute as: <b>Me</b> · Who has access: <b>Anyone</b> →
            <b> Deploy</b> → คัดลอก <b>Web app URL</b>
          </li>
          <li>
            วางลิงก์ที่นี่แล้วกดเชื่อมต่อ (ทำเครื่องเดียวพอ เครื่องอื่นจะได้ไปด้วย)
            <form className="gcal-connect" onSubmit={connect}>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/…/exec"
                inputMode="url"
                autoCapitalize="off"
                spellCheck={false}
                aria-label="Web app URL"
              />
              <button type="submit" className="btn primary sm" disabled={busy || !url.trim()}>{busy ? 'กำลังเชื่อมต่อ…' : 'เชื่อมต่อ'}</button>
            </form>
          </li>
        </ol>
      </div>
    )
  }

  const [tone, text] = describe(st)
  const outdated = st?.version && SCRIPT_VERSION && st.version !== SCRIPT_VERSION
  return (
    <>
      <div className={`storage-box gcal ${tone}`}>
        <IconCalendar />
        <div>
          <strong>ส่งงานไป Google Calendar อัตโนมัติ</strong>
          <p>{text}</p>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => store.gcal.sendNow()} disabled={st?.state === 'sending'}>
          ส่งทั้งหมด
        </button>
      </div>
      {outdated && (
        <div className="gcal-update">
          <p className="hint">
            มีโค้ดสคริปต์เวอร์ชันใหม่: คัดลอกโค้ดไปวางทับใน Apps Script → Save → <b>Deploy → Manage deployments</b> → ✏️ →
            Version: <b>New version</b> → Deploy (ลิงก์เดิมใช้ต่อได้)
          </p>
          <div className="row-actions"><CopyScript notify={notify} label="คัดลอกโค้ดใหม่" /></div>
        </div>
      )}
      <p className="hint">
        แต่ละประเภทเป็นปฏิทินแยกใน Google ชื่อและสีตามในแอป (เปลี่ยนในแอปแล้ว Google เปลี่ยนตาม)
        งานที่ไม่ระบุวันจะไม่ถูกส่ง · ซิงก์ทางเดียว แก้ใน Google แล้วจะถูกเขียนทับ
        <br />
        ปฏิทินไม่ขึ้นบน iPhone? เปิด <a href={SYNCSELECT_URL} target="_blank" rel="noreferrer">หน้าเลือกปฏิทินที่ซิงก์</a> บนคอม
        แล้วติ๊กปฏิทินของแอปให้ครบ
      </p>
      <div className="row-actions">
        <button type="button" className="btn danger-ghost sm" onClick={disconnect}>ยกเลิกการเชื่อมต่อ</button>
      </div>
    </>
  )
}
