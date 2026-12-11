// รวม gas/lib.mjs + gas/main.js เป็นไฟล์เดียวสำหรับวางใน Google Apps Script
// vite.config.js เรียกตอน dev/build → public/google-apps-script.js (แอปมีปุ่มคัดลอกไฟล์นี้)

import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))

export function buildGas() {
  const lib = readFileSync(root + 'gas/lib.mjs', 'utf8')
  if (/^\s*import\s/m.test(lib)) throw new Error('gas/lib.mjs ต้องไม่มี import (Apps Script ไม่รองรับ)')
  const main = readFileSync(root + 'gas/main.js', 'utf8')
  // main ก่อน: Apps Script จะเลือกฟังก์ชันแรก (checkSetup) ไว้ให้ในเมนู Run
  const body = (main + '\n' + lib.replace(/^export /gm, '')).replace(/\r\n/g, '\n') // Windows (CRLF) กับ CI ได้เวอร์ชันเดียวกัน
  const version = createHash('sha256').update(body).digest('hex').slice(0, 8)
  const code = `// ปฏิทินงาน (Calendar_dashboard) → Google Calendar · เวอร์ชันสคริปต์ ${version}
//
// วิธีติดตั้ง (ครั้งเดียว, ดูแบบมีรูปใน README หัวข้อ "ส่งงานไป Google Calendar"):
// 1. https://script.google.com → New project → ลบโค้ดเดิมทั้งหมด แล้ววางไฟล์นี้ → Save
// 2. ทางซ้ายกด Services (+) → Google Calendar API → Add
// 3. เลือกฟังก์ชัน checkSetup ด้านบน → Run → อนุญาตสิทธิ์ (ถ้าขึ้น "Google hasn't verified this app"
//    กด Advanced → Go to ... (unsafe) → Allow — เป็นสคริปต์ของคุณเอง)
// 4. Deploy → New deployment → ⚙ Web app → Execute as: Me, Who has access: Anyone → Deploy
// 5. คัดลอก Web app URL ไปวางในแอป: ตั้งค่า → Google Calendar → เชื่อมต่อ
//
// อัปเดตโค้ดทีหลัง: วางโค้ดใหม่ → Save → Deploy → Manage deployments → ✏️ → Version: New version → Deploy
// (URL เดิมใช้ต่อได้ ไม่ต้องเชื่อมต่อใหม่)

const SCRIPT_VERSION = '${version}'

${body}`
  return { code, version }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { code, version } = buildGas()
  const out = process.argv[2] || root + 'public/google-apps-script.js'
  writeFileSync(out, code)
  console.log(`เขียน ${out} แล้ว (เวอร์ชัน ${version})`)
}
