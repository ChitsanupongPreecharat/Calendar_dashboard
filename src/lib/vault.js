// ถอดรหัส vault.json ด้วย username + password เพื่อเอาค่าเชื่อมต่อ repo ข้อมูล
// (ไฟล์นี้สร้างตอน build โดย scripts/make-vault.mjs)

const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

// ลองหา vault.json ในเว็บนี้ก่อน ถ้าไม่มี (เช่นรันบนเครื่องด้วย npm run dev) ใช้ของเว็บจริงตาม VITE_VAULT_URL
export async function fetchVault() {
  const urls = ['vault.json', import.meta.env.VITE_VAULT_URL].filter(Boolean)
  let networkError = false
  for (const url of urls) {
    try {
      const r = await fetch(url, { cache: 'no-store' })
      if (r.ok) return await r.json()
    } catch {
      networkError = true
    }
  }
  if (networkError) throw new Error('เชื่อมต่อเว็บไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่')
  return null
}

export async function unlockVault(vault, username, password) {
  const enc = new TextEncoder()
  const material = await crypto.subtle.importKey(
    'raw', enc.encode(`${username.trim().toLowerCase()}:${password}`), 'PBKDF2', false, ['deriveKey'],
  )
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: unb64(vault.salt), iterations: vault.iter },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.iv) }, key, unb64(vault.ct))
    return JSON.parse(new TextDecoder().decode(plain))
  } catch {
    return null // รหัสไม่ถูก
  }
}
