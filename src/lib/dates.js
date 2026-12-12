// ตัวช่วยเรื่องวันที่ (ภาษาไทย, ปี พ.ศ.) — วันที่เก็บเป็นสตริง 'YYYY-MM-DD' ตามเวลาท้องถิ่น

export const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
export const TH_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
export const TH_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
export const TH_DAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']

const pad = (n) => String(n).padStart(2, '0')

export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseYmd = (s) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const todayStr = () => ymd(new Date())
export const addDays = (d, n) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() + n)
  return x
}
export const addDaysStr = (s, n) => ymd(addDays(parseYmd(s), n))
export const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1)
export const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1)
export const startOfWeek = (d, weekStart = 0) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  return addDays(x, -((x.getDay() - weekStart + 7) % 7))
}
export const be = (y) => y + 543

export const fmtMonthTitle = (d) => `${TH_MONTHS[d.getMonth()]} ${be(d.getFullYear())}`
export const fmtLong = (s) => {
  const d = parseYmd(s)
  return `${TH_DAYS[d.getDay()]}ที่ ${d.getDate()} ${TH_MONTHS[d.getMonth()]} ${be(d.getFullYear())}`
}
export const fmtShort = (s) => {
  const d = parseYmd(s)
  return `${d.getDate()} ${TH_MONTHS_SHORT[d.getMonth()]}`
}
// short = ไม่ใส่ปี (ใช้บนจอมือถือ ให้หัวอยู่แถวเดียว)
export const fmtWeekTitle = (start, { short = false } = {}) => {
  const end = addDays(start, 6)
  const sameMonth = start.getMonth() === end.getMonth()
  const sameYear = start.getFullYear() === end.getFullYear()
  const left = sameMonth
    ? `${start.getDate()}`
    : `${start.getDate()} ${TH_MONTHS_SHORT[start.getMonth()]}${sameYear || short ? '' : ' ' + be(start.getFullYear())}`
  return `${left} – ${end.getDate()} ${TH_MONTHS_SHORT[end.getMonth()]}${short ? '' : ' ' + be(end.getFullYear())}`
}

// ข้อความวันที่แบบสัมพัทธ์สำหรับแถวงาน
export const fmtRelative = (s) => {
  const t = todayStr()
  if (s === t) return 'วันนี้'
  if (s === addDaysStr(t, 1)) return 'พรุ่งนี้'
  if (s === addDaysStr(t, -1)) return 'เมื่อวาน'
  const d = parseYmd(s)
  const now = new Date()
  return d.getFullYear() === now.getFullYear()
    ? `${TH_DAYS_SHORT[d.getDay()]} ${fmtShort(s)}`
    : `${fmtShort(s)} ${be(d.getFullYear())}`
}

export const fmtTimeRange = (t) => {
  if (!t.time) return ''
  return t.end ? `${t.time}–${t.end}` : t.time
}
