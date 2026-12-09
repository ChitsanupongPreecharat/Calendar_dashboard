import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/ibm-plex-sans-thai/thai-400.css'
import '@fontsource/ibm-plex-sans-thai/thai-500.css'
import '@fontsource/ibm-plex-sans-thai/thai-600.css'
import '@fontsource/ibm-plex-sans-thai/thai-700.css'
import '@fontsource/ibm-plex-sans-thai/latin-400.css'
import '@fontsource/ibm-plex-sans-thai/latin-500.css'
import '@fontsource/ibm-plex-sans-thai/latin-600.css'
import '@fontsource/ibm-plex-sans-thai/latin-700.css'
import App from './App'
import './styles.css'

// ใช้ธีมที่เลือกไว้ตั้งแต่หน้า login (ค่าเริ่มต้น: ดำ)
try {
  const theme = JSON.parse(localStorage.getItem('calendar-dashboard:prefs'))?.theme || 'dark'
  if (theme !== 'auto') document.documentElement.dataset.theme = theme
} catch {
  document.documentElement.dataset.theme = 'dark'
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
