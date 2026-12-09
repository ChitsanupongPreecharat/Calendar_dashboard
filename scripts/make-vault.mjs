// สร้างไฟล์ vault.json ตอน build บน GitHub Actions
//
// เอา token ที่ใช้เข้า repo ข้อมูล (private) มาเข้ารหัสด้วยกุญแจที่ได้จาก username + password
// (PBKDF2-SHA256 → AES-256-GCM) แล้ววางไว้ในเว็บ
// ในเว็บจึงไม่มีทั้ง token และรหัสผ่านแบบตัวอักษรตรงๆ ต้องใส่ username/password ถูกถึงจะถอดรหัสได้
//
// ค่าที่ต้องตั้งใน GitHub → Settings → Secrets and variables → Actions:
//   CAL_USER        ชื่อผู้ใช้สำหรับ login
//   CAL_PASS        รหัสผ่านสำหรับ login
//   CAL_DATA_TOKEN  fine-grained token ที่มีสิทธิ์ Contents: Read and write กับ repo ข้อมูล
// (ไม่บังคับ) CAL_DATA_REPO  เช่น name/Calendar_data  ค่าเริ่มต้นคือ <owner>/Calendar_data

import { webcrypto as crypto } from 'node:crypto'
import { writeFileSync } from 'node:fs'

const out = process.argv[2] || 'dist/vault.json'
const { CAL_USER, CAL_PASS, CAL_DATA_TOKEN, CAL_DATA_REPO, CAL_DATA_BRANCH, GITHUB_REPOSITORY_OWNER } = process.env

if (!CAL_USER || !CAL_PASS || !CAL_DATA_TOKEN) {
  console.log('ข้าม: ยังไม่ได้ตั้ง secrets CAL_USER / CAL_PASS / CAL_DATA_TOKEN — เว็บจะใช้ระบบ login ไม่ได้')
  process.exit(0)
}

const repoFull = CAL_DATA_REPO || `${GITHUB_REPOSITORY_OWNER}/Calendar_data`
const [owner, repo] = repoFull.split('/')
const payload = JSON.stringify({
  token: CAL_DATA_TOKEN.trim(),
  owner,
  repo,
  branch: CAL_DATA_BRANCH || 'main',
  path: 'calendar-data.json',
})

const ITER = 600_000
const enc = new TextEncoder()
const salt = crypto.getRandomValues(new Uint8Array(16))
const iv = crypto.getRandomValues(new Uint8Array(12))
const material = await crypto.subtle.importKey('raw', enc.encode(`${CAL_USER.trim().toLowerCase()}:${CAL_PASS}`), 'PBKDF2', false, ['deriveKey'])
const key = await crypto.subtle.deriveKey(
  { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER },
  material,
  { name: 'AES-GCM', length: 256 },
  false,
  ['encrypt'],
)
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(payload)))
const b64 = (u) => Buffer.from(u).toString('base64')

writeFileSync(out, JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) }))
console.log(`สร้าง ${out} แล้ว (repo ข้อมูล: ${owner}/${repo})`)
