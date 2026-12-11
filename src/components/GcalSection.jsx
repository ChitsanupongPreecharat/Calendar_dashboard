import { useCallback, useEffect, useState } from 'react'
import { IconCalendar } from './Icons'
import { SYNCSELECT_URL, actionsUrl, canDispatch, dispatchNow, guideUrl, lastRun } from '../lib/gcal'

const fmt = (iso) => new Date(iso).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const describe = (run) => {
  if (run === undefined) return ['', 'กำลังโหลดสถานะ…']
  if (run === null) return ['warn', 'ยังไม่เคยส่ง — ตั้งค่าตามคู่มือก่อน']
  if (run.state === 'running') return ['', `กำลังส่ง… (เริ่ม ${fmt(run.at)})`]
  if (run.state === 'success') return ['ok', `ส่งล่าสุด ${fmt(run.at)} ✓`]
  if (run.state === 'cancelled' || run.state === 'skipped') return ['', `รอบ ${fmt(run.at)} ถูกรวมเข้ากับรอบใหม่`]
  return ['err', `ส่งไม่สำเร็จ (${fmt(run.at)}) — กดดูรายละเอียด`]
}

// หัวข้อ "Google Calendar" ในหน้าตั้งค่า: สถานะ, ปุ่มส่งทันที, รหัสสีของแต่ละประเภท
export default function GcalSection({ cfg, cats, notify }) {
  const [run, setRun] = useState(undefined)
  const [busy, setBusy] = useState(false)
  const instant = canDispatch(cfg)

  const load = useCallback(() => lastRun(cfg).then(setRun).catch(() => setRun((r) => r ?? null)), [cfg])
  useEffect(() => {
    load()
    const id = setInterval(load, 10_000)
    return () => clearInterval(id)
  }, [load])

  const sendNow = async () => {
    setBusy(true)
    try {
      await dispatchNow(cfg)
      notify('สั่งส่งแล้ว อีกประมาณ 1 นาทีงานจะขึ้นใน Google Calendar')
      setTimeout(load, 4_000)
    } catch (e) {
      notify('สั่งส่งไม่สำเร็จ: ' + e.message, true)
    } finally {
      setBusy(false)
    }
  }

  const copy = async (hex) => {
    try {
      await navigator.clipboard.writeText(hex)
      notify(`คัดลอก ${hex} แล้ว`)
    } catch {
      notify(`รหัสสี ${hex}`)
    }
  }

  const [tone, text] = describe(run)
  return (
    <>
      <div className={`storage-box gcal ${tone}`}>
        <IconCalendar />
        <div>
          <strong>ส่งงานไป Google Calendar อัตโนมัติ</strong>
          <p>
            {run?.url ? <a href={run.url} target="_blank" rel="noreferrer">{text}</a> : text}
            {' · '}<a href={actionsUrl(cfg)} target="_blank" rel="noreferrer">ประวัติการส่ง</a>
          </p>
        </div>
        <button type="button" className="btn ghost sm" onClick={sendNow} disabled={!instant || busy}>
          {busy ? 'กำลังสั่ง…' : 'ส่งตอนนี้'}
        </button>
      </div>
      {!instant && (
        <p className="hint">
          เครื่องนี้ยังสั่งส่งทันทีไม่ได้ GitHub จะส่งให้เองทุก ~15 นาที ถ้าอยากให้ส่งทันทีหลังแก้งาน
          ให้ทำขั้น "token สั่งซิงก์" ใน <a href={guideUrl(cfg)} target="_blank" rel="noreferrer">คู่มือ</a> แล้วออกจากระบบและล็อกอินใหม่
        </p>
      )}

      <p className="hint">แต่ละประเภทเป็นปฏิทินแยกใน Google ให้ตั้งสีปฏิทินให้ตรงกับรหัสสีนี้ (แตะเพื่อคัดลอก)</p>
      <ul className="gcal-colors">
        {cats.map((c) => (
          <li key={c.id}>
            <i style={{ background: c.color }} />
            <span>{c.name}</span>
            <button type="button" className="btn ghost sm mono" onClick={() => copy(c.color)}>{c.color}</button>
          </li>
        ))}
      </ul>
      <p className="hint">
        Google Calendar บนคอม: ⋮ ข้างชื่อปฏิทิน → ปุ่ม + (สีที่กำหนดเอง) → วางรหัสสี · iPhone: แอปปฏิทิน → ปฏิทิน → ⓘ → สี
        <br />
        ปฏิทินไม่ขึ้นบน iPhone? เปิด <a href={SYNCSELECT_URL} target="_blank" rel="noreferrer">หน้าเลือกปฏิทินที่ซิงก์</a> แล้วติ๊กให้ครบ ·{' '}
        <a href={guideUrl(cfg)} target="_blank" rel="noreferrer">คู่มือตั้งค่าทั้งหมด</a>
      </p>
    </>
  )
}
