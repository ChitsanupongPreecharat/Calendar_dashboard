import { useState } from 'react'
import Modal from './Modal'
import { IconClose, IconCloud, IconDevice } from './Icons'
import { newId } from '../lib/local'
import { fileUrl, historyUrl } from '../lib/github'

const PALETTE = ['#3b6fe0', '#e0782f', '#8b5cf6', '#10a37f', '#e0456b', '#0ea5b7', '#c08a00', '#64748b']

function Categories({ cats, onSave }) {
  const [list, setList] = useState(cats)
  const dirty = JSON.stringify(list) !== JSON.stringify(cats)
  const edit = (i, k, v) => setList((l) => l.map((c, j) => (j === i ? { ...c, [k]: v } : c)))
  const add = () => setList((l) => [...l, { id: newId().slice(0, 8), name: 'หมวดใหม่', color: PALETTE[l.length % PALETTE.length] }])
  const remove = (i) => setList((l) => l.filter((_, j) => j !== i))
  const valid = list.length > 0 && list.every((c) => c.name.trim())

  return (
    <div className="cat-editor">
      {list.map((c, i) => (
        <div className="cat-row" key={c.id}>
          <input type="color" value={c.color} onChange={(e) => edit(i, 'color', e.target.value)} aria-label="สีหมวด" />
          <input value={c.name} onChange={(e) => edit(i, 'name', e.target.value)} maxLength={30} aria-label="ชื่อหมวด" />
          <button type="button" className="btn ghost sm" onClick={() => remove(i)} disabled={list.length <= 1}>ลบ</button>
        </div>
      ))}
      <div className="row-actions">
        <button type="button" className="btn ghost sm" onClick={add}>+ เพิ่มหมวด</button>
        <span className="spacer" />
        {dirty && <button type="button" className="btn ghost sm" onClick={() => setList(cats)}>คืนค่า</button>}
        <button type="button" className="btn primary sm" disabled={!dirty || !valid} onClick={() => onSave(list.map((c) => ({ ...c, name: c.name.trim() })))}>
          บันทึกหมวด
        </button>
      </div>
      <p className="hint">ลบหมวดแล้ว งานในหมวดนั้นยังอยู่ และจะแสดงเป็นสีเทา</p>
    </div>
  )
}

export default function SettingsDialog({ open, onClose, store, sync, onConnect, onDisconnect, prefs, setPrefs, cats, tasks, onSaveCats, onImport, notify }) {
  const gh = store.mode === 'github' ? store.cfg : null

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ app: 'calendar-dashboard', exportedAt: new Date().toISOString(), cats, tasks }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `calendar-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const importJson = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      const list = Array.isArray(data) ? data : data.tasks
      if (!Array.isArray(list)) throw new Error('รูปแบบไฟล์ไม่ถูกต้อง')
      const clean = list
        .filter((t) => t && typeof t.title === 'string' && t.title.trim())
        .map(({ title, notes = '', date = '', time = '', end = '', category, priority = 'normal', done = false, doneAt = null }) =>
          ({ title, notes, date, time, end, category: category || cats[0].id, priority, done, doneAt }))
      await onImport(clean)
    } catch (err) {
      notify('นำเข้าไม่สำเร็จ: ' + err.message, true)
    }
  }

  return (
    <Modal open={open} onClose={onClose} className="wide" labelledBy="settingsTitle">
      <div className="dlg-head">
        <h2 id="settingsTitle">ตั้งค่า</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><IconClose /></button>
      </div>

      <section className="set-sec">
        <h3>ที่เก็บข้อมูล</h3>
        {gh ? (
          <>
            <div className="storage-box ok">
              <IconCloud />
              <div>
                <strong>ซิงก์กับ GitHub: {gh.owner}/{gh.repo}</strong>
                <p>
                  {sync?.state === 'ok' && sync.at ? `ซิงก์ล่าสุด ${new Date(sync.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}` : sync?.error || 'กำลังซิงก์…'}
                  {' · '}<a href={fileUrl(gh)} target="_blank" rel="noreferrer">ดูไฟล์ข้อมูล</a>
                  {' · '}<a href={historyUrl(gh)} target="_blank" rel="noreferrer">ประวัติย้อนหลัง</a>
                </p>
              </div>
              <button type="button" className="btn ghost sm" onClick={() => store.syncNow()}>ซิงก์ตอนนี้</button>
            </div>
            {sync?.state === 'error' && <p className="msg err">{sync.error}</p>}
            <div className="row-actions">
              <button type="button" className="btn ghost sm" onClick={() => { onClose(); onConnect() }}>เปลี่ยน token / repo</button>
              <button
                type="button"
                className="btn danger-ghost sm"
                onClick={() => {
                  if (confirm('ตัดการเชื่อมต่อเครื่องนี้? ข้อมูลใน GitHub ยังอยู่ครบ แค่เครื่องนี้จะลืม token')) { onClose(); onDisconnect() }
                }}
              >
                ตัดการเชื่อมต่อเครื่องนี้
              </button>
            </div>
          </>
        ) : (
          <div className="storage-box warn">
            <IconDevice />
            <div>
              <strong>เก็บในเบราว์เซอร์นี้เท่านั้น</strong>
              <p>เชื่อม GitHub (private repo) เพื่อให้ทุกเครื่องเห็นข้อมูลเดียวกัน งานที่มีอยู่จะถูกย้ายขึ้นไปให้</p>
            </div>
            <button type="button" className="btn primary sm" onClick={() => { onClose(); onConnect() }}>เชื่อม GitHub</button>
          </div>
        )}
      </section>

      <section className="set-sec">
        <h3>การแสดงผล</h3>
        <div className="set-row">
          <span>สัปดาห์เริ่มวัน</span>
          <div className="seg">
            {[[0, 'อาทิตย์'], [1, 'จันทร์']].map(([v, l]) => (
              <label key={v}>
                <input type="radio" name="ws" checked={prefs.weekStart === v} onChange={() => setPrefs({ weekStart: v })} />
                <span>{l}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="set-row">
          <span>ธีม</span>
          <div className="seg">
            {[['auto', 'ตามระบบ'], ['light', 'สว่าง'], ['dark', 'มืด']].map(([v, l]) => (
              <label key={v}>
                <input type="radio" name="theme" checked={prefs.theme === v} onChange={() => setPrefs({ theme: v })} />
                <span>{l}</span>
              </label>
            ))}
          </div>
        </div>
      </section>

      <section className="set-sec">
        <h3>หมวดหมู่</h3>
        <Categories cats={cats} onSave={onSaveCats} />
      </section>

      <section className="set-sec">
        <h3>สำรองข้อมูล</h3>
        <div className="row-actions">
          <button type="button" className="btn ghost sm" onClick={exportJson}>ดาวน์โหลดไฟล์สำรอง (.json)</button>
          <label className="btn ghost sm file-btn">
            นำเข้าจากไฟล์…
            <input type="file" accept="application/json,.json" onChange={importJson} />
          </label>
        </div>
        <p className="hint">การนำเข้าจะเพิ่มงานจากไฟล์เข้าไป ไม่ลบงานที่มีอยู่</p>
      </section>

      <section className="set-sec keys">
        <h3>คีย์ลัด (คอม)</h3>
        <ul>
          <li><kbd>N</kbd> เพิ่มงาน</li>
          <li><kbd>T</kbd> ไปวันนี้</li>
          <li><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> เดือน / สัปดาห์ / รายการ</li>
          <li><kbd>←</kbd><kbd>→</kbd> ก่อนหน้า / ถัดไป</li>
          <li><kbd>/</kbd> ค้นหา</li>
          <li>ดับเบิลคลิกช่องวัน = เพิ่มงานวันนั้น · ลากงานไปวางเพื่อเลื่อนวัน</li>
        </ul>
      </section>
    </Modal>
  )
}
