import { useState } from 'react'
import Modal from './Modal'
import { IconClose, IconPlus, IconEdit } from './Icons'
import { newId } from '../lib/local'

export const PALETTE = ['#3b6fe0', '#e0782f', '#8b5cf6', '#10a37f', '#e0456b', '#0ea5b7', '#d4a017', '#64748b', '#ec4899', '#84cc16']

// ฟอร์มเพิ่ม / แก้ไข / ลบ ประเภท
function CategoryForm({ cat, count, onSave, onDelete, onClose }) {
  const [name, setName] = useState(cat?.name || '')
  const [color, setColor] = useState(cat?.color || PALETTE[0])
  const submit = (e) => {
    e.preventDefault()
    if (name.trim()) onSave({ id: cat?.id || newId().slice(0, 8), name: name.trim(), color })
  }
  return (
    <form onSubmit={submit} autoComplete="off">
      <div className="dlg-head">
        <h2 id="catDlgTitle">{cat ? 'แก้ไขประเภท' : 'เพิ่มประเภท'}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><IconClose /></button>
      </div>
      <label className="field">
        <span>ชื่อประเภท</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="เช่น โปรเจกต์ EIS" autoFocus required />
      </label>
      <div className="field">
        <span>สี</span>
        <div className="swatches" role="radiogroup" aria-label="สี">
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={c}
              className={color === c ? 'on' : ''}
              style={{ '--c': c }}
              onClick={() => setColor(c)}
            />
          ))}
          <label className="swatch-custom" title="เลือกสีเอง">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="เลือกสีเอง" />
          </label>
        </div>
      </div>
      <div className="cat-preview"><span style={{ '--c': color }}><i />{name || 'ตัวอย่าง'}</span></div>
      <div className="dlg-actions">
        {cat && (
          <button type="button" className="btn danger-ghost" onClick={onDelete}>
            ลบประเภท{count > 0 ? ` (${count} งาน)` : ''}
          </button>
        )}
        <span className="spacer" />
        <button type="button" className="btn ghost" onClick={onClose}>ยกเลิก</button>
        <button type="submit" className="btn primary" disabled={!name.trim()}>บันทึก</button>
      </div>
    </form>
  )
}

// แถบเลือกประเภท: กรองงาน + เพิ่ม/แก้ไข/ลบประเภทได้ตรงนี้
export default function CategoryBar({ cats, tasks, filter, setFilter, onSaveCats }) {
  const [editMode, setEditMode] = useState(false)
  const [dialog, setDialog] = useState(null) // { cat } | { cat: null } = เพิ่มใหม่
  const countOf = (id) => tasks.filter((t) => t.category === id).length

  const remove = (cat) => {
    const n = countOf(cat.id)
    const msg = n > 0
      ? `ลบประเภท "${cat.name}"?\nงาน ${n} รายการในประเภทนี้จะยังอยู่ แต่จะกลายเป็น "ไม่มีประเภท"`
      : `ลบประเภท "${cat.name}"?`
    if (!confirm(msg)) return false
    onSaveCats(cats.filter((c) => c.id !== cat.id))
    if (filter === cat.id) setFilter('all')
    return true
  }

  const save = (cat) => {
    const exists = cats.some((c) => c.id === cat.id)
    onSaveCats(exists ? cats.map((c) => (c.id === cat.id ? cat : c)) : [...cats, cat])
    setDialog(null)
  }

  return (
    <>
    <div className={`cat-chips${editMode ? ' editing' : ''}`} role="group" aria-label="ประเภท">
      {!editMode && (
        <button type="button" className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>ทั้งหมด</button>
      )}
      {cats.map((c) => (
        <span key={c.id} className="chip-wrap">
          <button
            type="button"
            className={!editMode && filter === c.id ? 'on' : ''}
            style={{ '--c': c.color }}
            onClick={() => (editMode ? setDialog({ cat: c }) : setFilter(filter === c.id ? 'all' : c.id))}
            title={editMode ? 'แตะเพื่อแก้ชื่อหรือสี' : undefined}
          >
            <i />{c.name}
          </button>
          {editMode && (
            <button type="button" className="chip-x" onClick={() => remove(c)} aria-label={`ลบประเภท ${c.name}`}>
              <IconClose />
            </button>
          )}
        </span>
      ))}
      <button type="button" className="chip-add" onClick={() => setDialog({ cat: null })} aria-label="เพิ่มประเภท" title="เพิ่มประเภท">
        <IconPlus />{editMode && 'เพิ่ม'}
      </button>
      <button
        type="button"
        className={`chip-edit${editMode ? ' on' : ''}`}
        onClick={() => setEditMode((v) => !v)}
        aria-label={editMode ? 'เสร็จสิ้นการแก้ไขประเภท' : 'แก้ไขประเภท'}
        aria-pressed={editMode}
      >
        <IconEdit /><span className="lbl">{editMode ? 'เสร็จ' : 'แก้ไข'}</span>
      </button>
    </div>

      <Modal open={!!dialog} onClose={() => setDialog(null)} labelledBy="catDlgTitle">
        {dialog && (
          <CategoryForm
            key={dialog.cat?.id || 'new'}
            cat={dialog.cat}
            count={dialog.cat ? countOf(dialog.cat.id) : 0}
            onSave={save}
            onDelete={() => { if (remove(dialog.cat)) setDialog(null) }}
            onClose={() => setDialog(null)}
          />
        )}
      </Modal>
    </>
  )
}
