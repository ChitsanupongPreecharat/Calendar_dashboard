import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// ตอนรันบนเครื่อง (npm run dev) ยังไม่มี vault.json → ใช้ของเว็บจริง จะได้ login ด้วยบัญชีเดียวกัน
const VAULT_URL = process.env.VITE_VAULT_URL || 'https://chitsanupongpreecharat.github.io/Calendar_dashboard/vault.json'

// base './' ทำให้ไฟล์ที่ build แล้วใช้ได้ทั้งบน GitHub Pages (/Calendar_dashboard/) และเปิดในเครื่อง
export default defineConfig({
  plugins: [react()],
  base: './',
  define: {
    'import.meta.env.VITE_VAULT_URL': JSON.stringify(VAULT_URL),
  },
})
