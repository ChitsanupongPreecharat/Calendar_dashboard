// เก็บข้อมูลในเบราว์เซอร์ (localStorage) — ใช้เมื่อยังไม่ได้เชื่อม GitHub

export const DEFAULT_CATS = [
  { id: 'work', name: 'งาน', color: '#3b6fe0' },
  { id: 'meeting', name: 'ประชุม', color: '#e0782f' },
  { id: 'study', name: 'เรียน', color: '#8b5cf6' },
  { id: 'personal', name: 'ส่วนตัว', color: '#10a37f' },
]

export const newId = () =>
  (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  }))

// ---------- localStorage ----------
const LS_KEY = 'calendar-dashboard:data'

const readLocal = () => {
  try {
    const v = JSON.parse(localStorage.getItem(LS_KEY))
    if (v && Array.isArray(v.tasks)) return { tasks: v.tasks, cats: v.cats?.length ? v.cats : DEFAULT_CATS }
  } catch { /* ข้อมูลเสียหรือเข้าถึงไม่ได้ */ }
  return { tasks: [], cats: DEFAULT_CATS }
}
const writeLocal = (data) => {
  localStorage.setItem(LS_KEY, JSON.stringify(data))
}

export const hasLocalTasks = () => readLocal().tasks.length > 0
export const readLocalData = readLocal
export const clearLocalTasks = () => {
  const d = readLocal()
  writeLocal({ ...d, tasks: [] })
}

export const localStore = {
  mode: 'local',

  async loadAll() {
    return readLocal()
  },

  async createTask(t) {
    const d = readLocal()
    const now = new Date().toISOString()
    const task = { ...t, id: t.id || newId(), createdAt: now, updatedAt: now }
    d.tasks.push(task)
    writeLocal(d)
    return task
  },

  async createMany(list) {
    const d = readLocal()
    const now = new Date().toISOString()
    const created = list.map((t) => ({ ...t, id: newId(), createdAt: t.createdAt || now, updatedAt: now }))
    d.tasks.push(...created)
    writeLocal(d)
    return created
  },

  async updateTask(id, patch) {
    const d = readLocal()
    const i = d.tasks.findIndex((x) => x.id === id)
    if (i < 0) throw new Error('ไม่พบงานนี้')
    d.tasks[i] = { ...d.tasks[i], ...patch, updatedAt: new Date().toISOString() }
    writeLocal(d)
    return d.tasks[i]
  },

  async deleteTask(id) {
    const d = readLocal()
    d.tasks = d.tasks.filter((x) => x.id !== id)
    writeLocal(d)
  },

  async saveCats(cats) {
    const d = readLocal()
    writeLocal({ ...d, cats })
  },

  // ซิงก์ระหว่างแท็บในเบราว์เซอร์เดียวกัน
  subscribe(_userId, { onReload }) {
    const fn = (e) => { if (e.key === LS_KEY) onReload() }
    window.addEventListener('storage', fn)
    return () => window.removeEventListener('storage', fn)
  },
}

