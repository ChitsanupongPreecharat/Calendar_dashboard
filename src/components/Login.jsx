import { useEffect, useState } from 'react'
import { fetchVault, unlockVault } from '../lib/vault'

// หน้า login: ถอดรหัส vault ด้วย username/password แล้วเชื่อม repo ข้อมูลให้อัตโนมัติ
export default function Login({ notice, onLogin, onManual }) {
  const [vault, setVault] = useState(undefined) // undefined = กำลังโหลด, null = ยังไม่ได้ตั้งค่าหลังบ้าน
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(notice || '')

  useEffect(() => {
    fetchVault().then(setVault).catch((e) => { setVault(null); setErr(e.message) })
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const v = vault || (await fetchVault())
      if (!v) throw new Error('ยังไม่ได้ตั้งค่าหลังบ้าน (vault.json) — ดูขั้นตอนใน README')
      const cfg = await unlockVault(v, username, password)
      if (!cfg) {
        setPassword('')
        throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง')
      }
      onLogin(cfg)
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-wrap">
      <form className="login" onSubmit={submit}>
        <img src="icons/icon.svg" alt="" width="52" height="52" />
        <h1>ปฏิทินงาน</h1>
        <p className="muted">เข้าสู่ระบบเพื่อดูงานของคุณ</p>
        <label className="field">
          <span>ชื่อผู้ใช้</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            autoComplete="username"
            autoCapitalize="off"
            spellCheck={false}
          />
        </label>
        <label className="field">
          <span>รหัสผ่าน</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </label>
        {err && <p className="msg err">{err}</p>}
        {vault === null && !err && (
          <p className="msg err">ยังไม่ได้ตั้งค่าหลังบ้าน (vault.json) — ดูขั้นตอนใน README</p>
        )}
        <button className="btn primary block" disabled={busy || vault === undefined}>
          {busy ? 'กำลังตรวจสอบ…' : 'เข้าสู่ระบบ'}
        </button>
        {vault === null && (
          <button type="button" className="link" onClick={onManual}>เชื่อมต่อด้วย token เอง</button>
        )}
      </form>
    </div>
  )
}
