import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' ทำให้ไฟล์ที่ build แล้วใช้ได้ทั้งบน GitHub Pages (/Calendar_dashboard/) และเปิดในเครื่อง
export default defineConfig({
  plugins: [react()],
  base: './',
})
