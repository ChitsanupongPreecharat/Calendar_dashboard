# ปฏิทินงาน (Calendar Dashboard)

เว็บแอปบันทึกงานที่ดูได้ทั้ง**แบบปฏิทิน** (เดือน / สัปดาห์) และ**แบบ To-do list** งานชิ้นเดียวกันจะแสดงในทุกมุมมอง
หน้าจอออกแบบให้ใช้บนแท็บเล็ต (iPad) และคอมเป็นหลัก ส่วนมือถือก็ใช้ได้

- React 19 + Vite ไม่มี backend
- **ฐานข้อมูลคือ private repo บน GitHub** เก็บงานทั้งหมดเป็นไฟล์ JSON ผ่าน GitHub API จึงไม่ต้องสมัครบริการอื่น
- มีระบบ login ด้วย username/password โดย token ถูกซ่อนไว้หลังบ้าน
- Deploy ขึ้น GitHub Pages อัตโนมัติด้วย GitHub Actions

## ความสามารถ

- **มุมมองเดือน**: แตะวันเพื่อดูงานของวันนั้นในแผงด้านขวา ดับเบิลคลิกเพื่อเพิ่มงาน และลากงานไปวางที่วันอื่นเพื่อเลื่อนวัน
- **มุมมองสัปดาห์**: แสดง 7 วันเป็นคอลัมน์ ถ้าจอแคบ (เช่น iPad แนวตั้ง) จะเรียงเป็นแถวแทน
- **มุมมองรายการ (To-do)**: แบ่งกลุ่มเป็น เลยกำหนด / วันนี้ / พรุ่งนี้ / 7 วันข้างหน้า / หลังจากนั้น / ไม่ระบุวัน / เสร็จแล้ว
- **เพิ่มงานเร็ว**: พิมพ์แล้วกด Enter ใส่เวลานำหน้าได้ เช่น `09:30 ประชุมทีม` หรือ `14.00-15.30 นำเสนองาน`
- หมวดงานพร้อมสี (แก้ไขได้), ติดธงงานสำคัญ, ค้นหา, กรองตามหมวด, ซ่อนงานที่เสร็จแล้ว
- ลบงานแล้วกด "เลิกทำ" ได้, สำรองและนำเข้าข้อมูลเป็นไฟล์ JSON
- ธีมสว่าง/มืด, เลือกให้สัปดาห์เริ่มวันอาทิตย์หรือวันจันทร์, แสดงปีเป็น พ.ศ.
- คีย์ลัดบนคอม: `N` เพิ่มงาน, `T` ไปวันนี้, `1` `2` `3` สลับมุมมอง, `←` `→` เลื่อนช่วง, `/` ค้นหา
- เพิ่มไว้ที่หน้าจอโฮมของ iPad ได้ (Safari → แชร์ → เพิ่มไปยังหน้าจอโฮม) แล้วจะเปิดเต็มจอเหมือนแอป

## ระบบ login และที่เก็บข้อมูล

- เว็บอยู่บน GitHub Pages แบบ public ส่วนข้อมูลงานอยู่ใน **private repo `Calendar_data`** (ไฟล์ `calendar-data.json`)
- ตอน build, GitHub Actions เอา token ที่เข้า `Calendar_data` ได้ไปเข้ารหัสด้วย username + password
  (PBKDF2-SHA256 600,000 รอบ → AES-256-GCM) แล้วเก็บเป็นไฟล์ `vault.json` ไว้ในเว็บ
- ในโค้ดและในเว็บ **ไม่มี token หรือรหัสผ่านแบบตัวอักษรตรงๆ** ต้องพิมพ์ username/password ถูกต้องถึงจะถอดรหัสได้
- login ครั้งเดียวแล้วเครื่องนั้นจะจำไว้ จนกว่าจะกด **ตั้งค่า → ออกจากระบบ**
- แก้ไขงานแล้ว แอปจะบันทึกในเครื่องก่อน แล้วส่งขึ้น GitHub ภายในไม่กี่วินาที (1 ครั้ง = 1 commit จึงดูประวัติย้อนหลังได้)
- แอปส่งข้อมูลขึ้นทันทีที่แก้ และเช็กข้อมูลใหม่จากเครื่องอื่นทุก 5 วินาที รวมถึงทุกครั้งที่สลับกลับมาที่แอป ถ้าแก้จากหลายเครื่องพร้อมกันจะรวมข้อมูลรายงานให้ และออฟไลน์ก็ยังใช้ได้

> ความปลอดภัย: `vault.json` เปิดให้ทุกคนดาวน์โหลดได้ ความปลอดภัยจึงขึ้นกับว่ารหัสผ่านเดายากแค่ไหน
> ใช้รหัสผ่านยาวๆ ที่ไม่ใช่ข้อมูลส่วนตัว (เช่น เบอร์โทรหรือวันเกิด) และให้ token มีสิทธิ์แค่ `Calendar_data` เท่านั้น
> ถ้าสงสัยว่ารหัสหลุด ให้เปลี่ยน `CAL_PASS` แล้วลบ token เก่าและสร้างใหม่

---

## ตั้งค่าหลังบ้าน (ครั้งเดียว)

### 1) สร้าง token สำหรับ repo ข้อมูล

1. เปิด https://github.com/settings/personal-access-tokens/new (Fine-grained token)
2. **Repository access** → *Only select repositories* → เลือก **Calendar_data** อย่างเดียว
3. **Permissions → Repository permissions → Contents** → **Read and write**
4. กด **Generate token** แล้วคัดลอกไว้

### 2) ใส่ secrets ใน repo `Calendar_dashboard`

ไปที่ **Settings → Secrets and variables → Actions → New repository secret** แล้วเพิ่ม 3 ตัวนี้

| Name | ค่า |
|---|---|
| `CAL_USER` | ชื่อผู้ใช้สำหรับ login |
| `CAL_PASS` | รหัสผ่านสำหรับ login |
| `CAL_DATA_TOKEN` | token จากขั้นที่ 1 |

(ไม่บังคับ) ถ้า repo ข้อมูลไม่ได้ชื่อ `Calendar_data` ให้เพิ่ม **Variable** ชื่อ `CAL_DATA_REPO` เป็น `ชื่อผู้ใช้/ชื่อrepo`

### 3) Deploy ใหม่

push โค้ด หรือไปที่แท็บ **Actions → Deploy to GitHub Pages → Run workflow**
ทุกครั้งที่เปลี่ยน secrets ต้อง deploy ใหม่ และทุกเครื่องต้อง login ใหม่

### GitHub Pages

**Settings → Pages → Source** ต้องเป็น **GitHub Actions**
และ repo `Calendar_dashboard` ต้องเป็น public (ถ้าใช้ GitHub Free) ส่วน `Calendar_data` ต้องเป็น private

---

## รันบนเครื่อง (สำหรับพัฒนาต่อ)

```bash
npm install
npm run dev
```

## โครงสร้างโค้ด

```
src/
  App.jsx                 หน้าหลัก: สถานะ, การนำทาง, เพิ่ม/แก้/ลบงาน, คีย์ลัด
  lib/github.js           เก็บข้อมูลใน private repo + ซิงก์/รวมข้อมูลหลายเครื่อง
  lib/vault.js            ถอดรหัส vault.json ด้วย username/password
  lib/local.js            เก็บข้อมูลในเบราว์เซอร์ (ใช้เมื่อยังไม่เชื่อม GitHub)
  lib/dates.js            จัดการวันที่ภาษาไทย / พ.ศ.
  lib/tasks.js            เรียงและจัดกลุ่มงาน
  lib/dnd.js              ลากงานไปวาง
  components/
    Login.jsx             หน้า login (ถอดรหัส vault.json)
    Setup.jsx             เชื่อมต่อด้วย token เอง (สำรอง)
    MonthView.jsx         ปฏิทินรายเดือน
    WeekView.jsx          ปฏิทินรายสัปดาห์
    ListView.jsx          To-do list
    DayPanel.jsx          แผงงานของวันที่เลือก + งานเลยกำหนด
    TaskDialog.jsx        ฟอร์มเพิ่ม/แก้ไขงาน
    SettingsDialog.jsx    ตั้งค่า, หมวดหมู่, สำรองข้อมูล
.github/workflows/deploy.yml  build + สร้าง vault.json แล้ว deploy ขึ้น GitHub Pages
scripts/make-vault.mjs        เข้ารหัส token ด้วย username/password
```

## ไอเดียทำต่อ

- งานที่ทำซ้ำ (ทุกวัน / ทุกสัปดาห์ / ทุกเดือน)
- แจ้งเตือนก่อนถึงเวลา
- Checklist ย่อยภายในงาน
- นำเข้าปฏิทินจาก iPhone (ไฟล์ .ics)
