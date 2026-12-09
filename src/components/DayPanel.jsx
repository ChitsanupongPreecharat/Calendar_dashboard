import { fmtLong, fmtRelative, todayStr } from '../lib/dates'
import { isOverdue, sortTasks } from '../lib/tasks'
import { useDropTarget } from '../lib/dnd'
import TaskRow from './TaskRow'
import QuickAdd from './QuickAdd'

// แผงด้านข้าง: งานของวันที่เลือก + งานที่เลยกำหนด
export default function DayPanel({ date, tasks, allTasks, catOf, onCreate, onOpen, onToggle, onMove, onPickDate }) {
  const [dropProps, over] = useDropTarget((id) => onMove(id, date))
  const done = tasks.filter((t) => t.done).length
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0
  const rel = fmtRelative(date)
  const isRel = ['วันนี้', 'พรุ่งนี้', 'เมื่อวาน'].includes(rel)
  const overdue = allTasks.filter(isOverdue).sort(sortTasks)

  return (
    <div className="day-panel">
      <div className={`day-card${over ? ' drop-over' : ''}`} {...dropProps}>
        <div className="day-head">
          <div>
            {isRel && <div className="day-rel">{rel}</div>}
            <h2>{fmtLong(date)}</h2>
          </div>
          {date !== todayStr() && (
            <button type="button" className="btn ghost sm" onClick={() => onPickDate(todayStr())}>กลับวันนี้</button>
          )}
        </div>

        {tasks.length > 0 && (
          <div className="progress" aria-label={`เสร็จ ${done} จาก ${tasks.length}`}>
            <div className="bar"><span style={{ width: pct + '%' }} /></div>
            <span>เสร็จ {done}/{tasks.length}</span>
          </div>
        )}

        <QuickAdd
          placeholder="เพิ่มงาน… เช่น 09:30 ประชุม"
          onAdd={(p) => onCreate({ ...p, date })}
        />

        <div className="task-list">
          {tasks.length === 0 ? (
            <p className="empty">ยังไม่มีงาน — พิมพ์ด้านบนเพื่อเพิ่ม</p>
          ) : (
            tasks.map((t) => (
              <TaskRow key={t.id} task={t} cat={catOf(t.category)} onToggle={onToggle} onOpen={onOpen} />
            ))
          )}
        </div>
      </div>

      {overdue.length > 0 && (
        <div className="day-card overdue-card">
          <h3>เลยกำหนด <span className="badge red">{overdue.length}</span></h3>
          <p className="hint">ลากไปวางที่วันในปฏิทินเพื่อเลื่อนวันได้</p>
          <div className="task-list">
            {overdue.slice(0, 8).map((t) => (
              <TaskRow key={t.id} task={t} cat={catOf(t.category)} showDate onToggle={onToggle} onOpen={onOpen} />
            ))}
            {overdue.length > 8 && <p className="hint">และอีก {overdue.length - 8} งาน — ดูทั้งหมดในมุมมองรายการ</p>}
          </div>
        </div>
      )}
    </div>
  )
}
