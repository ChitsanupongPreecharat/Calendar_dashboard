import { useState } from 'react'
import { addDaysStr, todayStr } from '../lib/dates'
import { isNote, isTodo, sortTasks } from '../lib/tasks'
import TaskRow from './TaskRow'
import QuickAdd from './QuickAdd'

// มุมมอง To-do: แบ่งกลุ่มตามกำหนดส่ง
export default function ListView({ tasks, catOf, cats, catFilter, onCreate, onOpen, onToggle }) {
  const [when, setWhen] = useState('today')
  const [showDone, setShowDone] = useState(false)

  const t0 = todayStr()
  const t1 = addDaysStr(t0, 1)
  const t7 = addDaysStr(t0, 7)
  // งานต้องทำที่ยังไม่เสร็จ + เตือนความจำที่ยังไม่ถึงวัน (เตือนความจำที่ผ่านไปแล้วไม่ต้องแสดง)
  const open = tasks.filter((t) => (isTodo(t) ? !t.done : !t.date || t.date >= t0)).sort((a, b) =>
    (a.date || '9999').localeCompare(b.date || '9999') || sortTasks(a, b))
  const groups = [
    { key: 'overdue', title: 'เลยกำหนด', tone: 'red', items: open.filter((t) => isTodo(t) && t.date && t.date < t0) },
    { key: 'today', title: 'วันนี้', tone: 'accent', items: open.filter((t) => t.date === t0) },
    { key: 'tomorrow', title: 'พรุ่งนี้', items: open.filter((t) => t.date === t1) },
    { key: 'week', title: '7 วันข้างหน้า', items: open.filter((t) => t.date > t1 && t.date <= t7) },
    { key: 'later', title: 'หลังจากนั้น', items: open.filter((t) => t.date > t7) },
    { key: 'nodate', title: 'ไม่ระบุวัน', items: open.filter((t) => !t.date) },
  ]
  const done = tasks
    .filter((t) => isTodo(t) && t.done)
    .sort((a, b) => String(b.doneAt || b.updatedAt || '').localeCompare(String(a.doneAt || a.updatedAt || '')))

  const add = (p) => {
    const date = when === 'today' ? t0 : when === 'tomorrow' ? t1 : ''
    onCreate({ ...p, date })
  }

  return (
    <div className="list-view">
      <QuickAdd placeholder="เพิ่มงานใหม่… แล้วกด Enter" onAdd={add} cats={cats} preferCat={catFilter}>
        <select value={when} onChange={(e) => setWhen(e.target.value)} aria-label="กำหนดวัน">
          <option value="today">วันนี้</option>
          <option value="tomorrow">พรุ่งนี้</option>
          <option value="none">ไม่ระบุวัน</option>
        </select>
      </QuickAdd>

      {open.length === 0 && <p className="empty big">ไม่มีงานค้าง 🎉</p>}

      {groups.filter((g) => g.items.length).map((g) => (
        <section key={g.key} className={`group ${g.tone || ''}`}>
          <h3>{g.title} <span className={`badge ${g.tone || ''}`}>{g.items.length}</span></h3>
          <div className="task-list">
            {g.items.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                cat={catOf(t.category)}
                showDate={g.key !== 'today' && g.key !== 'tomorrow'}
                onToggle={onToggle}
                onOpen={onOpen}
              />
            ))}
          </div>
        </section>
      ))}

      {done.length > 0 && (
        <section className="group done-group">
          <button type="button" className="group-toggle" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
            {showDone ? '▾' : '▸'} เสร็จแล้ว <span className="badge">{done.length}</span>
          </button>
          {showDone && (
            <div className="task-list">
              {done.slice(0, 100).map((t) => (
                <TaskRow key={t.id} task={t} cat={catOf(t.category)} showDate onToggle={onToggle} onOpen={onOpen} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
