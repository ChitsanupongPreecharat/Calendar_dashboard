import { addDays, startOfWeek, ymd, TH_DAYS_SHORT } from '../lib/dates'
import { useDropTarget } from '../lib/dnd'
import TaskRow from './TaskRow'
import { IconPlus } from './Icons'
import { isTodo } from '../lib/tasks'

function DayColumn({ date, isToday, isSelected, tasks, catOf, onSelect, onOpen, onNew, onToggle, onMove }) {
  const s = ymd(date)
  const [dropProps, over] = useDropTarget((id) => onMove(id, s))
  const todos = tasks.filter(isTodo)
  const done = todos.filter((t) => t.done).length
  const cls = ['wcol', isToday && 'today', isSelected && 'selected', over && 'drop-over'].filter(Boolean).join(' ')

  return (
    <section className={cls} {...dropProps} aria-label={`วันที่ ${date.getDate()}`}>
      <button type="button" className="whead" onClick={() => onSelect(s)}>
        <span className="wday">{TH_DAYS_SHORT[date.getDay()]}</span>
        <span className="wnum">{date.getDate()}</span>
        {todos.length > 0 && <span className="wprog">{done}/{todos.length}</span>}
      </button>
      <div className="wlist">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} cat={catOf(t.category)} compact onToggle={onToggle} onOpen={onOpen} />
        ))}
      </div>
      <button type="button" className="wadd" onClick={() => onNew(s)} aria-label={`เพิ่มงานวันที่ ${date.getDate()}`}>
        <IconPlus /> เพิ่ม
      </button>
    </section>
  )
}

export default function WeekView({ cursor, weekStart, byDate, selected, today, catOf, onSelect, onOpen, onNew, onToggle, onMove }) {
  const start = startOfWeek(cursor, weekStart)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  return (
    <div className="week">
      {days.map((d) => {
        const s = ymd(d)
        return (
          <DayColumn
            key={s}
            date={d}
            isToday={s === today}
            isSelected={s === selected}
            tasks={byDate[s] || []}
            catOf={catOf}
            onSelect={onSelect}
            onOpen={onOpen}
            onNew={onNew}
            onToggle={onToggle}
            onMove={onMove}
          />
        )
      })}
    </div>
  )
}
