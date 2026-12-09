import { useState } from 'react'
import { connect, guessRepo, seedCache, DEFAULT_BRANCH, DEFAULT_PATH } from '../lib/github'
import { readLocalData, clearLocalTasks } from '../lib/local'

const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new'

// หน้าเชื่อมต่อ GitHub (ไม่ต้องสมัครบริการอื่น)
export default function Setup({ initial, onDone, onSkip, onCancel }) {
  const [token, setToken] = useState('')
  const [repoFull, setRepoFull] = useState(initial ? `${initial.owner}/${initial.repo}` : guessRepo())
  const [branch, setBranch] = useState(initial?.branch || DEFAULT_BRANCH)
  const [path, setPath] = useState(initial?.path || DEFAULT_PATH)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const cfg = await connect({ token, repoFull, branch, path })
      const local = readLocalData()
      seedCache(cfg, local)
      if (local.tasks.length) clearLocalTasks()
      onDone(cfg)
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-wrap">
      <form className="login setup" onSubmit={submit}>
        <img src="icons/icon.svg" alt="" width="52" height="52" />
        <h1>{initial ? 'เปลี่ยน token / repo' : 'เชื่อมต่อที่เก็บข้อมูล'}</h1>
        <p className="muted">เก็บงานเป็นไฟล์ใน private repo บน GitHub ของคุณ เปิดจากเครื่องไหนก็เห็นข้อมูลเดียวกัน</p>

        <ol className="steps">
          <li>เปิด <a href={TOKEN_URL} target="_blank" rel="noreferrer">หน้าสร้าง token ของ GitHub</a> (Fine-grained token)</li>
          <li><b>Repository access</b> → <i>Only select repositories</i> → เลือก repo ที่จะเก็บข้อมูล</li>
          <li><b>Permissions</b> → <i>Contents</i> → <b>Read and write</b></li>
          <li>กด <b>Generate token</b> แล้วคัดลอกมาวางด้านล่าง</li>
        </ol>

        <label className="field">
          <span>Token</span>
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="github_pat_…"
            required
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <label className="field">
          <span>Repo ที่เก็บข้อมูล (ต้องเป็น private)</span>
          <input
            value={repoFull}
            onChange={(e) => setRepoFull(e.target.value)}
            placeholder="ชื่อผู้ใช้/ชื่อrepo"
            required
            autoCapitalize="off"
            spellCheck={false}
          />
        </label>
        <details className="adv">
          <summary>ตั้งค่าเพิ่มเติม</summary>
          <div className="grid2">
            <label className="field"><span>Branch</span><input value={branch} onChange={(e) => setBranch(e.target.value)} spellCheck={false} /></label>
            <label className="field"><span>ไฟล์</span><input value={path} onChange={(e) => setPath(e.target.value)} spellCheck={false} /></label>
          </div>
          <p className="hint">ข้อมูลเก็บแยกไว้ใน branch <code>{branch || DEFAULT_BRANCH}</code> จึงไม่ปนกับโค้ด และไม่ทำให้เว็บ build ใหม่ทุกครั้งที่บันทึก</p>
        </details>

        {err && <p className="msg err">{err}</p>}
        <button className="btn primary block" disabled={busy || !token.trim() || !repoFull.trim()}>
          {busy ? 'กำลังตรวจสอบ…' : 'เชื่อมต่อ'}
        </button>
        <p className="hint">token จะถูกเก็บในเบราว์เซอร์เครื่องนี้เท่านั้น ต้องใส่ครั้งเดียวต่อเครื่อง</p>
        {onCancel && <button type="button" className="link" onClick={onCancel}>ยกเลิก</button>}
        {onSkip && <button type="button" className="link" onClick={onSkip}>ข้ามไปก่อน (เก็บในเครื่องนี้)</button>}
      </form>
    </div>
  )
}
