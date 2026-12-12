import { TH_DAYS, TH_MONTHS, be, fmtRelative, parseYmd, todayStr } from '../lib/dates'
import { isOverdue, isTodo, sortTasks } from '../lib/tasks'
import { useDropTarget } from '../lib/dnd'
import TaskRow from './TaskRow'
import QuickAdd from './QuickAdd'

// แผงด้านข้าง: งานของวันที่เลือก + งานที่เลยกำหนด
export default function DayPanel({ date, tasks, allTasks, catOf, cats, catFilter, onCreate, onOpen, onToggle, onMove, onPickDate }) {
  const [dropProps, over] = useDropTarget((id) => onMove(id, date))
  const todos = tasks.filter(isTodo)
  const done = todos.filter((t) => t.done).length
  const pct = todos.length ? Math.round((done / todos.length) * 100) : 0
  const rel = fmtRelative(date)
  const isRel = ['วันนี้', 'พรุ่งนี้', 'เมื่อวาน'].includes(rel)
  const overdue = allTasks.filter(isOverdue).sort(sortTasks)
  const d = parseYmd(date)

  return (
    <div className="day-panel">
      <div className={`day-card${over ? ' drop-over' : ''}`} {...dropProps}>
        <div className="day-head">
          <div className="day-date">
            <div className="day-rel">{isRel ? `${rel} วัน${TH_DAYS[d.getDay()]}` : `วัน${TH_DAYS[d.getDay()]}`}</div>
            <h2><span className="day-num">{d.getDate()}</span><span className="day-month">{TH_MONTHS[d.getMonth()]} {be(d.getFullYear())}</span></h2>
          </div>
          <div className="day-side">
            {todos.length > 0 && <span className="day-prog">เสร็จ {done} จาก {todos.length}</span>}
            {date !== todayStr() && (
              <button type="button" className="btn ghost sm" onClick={() => onPickDate(todayStr())}>กลับวันนี้</button>
            )}
          </div>
        </div>

        {todos.length > 0 && (
          <div className="progress" aria-hidden="true">
            <div className="bar"><span style={{ width: pct + '%' }} /></div>
          </div>
        )}

        <QuickAdd
          placeholder="เพิ่มงาน… เช่น 09:30 ประชุม"
          onAdd={(p) => onCreate({ ...p, date })}
          cats={cats}
          preferCat={catFilter}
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
