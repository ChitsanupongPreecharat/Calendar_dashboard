import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { writeFileSync } from 'node:fs'
import { buildGas } from './scripts/build-gas.mjs'

// ตอนรันบนเครื่อง (npm run dev) ยังไม่มี vault.json → ใช้ของเว็บจริง จะได้ login ด้วยบัญชีเดียวกัน
const VAULT_URL = process.env.VITE_VAULT_URL || 'https://chitsanupongpreecharat.github.io/Calendar_dashboard/vault.json'

// โค้ด Google Apps Script (gas/) → public/google-apps-script.js ให้แอปมีปุ่มคัดลอก + รู้เวอร์ชันล่าสุด
const gas = buildGas()
writeFileSync(new URL('./public/google-apps-script.js', import.meta.url), gas.code)

// base './' ทำให้ไฟล์ที่ build แล้วใช้ได้ทั้งบน GitHub Pages (/Calendar_dashboard/) และเปิดในเครื่อง
export default defineConfig({
  plugins: [react()],
  base: './',
  define: {
    'import.meta.env.VITE_VAULT_URL': JSON.stringify(VAULT_URL),
    'import.meta.env.VITE_GAS_VERSION': JSON.stringify(gas.version),
  },
})
