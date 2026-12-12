import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { newId } from './lib/local'
import { readConfig, saveConfig, clearConfig, createGithubStore } from './lib/github'
import {
  addDays, addMonths, fmtMonthTitle, fmtWeekTitle, parseYmd, startOfWeek, todayStr,
} from './lib/dates'
import { groupByDate, isOpen, isOverdue, matchesQuery, sortTasks } from './lib/tasks'
import MonthView from './components/MonthView'
import WeekView from './components/WeekView'
import ListView from './components/ListView'
import DayPanel from './components/DayPanel'
import TaskDialog from './components/TaskDialog'
import SettingsDialog from './components/SettingsDialog'
import Setup from './components/Setup'
import Login from './components/Login'
import Toast from './components/Toast'
import CategoryBar from './components/CategoryBar'
import { IconLeft, IconRight, IconPlus, IconSearch, IconSettings, IconCalendar, IconWeek, IconList } from './components/Icons'

// ---------- การตั้งค่าส่วนตัวของเครื่องนี้ ----------
const PREFS_KEY = 'calendar-dashboard:prefs'
const DEFAULT_PREFS = { view: 'month', weekStart: 0, theme: 'dark', hideDone: false }
function usePrefs() {
  const [prefs, set] = useState(() => {
    try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY)) } } catch { return DEFAULT_PREFS }
  })
  const update = useCallback((patch) => set((p) => {
    const next = { ...p, ...patch }
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)) } catch { /* โหมดส่วนตัว */ }
    return next
  }), [])
  return [prefs, update]
}

// ---------- เข้าสู่ระบบ ----------
// login ด้วย username/password → ถอดรหัส vault ได้ค่าเชื่อมต่อ repo ข้อมูล (เก็บไว้ในเครื่องนี้จนกว่าจะออกจากระบบ)
export default function App() {
  const [cfg, setCfg] = useState(readConfig)
  const [manual, setManual] = useState(false)
  const [notice, setNotice] = useState('')
  const store = useMemo(() => (cfg ? createGithubStore(cfg) : null), [cfg])

  const login = (c) => { saveConfig(c); setNotice(''); setManual(false); setCfg(c) }
  const logout = useCallback((msg = '') => { clearConfig(); setNotice(msg); setCfg(null) }, [])

  if (!cfg) {
    return manual
      ? <Setup onDone={login} onCancel={() => setManual(false)} />
      : <Login notice={notice} onLogin={login} onManual={() => setManual(true)} />
  }
  return (
    <Planner
      key={`${cfg.owner}/${cfg.repo}/${cfg.token.slice(-6)}`}
      store={store}
      onLogout={logout}
    />
  )
}

const errText = (e) => (/failed to fetch|network/i.test(e?.message || '') ? 'ออฟไลน์อยู่ — ' : '') + (e?.message || 'เกิดข้อผิดพลาด')

function Planner({ store, onLogout }) {
  const [prefs, setPrefs] = usePrefs()
  const [tasks, setTasks] = useState([])
  const [cats, setCats] = useState([])
  const [loading, setLoading] = useState(true)
  const [cursor, setCursor] = useState(() => new Date())
  const [selected, setSelected] = useState(todayStr)
  const [q, setQ] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [catFilter, setCatFilter] = useState('all')
  const [editing, setEditing] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const [today, setToday] = useState(todayStr)
  const [sync, setSync] = useState(null)
  const searchRef = useRef(null)
  const view = prefs.view

  const notify = useCallback((msg, error = false, action = null) => setToast({ msg, error, action, at: Date.now() }), [])
  const clearToast = useCallback(() => setToast(null), [])

  // ---------- โหลด + ฟังการเปลี่ยนแปลง ----------
  const reload = useCallback(async () => {
    try {
      const data = await store.loadAll()
      setTasks(data.tasks)
      setCats(data.cats)
    } catch (e) {
      notify('โหลดข้อมูลไม่สำเร็จ: ' + errText(e), true)
    } finally {
      setLoading(false)
    }
  }, [store, notify])

  useEffect(() => { reload() }, [reload])

  useEffect(() => store.subscribe(null, {
    onTask: (evt) => setTasks((list) => {
      if (evt.type === 'delete') return list.filter((t) => t.id !== evt.id)
      const i = list.findIndex((t) => t.id === evt.task.id)
      if (i < 0) return [...list, evt.task]
      const next = list.slice()
      next[i] = evt.task
      return next
    }),
    onCats: () => store.loadAll().then((d) => setCats(d.cats)).catch(() => {}),
    onReload: reload,
    onStatus: setSync,
    onAuthError: () => onLogout('สิทธิ์เข้าถึงข้อมูลหมดอายุหรือถูกเปลี่ยน กรุณาเข้าสู่ระบบใหม่'),
  }), [store, reload, onLogout])

  // กลับมาที่แอป (เช่นเปิด iPad ใหม่) → ดึงข้อมูลล่าสุด และอัปเดต "วันนี้"
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible') return
      setToday(todayStr())
    }
    document.addEventListener('visibilitychange', onVis)
    const tick = setInterval(() => setToday(todayStr()), 60_000)
    return () => { document.removeEventListener('visibilitychange', onVis); clearInterval(tick) }
  }, [reload])

  // ธีม
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = prefs.theme === 'dark' || (prefs.theme === 'auto' && mq.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#f2f2f7')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [prefs.theme])

  // ---------- การแก้ไขข้อมูล (อัปเดตหน้าจอทันที แล้วค่อยบันทึก) ----------
  const createTask = useCallback(async (draft) => {
    const now = new Date().toISOString()
    const temp = {
      notes: '', date: '', time: '', end: '', priority: 'normal', kind: 'task', done: false, doneAt: null,
      category: cats[0]?.id || 'work', ...draft, id: newId(), createdAt: now, updatedAt: now,
    }
    setTasks((l) => [...l, temp])
    try {
      const saved = await store.createTask(temp)
      setTasks((l) => l.map((t) => (t.id === temp.id ? saved : t)))
      return saved
    } catch (e) {
      setTasks((l) => l.filter((t) => t.id !== temp.id))
      notify('เพิ่มงานไม่สำเร็จ: ' + errText(e), true)
    }
  }, [store, cats, notify])

  const updateTask = useCallback(async (id, patch) => {
    let prev
    setTasks((l) => l.map((t) => {
      if (t.id !== id) return t
      prev = t
      return { ...t, ...patch }
    }))
    try {
      const saved = await store.updateTask(id, patch)
      setTasks((l) => l.map((t) => (t.id === id ? saved : t)))
    } catch (e) {
      if (prev) setTasks((l) => l.map((t) => (t.id === id ? prev : t)))
      notify('บันทึกไม่สำเร็จ: ' + errText(e), true)
    }
  }, [store, notify])

  const deleteTask = useCallback(async (task) => {
    setTasks((l) => l.filter((t) => t.id !== task.id))
    try {
      await store.deleteTask(task.id)
      notify(`ลบ “${task.title}” แล้ว`, false, {
        label: 'เลิกทำ',
        fn: async () => {
          setTasks((l) => [...l, task])
          try {
            const saved = await store.createTask(task)
            setTasks((l) => l.map((t) => (t.id === task.id ? saved : t)))
          } catch (e) {
            setTasks((l) => l.filter((t) => t.id !== task.id))
            notify('กู้คืนไม่สำเร็จ: ' + errText(e), true)
          }
        },
      })
    } catch (e) {
      setTasks((l) => [...l, task])
      notify('ลบไม่สำเร็จ: ' + errText(e), true)
    }
  }, [store, notify])

  const toggleDone = useCallback((t) => {
    updateTask(t.id, { done: !t.done, doneAt: t.done ? null : new Date().toISOString() })
  }, [updateTask])

  const moveTask = useCallback((id, date) => {
    const t = tasks.find((x) => x.id === id)
    if (t && t.date !== date) updateTask(id, { date })
  }, [tasks, updateTask])

  const saveFromDialog = async (form) => {
    const { isNew, task } = editing
    setEditing(null)
    const fields = {
      title: form.title, notes: form.notes, date: form.date, time: form.time, end: form.end,
      category: form.category, priority: form.priority, kind: form.kind || 'task', done: form.kind === 'note' ? false : !!form.done,
    }
    if (isNew) {
      await createTask(fields)
    } else {
      if (fields.done !== task.done) fields.doneAt = fields.done ? new Date().toISOString() : null
      await updateTask(task.id, fields)
    }
  }

  const saveCats = async (list) => {
    const prev = cats
    setCats(list)
    try {
      await store.saveCats(list)
      notify('บันทึกประเภทแล้ว')
    } catch (e) {
      setCats(prev)
      notify('บันทึกประเภทไม่สำเร็จ: ' + errText(e), true)
    }
  }

  const importTasks = async (list) => {
    try {
      const created = await store.createMany(list)
      setTasks((l) => [...l, ...created])
      notify(`นำเข้า ${created.length} งานแล้ว`)
    } catch (e) {
      notify('นำเข้าไม่สำเร็จ: ' + errText(e), true)
      throw e
    }
  }

  // ---------- ข้อมูลที่ใช้แสดงผล ----------
  const catMap = useMemo(() => Object.fromEntries(cats.map((c) => [c.id, c])), [cats])
  const catOf = useCallback((id) => catMap[id], [catMap])
  const filtered = useMemo(
    () => tasks.filter((t) => (catFilter === 'all' || t.category === catFilter) && matchesQuery(t, q)),
    [tasks, catFilter, q],
  )
  const calendarTasks = useMemo(() => (prefs.hideDone ? filtered.filter((t) => !t.done) : filtered), [filtered, prefs.hideDone])
  const byDate = useMemo(() => groupByDate(calendarTasks), [calendarTasks])
  const dayTasks = useMemo(() => filtered.filter((t) => t.date === selected).sort(sortTasks), [filtered, selected])
  const openCount = tasks.filter(isOpen).length
  const overdueCount = tasks.filter(isOverdue).length

  // ---------- การนำทาง ----------
  const setView = (v) => setPrefs({ view: v })
  const step = useCallback((dir) => {
    if (view === 'month') setCursor((c) => addMonths(c, dir))
    if (view === 'week') setCursor((c) => addDays(c, dir * 7))
  }, [view])
  const goToday = useCallback(() => { setCursor(new Date()); setSelected(todayStr()) }, [])
  const selectDate = useCallback((s) => {
    setSelected(s)
    const d = parseYmd(s)
    if (view === 'month' && (d.getMonth() !== cursor.getMonth() || d.getFullYear() !== cursor.getFullYear())) setCursor(d)
    if (view === 'week') setCursor(d)
  }, [view, cursor])
  const openNew = useCallback((date) => setEditing({
    isNew: true,
    task: { date: date ?? (view === 'list' ? todayStr() : selected), category: catFilter !== 'all' ? catFilter : cats[0]?.id },
  }), [view, selected, catFilter, cats])
  const openTask = useCallback((t) => setEditing({ isNew: false, task: t }), [])

  // คีย์ลัด
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target.closest('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return
      const k = e.key.toLowerCase()
      if (k === 'n') { e.preventDefault(); openNew() }
      else if (k === 't') goToday()
      else if (k === '1') setView('month')
      else if (k === '2') setView('week')
      else if (k === '3') setView('list')
      else if (k === 'arrowleft') step(-1)
      else if (k === 'arrowright') step(1)
      else if (k === '/') { e.preventDefault(); setSearchOpen(true); setTimeout(() => searchRef.current?.focus(), 0) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const titleShort = view === 'week' ? fmtWeekTitle(startOfWeek(cursor, prefs.weekStart), { short: true }) : null
  const title = view === 'month' ? fmtMonthTitle(cursor)
    : view === 'week' ? fmtWeekTitle(startOfWeek(cursor, prefs.weekStart))
      : 'รายการงาน'

  const viewProps = {
    cursor, weekStart: prefs.weekStart, byDate, selected, today, catOf,
    onSelect: selectDate, onOpen: openTask, onNew: openNew, onToggle: toggleDone, onMove: moveTask,
  }

  const toggleSearch = () => {
    setSearchOpen((v) => !v)
    setTimeout(() => searchRef.current?.focus(), 0)
  }
  const viewTabs = [['month', 'เดือน', IconCalendar], ['week', 'สัปดาห์', IconWeek], ['list', 'รายการ', IconList]]

  return (
    <div className={`app view-${view}`}>
      <aside className="sidebar glass" aria-label="แถบข้าง">
        <DayPanel
          date={selected}
          tasks={dayTasks}
          allTasks={filtered}
          catOf={catOf}
          cats={cats}
          catFilter={catFilter}
          onCreate={createTask}
          onOpen={openTask}
          onToggle={toggleDone}
          onMove={moveTask}
          onPickDate={selectDate}
        />
        <section className="side-sec" aria-label="ประเภท">
          <h2 className="side-label">ประเภท</h2>
          <CategoryBar cats={cats} tasks={tasks} filter={catFilter} setFilter={setCatFilter} onSaveCats={saveCats} />
          {view !== 'list' && (
            <label className="switch-row">
              <span>ซ่อนงานที่เสร็จ</span>
              <input type="checkbox" role="switch" className="switch" checked={prefs.hideDone} onChange={(e) => setPrefs({ hideDone: e.target.checked })} />
            </label>
          )}
        </section>
        <div className="stats">
          <SyncBadge store={store} sync={sync} onClick={() => (store.mode === 'github' ? store.syncNow() : setSettingsOpen(true))} />
          <span className="stat">ค้าง <b>{openCount}</b></span>
          {overdueCount > 0 && <span className="stat red">เลยกำหนด <b>{overdueCount}</b></span>}
        </div>
      </aside>

      <div className="content">
        <header className="topbar">
          {view !== 'list' && (
            <>
              <div className="capsule glass nav-cap">
                <button type="button" className="cap-btn" onClick={() => step(-1)} aria-label="ก่อนหน้า" title="ก่อนหน้า (←)"><IconLeft /></button>
                <button type="button" className="cap-btn" onClick={() => step(1)} aria-label="ถัดไป" title="ถัดไป (→)"><IconRight /></button>
              </div>
              <button type="button" className="capsule glass today-btn" onClick={goToday} title="ไปวันนี้ (T)">วันนี้</button>
            </>
          )}
          <div className="views capsule glass" role="tablist" aria-label="มุมมอง">
            {viewTabs.map(([v, l], i) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} title={`${l} (${i + 1})`}>{l}</button>
            ))}
          </div>
          <div className="capsule glass tools">
            <button type="button" className={`cap-btn${searchOpen || q ? ' active' : ''}`} onClick={toggleSearch} aria-label="ค้นหา" aria-expanded={searchOpen || !!q} title="ค้นหา (/)">
              <IconSearch />
            </button>
            <button type="button" className="cap-btn hide-mobile" onClick={() => setSettingsOpen(true)} aria-label="ตั้งค่า" title="ตั้งค่า">
              <IconSettings />
            </button>
            <button type="button" className="cap-btn add-btn" onClick={() => openNew()} title="เพิ่มงาน (N)" aria-label="เพิ่มงาน">
              <IconPlus />
            </button>
          </div>
        </header>

        {(searchOpen || q) && (
          <label className="search glass">
            <IconSearch />
            <input ref={searchRef} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหางาน" aria-label="ค้นหางาน" />
          </label>
        )}

        <h1 className="page-title" aria-label={titleShort ? title : undefined}>
          {titleShort ? <><span className="t-full">{title}</span><span className="t-short" aria-hidden="true">{titleShort}</span></> : title}
        </h1>

        <main className="main">
          {loading ? (
            <div className="loading">กำลังโหลดงาน…</div>
          ) : view === 'month' ? (
            <MonthView {...viewProps} />
          ) : view === 'week' ? (
            <WeekView {...viewProps} />
          ) : (
            <ListView tasks={filtered} catOf={catOf} cats={cats} catFilter={catFilter} onCreate={createTask} onOpen={openTask} onToggle={toggleDone} />
          )}
        </main>
      </div>

      <nav className="tabbar glass" aria-label="เมนูหลัก">
        {viewTabs.map(([v, l, Icon]) => (
          <button key={v} type="button" aria-current={view === v ? 'page' : undefined} onClick={() => setView(v)}><Icon />{l}</button>
        ))}
        <button type="button" onClick={() => setSettingsOpen(true)}><IconSettings />ตั้งค่า</button>
      </nav>

      <TaskDialog
        editing={editing}
        cats={cats}
        onSave={saveFromDialog}
        onDelete={(t) => { setEditing(null); deleteTask(t) }}
        onClose={() => setEditing(null)}
      />

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        store={store}
        sync={sync}
        onLogout={() => onLogout()}
        prefs={prefs}
        setPrefs={setPrefs}
        cats={cats}
        tasks={tasks}
        onSaveCats={saveCats}
        onImport={importTasks}
        notify={notify}
      />

      <Toast toast={toast} onDone={clearToast} />
    </div>
  )
}


function SyncBadge({ store, sync, onClick }) {
  let cls = 'local'
  let text = 'เก็บในเครื่อง'
  let title = 'ยังไม่ได้เชื่อม GitHub — แตะเพื่อตั้งค่า'
  if (store.mode === 'github') {
    const st = sync?.state || 'idle'
    title = sync?.error || 'แตะเพื่อซิงก์ตอนนี้'
    if (st === 'syncing' || st === 'idle') { cls = 'syncing'; text = 'กำลังซิงก์…' }
    else if (st === 'ok' && !sync.pending) { cls = 'cloud'; text = 'ซิงก์แล้ว' }
    else if (st === 'ok') { cls = 'syncing'; text = 'รอซิงก์' }
    else if (st === 'offline') { cls = 'local'; text = 'ออฟไลน์ · บันทึกในเครื่องไว้ก่อน' }
    else { cls = 'error'; text = 'ซิงก์ไม่สำเร็จ' }
  }
  return (
    <button type="button" className={`stat storage ${cls}`} title={title} onClick={onClick}>
      <i />{text}
    </button>
  )
}
