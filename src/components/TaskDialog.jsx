import { useState } from 'react'
import { addDaysStr, todayStr, fmtLong } from '../lib/dates'
import Modal from './Modal'
import { IconClose } from './Icons'

const EMPTY = { title: '', date: '', time: '', end: '', category: '', priority: 'normal', kind: 'task', notes: '', done: false }

function TaskForm({ initial, isNew, cats, onSave, onDelete, onClose }) {
  const [f, setF] = useState({ ...EMPTY, category: cats[0]?.id || '', ...initial })
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const quickDate = (v) => setF((p) => ({ ...p, date: v === 'none' ? '' : addDaysStr(todayStr(), +v) }))

  const submit = (e) => {
    e.preventDefault()
    const title = f.title.trim()
    if (!title) return
    let { time, end } = f
    if (!time) end = ''
    if (time && end && end < time) end = ''
    onSave({ ...f, title, time, end, notes: f.notes.trim() })
  }

  return (
    <form onSubmit={submit} autoComplete="off">
      <div className="dlg-head">
        <h2 id="taskDlgTitle">{isNew ? 'เพิ่มงาน' : 'แก้ไขงาน'}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><IconClose /></button>
      </div>

      <div className="field">
        <span>ชนิด</span>
        <div className="seg kind-seg" role="radiogroup" aria-label="ชนิด">
          {[['task', 'ต้องทำให้เสร็จ (มีติ๊ก)'], ['note', 'เตือนความจำ (ไม่มีติ๊ก)']].map(([v, l]) => (
            <label key={v}>
              <input type="radio" name="kind" value={v} checked={(f.kind || 'task') === v} onChange={set('kind')} />
              <span>{l}</span>
            </label>
          ))}
        </div>
      </div>

      <label className="field">
        <span>ชื่องาน</span>
        <input value={f.title} onChange={set('title')} required maxLength={300} placeholder="เช่น ส่งเอกสารงวด 2" autoFocus={isNew} />
      </label>

      <div className="field">
        <span>วันที่ {f.date && <em className="muted">· {fmtLong(f.date)}</em>}</span>
        <div className="date-row">
          <input type="date" value={f.date} onChange={set('date')} aria-label="วันที่" />
          <div className="quick-dates">
            <button type="button" onClick={() => quickDate(0)}>วันนี้</button>
            <button type="button" onClick={() => quickDate(1)}>พรุ่งนี้</button>
            <button type="button" onClick={() => quickDate(7)}>+7 วัน</button>
            <button type="button" onClick={() => quickDate('none')}>ไม่ระบุ</button>
          </div>
        </div>
      </div>

      <div className="grid2">
        <label className="field"><span>เวลาเริ่ม</span><input type="time" value={f.time} onChange={set('time')} /></label>
        <label className="field"><span>ถึง</span><input type="time" value={f.end} onChange={set('end')} disabled={!f.time} /></label>
      </div>

      <div className="grid2">
        <label className="field">
          <span>ประเภท</span>
          <select value={cats.some((c) => c.id === f.category) ? f.category : ''} onChange={set('category')}>
            {!cats.some((c) => c.id === f.category) && <option value="">— ไม่มีประเภท —</option>}
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <div className="field">
          <span>ความสำคัญ</span>
          <div className="seg" role="radiogroup" aria-label="ความสำคัญ">
            {[['normal', 'ปกติ'], ['high', 'สำคัญ']].map(([v, l]) => (
              <label key={v}>
                <input type="radio" name="priority" value={v} checked={f.priority === v} onChange={set('priority')} />
                <span>{l}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <label className="field">
        <span>รายละเอียด</span>
        <textarea value={f.notes} onChange={set('notes')} rows={4} placeholder="โน้ต ลิงก์ หรือสิ่งที่ต้องเตรียม" />
      </label>

      {!isNew && f.kind !== 'note' && (
        <label className="checkline"><input type="checkbox" checked={f.done} onChange={set('done')} /> ทำเสร็จแล้ว</label>
      )}

      <div className="dlg-actions">
        {!isNew && <button type="button" className="btn danger-ghost" onClick={onDelete}>ลบงาน</button>}
        <span className="spacer" />
        <button type="button" className="btn ghost" onClick={onClose}>ยกเลิก</button>
        <button type="submit" className="btn primary" disabled={!f.title.trim()}>บันทึก</button>
      </div>
    </form>
  )
}

export default function TaskDialog({ editing, cats, onSave, onDelete, onClose }) {
  return (
    <Modal open={!!editing} onClose={onClose} labelledBy="taskDlgTitle">
      {editing && (
        <TaskForm
          key={editing.task.id || 'new'}
          initial={editing.task}
          isNew={editing.isNew}
          cats={cats}
          onSave={onSave}
          onDelete={() => onDelete(editing.task)}
          onClose={onClose}
        />
      )}
    </Modal>
  )
}
