import { addDays, startOfMonth, startOfWeek, ymd, TH_DAYS_SHORT } from '../lib/dates'
import { useDropTarget } from '../lib/dnd'
import { setDragTask } from './TaskRow'
import { isNote, isOpen } from '../lib/tasks'
import { IconBell } from './Icons'

const MAX_CHIPS = 4

function DayCell({ date, inMonth, isToday, isSelected, tasks, catOf, onSelect, onOpen, onNew, onMove }) {
  const s = ymd(date)
  const [dropProps, over] = useDropTarget((id) => onMove(id, s))
  const open = tasks.filter(isOpen).length
  const dow = date.getDay()
  const cls = [
    'cell',
    !inMonth && 'out',
    isToday && 'today',
    isSelected && 'selected',
    (dow === 0 || dow === 6) && 'weekend',
    over && 'drop-over',
  ].filter(Boolean).join(' ')

  return (
    <div
      className={cls}
      role="gridcell"
      tabIndex={0}
      aria-selected={isSelected}
      aria-label={`วันที่ ${date.getDate()} มี ${tasks.length} งาน`}
      onClick={() => onSelect(s)}
      onDoubleClick={() => onNew(s)}
      onKeyDown={(e) => { if (e.key === 'Enter') onSelect(s) }}
      {...dropProps}
    >
      <div className="cell-head">
        <span className="num">{date.getDate()}</span>
        {open > 0 && <span className="count">{open}</span>}
      </div>
      <div className="chips">
        {tasks.slice(0, MAX_CHIPS).map((t) => (
          <div
            key={t.id}
            className={`chip${t.done && !isNote(t) ? ' done' : ''}${t.priority === 'high' ? ' high' : ''}${isNote(t) ? ' is-note' : ''}${t.time ? ' timed' : ''}`}
            style={{ '--c': catOf(t.category)?.color }}
            draggable
            onDragStart={(e) => setDragTask(e, t.id)}
            onClick={(e) => { e.stopPropagation(); onOpen(t) }}
            title={t.title}
          >
            {isNote(t) && <IconBell />}
            {t.time && <b>{t.time}</b>}
            <span>{t.title}</span>
          </div>
        ))}
        {tasks.length > MAX_CHIPS && <div className="more">+{tasks.length - MAX_CHIPS} งาน</div>}
      </div>
      {/* จอเล็ก: แสดงเป็นจุดสีแทนชื่องาน */}
      <div className="dots" aria-hidden>
        {tasks.slice(0, 5).map((t) => (
          <i key={t.id} className={t.done ? 'done' : ''} style={{ '--c': catOf(t.category)?.color }} />
        ))}
      </div>
    </div>
  )
}

export default function MonthView({ cursor, weekStart, byDate, selected, today, catOf, onSelect, onOpen, onNew, onMove }) {
  const first = startOfMonth(cursor)
  const start = startOfWeek(first, weekStart)
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const lead = (first.getDay() - weekStart + 7) % 7
  const weeks = Math.ceil((lead + daysInMonth) / 7)
  const cells = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i))
  const headers = Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7)

  return (
    <div className="month" style={{ '--weeks': weeks }}>
      <div className="dow" role="row">
        {headers.map((d) => (
          <div key={d} className={d === 0 || d === 6 ? 'weekend' : ''} role="columnheader">{TH_DAYS_SHORT[d]}</div>
        ))}
      </div>
      <div className="mgrid" role="grid">
        {cells.map((d) => {
          const s = ymd(d)
          return (
            <DayCell
              key={s}
              date={d}
              inMonth={d.getMonth() === first.getMonth()}
              isToday={s === today}
              isSelected={s === selected}
              tasks={byDate[s] || []}
              catOf={catOf}
              onSelect={onSelect}
              onOpen={onOpen}
              onNew={onNew}
              onMove={onMove}
            />
          )
        })}
      </div>
    </div>
  )
}
