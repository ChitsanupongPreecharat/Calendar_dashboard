import { fmtRelative, fmtTimeRange } from '../lib/dates'
import { isNote, isOverdue } from '../lib/tasks'
import { IconBell, IconCheck, IconNote } from './Icons'

export const setDragTask = (e, id) => {
  e.dataTransfer.setData('text/plain', id)
  e.dataTransfer.effectAllowed = 'move'
}

// แถวงานหนึ่งรายการ ใช้ในแผงวัน มุมมองสัปดาห์ และมุมมองรายการ
export default function TaskRow({ task: t, cat, showDate = false, compact = false, onToggle, onOpen }) {
  const overdue = isOverdue(t)
  const note = isNote(t)
  const cls = ['task', note && 'is-note', !note && t.done && 'done', t.priority === 'high' && 'high', compact && 'compact'].filter(Boolean).join(' ')
  return (
    <div
      className={cls}
      style={{ '--c': cat?.color || 'var(--muted)' }}
      draggable
      onDragStart={(e) => setDragTask(e, t.id)}
    >
      {note ? (
        <span className="bell" title="เตือนความจำ" aria-label="เตือนความจำ"><IconBell /></span>
      ) : (
        <button
          type="button"
          className="check"
          onClick={() => onToggle(t)}
          aria-pressed={t.done}
          aria-label={t.done ? `ยกเลิกเสร็จ: ${t.title}` : `ทำเสร็จ: ${t.title}`}
        >
          <IconCheck />
        </button>
      )}
      <button type="button" className="task-main" onClick={() => onOpen(t)}>
        <span className="task-title">
          {t.priority === 'high' && <span className="flag" aria-label="สำคัญ">!</span>}
          {t.title}
        </span>
        <span className="task-meta">
          {showDate && t.date && <span className={overdue ? 'overdue' : ''}>{fmtRelative(t.date)}</span>}
          {t.time && <span>{fmtTimeRange(t)}</span>}
          {!compact && cat && <span className="cat-tag"><i />{cat.name}</span>}
          {t.notes && <span className="has-note" title="มีรายละเอียด"><IconNote /></span>}
        </span>
      </button>
    </div>
  )
}
