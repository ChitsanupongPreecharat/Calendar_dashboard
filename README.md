# ปฏิทินงาน (Calendar Dashboard)

เว็บแอปบันทึกงานที่ดูได้ทั้ง**แบบปฏิทิน** (เดือน / สัปดาห์) และ**แบบ To-do list** งานชิ้นเดียวกันจะแสดงในทุกมุมมอง
หน้าจอออกแบบให้ใช้บนแท็บเล็ต (iPad) และคอมเป็นหลัก ส่วนมือถือก็ใช้ได้

- React 19 + Vite ไม่มี backend
- **ฐานข้อมูลคือ private repo บน GitHub** เก็บงานทั้งหมดเป็นไฟล์ JSON ผ่าน GitHub API จึงไม่ต้องสมัครบริการอื่น
- มีระบบ login ด้วย username/password โดย token ถูกซ่อนไว้หลังบ้าน
- Deploy ขึ้น GitHub Pages อัตโนมัติด้วย GitHub Actions
- **ส่งงานไป Google Calendar อัตโนมัติ** แยกปฏิทินตามประเภท ให้วิดเจ็ตปฏิทินบน iPhone เห็นงานโดยไม่ต้องเปิดแอป ([วิธีตั้งค่า](#google-calendar))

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

<a id="google-calendar"></a>

## ส่งงานไป Google Calendar (ให้วิดเจ็ตบน iPhone เห็นงาน)

GitHub Actions (`.github/workflows/gcal-sync.yml`) อ่านไฟล์งานจาก repo ข้อมูล แล้วส่งไปที่ Google Calendar ผ่าน **service account** ของ Google
(ไม่มี token หมดอายุ จึงไม่ต้องล็อกอิน Google ซ้ำ)

- แต่ละ**ประเภท**จะได้ปฏิทินของตัวเองใน Google เช่น งาน / ประชุม / เรียน / ส่วนตัว ตั้งสีให้แต่ละปฏิทินได้ วิดเจ็ตบน iPhone จะแสดงงานตามสีนั้น
- แอปสั่งส่งทันทีหลังแก้งาน (ภายในประมาณ 1 นาที) และ GitHub ส่งซ้ำให้เองทุก 15 นาทีเผื่อพลาด
- งานที่ไม่ระบุวันจะไม่ถูกส่ง · ไม่มีเวลา = event ทั้งวัน · มีเวลาเริ่มแต่ไม่มีเวลาจบ = ยาว 1 ชั่วโมง
- งานที่เสร็จแล้วขึ้นต้นด้วย `✓` · งานสำคัญขึ้นต้นด้วย `❗` · รายละเอียดงานไปอยู่ในโน้ตของ event
- ซิงก์**ทางเดียว** (แอป → Google): แก้ event พวกนี้ใน Google แล้วจะถูกเขียนทับในรอบถัดไป ส่วน event ที่เพิ่มเองในปฏิทินนั้นจะไม่ถูกแตะ
- ลบประเภทในแอป ปฏิทินของประเภทนั้นใน Google จะถูกลบด้วย งานที่ไม่มีประเภทแล้วจะไปอยู่ปฏิทิน "อื่นๆ"

### ตั้งค่าครั้งเดียว

**1) สร้างโปรเจกต์ใน Google Cloud และเปิด Calendar API** (ใช้บัญชี Gmail เดิม ฟรี)

1. เปิด https://console.cloud.google.com/projectcreate ตั้งชื่อ เช่น `calendar-dashboard` แล้วกด **Create**
2. เปิด https://console.cloud.google.com/apis/library/calendar-json.googleapis.com เลือกโปรเจกต์ที่เพิ่งสร้าง (มุมซ้ายบน) แล้วกด **Enable**

**2) สร้าง service account และไฟล์คีย์**

1. เปิด https://console.cloud.google.com/iam-admin/serviceaccounts (โปรเจกต์เดิม) → **+ Create service account**
2. ตั้งชื่อ เช่น `calendar-sync` → **Create and continue** → ข้ามหน้าสิทธิ์ (ไม่ต้องเลือก role) → **Done**
3. กดเข้าไปที่ service account ที่สร้าง → แท็บ **Keys** → **Add key → Create new key → JSON → Create** จะได้ไฟล์ `.json` มา 1 ไฟล์

> คีย์นี้เข้าถึงได้แค่ปฏิทินที่ service account สร้างเอง (เข้า Gmail หรือปฏิทินอื่นของคุณไม่ได้) แต่ก็ห้ามแชร์หรือ commit ไฟล์นี้
> ใส่ใน GitHub (ขั้นที่ 3) เสร็จแล้วลบไฟล์ทิ้งได้เลย

**3) ใส่ค่าใน GitHub** — repo `Calendar_dashboard` → **Settings → Secrets and variables → Actions**

| แท็บ | Name | ค่า |
|---|---|---|
| Secrets | `GCAL_SERVICE_ACCOUNT` | เปิดไฟล์ `.json` จากขั้นที่ 2 ด้วย Notepad แล้วคัดลอก**ทั้งไฟล์**มาวาง |
| Variables | `GCAL_SHARE_WITH` | อีเมล Gmail ที่จะให้ปฏิทินไปขึ้น (ใส่หลายอีเมลคั่นด้วย `,` ได้) |

**4) ส่งรอบแรก** — แท็บ **Actions → Sync to Google Calendar → Run workflow**
รอสักครู่จนขึ้นเครื่องหมายถูกสีเขียว (กดเข้าไปดู log จะเห็นแค่ตัวเลข เช่น `event: เพิ่ม 25, ...`)

**5) รับปฏิทินเข้า Google Calendar** — จะมีอีเมลแจ้งว่ามีคนแชร์ปฏิทินให้ (1 ฉบับต่อ 1 ประเภท ถ้าไม่เจอให้ดูในสแปม)
กด **Add this calendar** ในทุกฉบับ

**6) ตั้งสี** — ในแอป: **ตั้งค่า → Google Calendar** จะมีรหัสสีของแต่ละประเภท (แตะเพื่อคัดลอก)
ใน Google Calendar บนคอม: กด ⋮ ข้างชื่อปฏิทินทางซ้าย → ปุ่ม **+** (สีที่กำหนดเอง) → วางรหัสสี

**7) ให้ขึ้นบน iPhone**

1. iPhone: **ตั้งค่า → แอป → ปฏิทิน → บัญชีปฏิทิน** → เพิ่มบัญชี Google (ถ้ายังไม่มี) และเปิด **ปฏิทิน**
2. บนคอม เปิด https://calendar.google.com/calendar/syncselect ติ๊กปฏิทินใหม่ทุกอัน แล้วกด **Save** (ถ้าไม่ติ๊ก จะไม่ขึ้นบน iPhone)
3. iPhone: แอป **ปฏิทิน** → **ปฏิทิน** (ด้านล่าง) → ติ๊กปฏิทินใหม่ แล้วปัดลงเพื่อรีเฟรช
4. ให้ดึงข้อมูลบ่อยขึ้น: **ตั้งค่า → แอป → ปฏิทิน → บัญชีปฏิทิน → ดึงข้อมูลใหม่** → Google = **ดึงข้อมูล** และเลือก **ทุก 15 นาที**
5. เพิ่มวิดเจ็ต: กดค้างที่หน้าจอโฮม → **แก้ไข → เพิ่มวิดเจ็ต → ปฏิทิน**

**8) (แนะนำ) ให้แอปสั่งส่งได้ทันที** — ถ้าไม่ทำขั้นนี้ GitHub จะส่งให้ทุก 15 นาทีแทน

1. เปิด https://github.com/settings/personal-access-tokens/new (Fine-grained token) ตั้งชื่อ เช่น `calendar-actions`
2. **Repository access → Only select repositories →** เลือก **Calendar_dashboard** อย่างเดียว
3. **Permissions → Repository permissions → Actions → Read and write** แล้วกด **Generate token**
4. ใส่เป็น secret ชื่อ `CAL_ACTIONS_TOKEN` ใน repo `Calendar_dashboard` (ที่เดียวกับขั้นที่ 3)
5. Deploy ใหม่: **Actions → Deploy to GitHub Pages → Run workflow**
6. ทุกเครื่องที่ใช้แอป: **ตั้งค่า → ออกจากระบบ** แล้วล็อกอินใหม่ 1 ครั้ง

### ถ้ามีปัญหา

- **ดูสถานะ**: ในแอป **ตั้งค่า → Google Calendar** จะบอกเวลาที่ส่งล่าสุด กดที่ข้อความเพื่อเปิด log ได้
- **ส่งไม่สำเร็จ / ล็อกอิน Google ไม่สำเร็จ**: ตรวจว่า `GCAL_SERVICE_ACCOUNT` เป็น JSON ทั้งไฟล์ และกด Enable Calendar API ในโปรเจกต์เดียวกับ service account แล้ว
- **ปฏิทินไม่ขึ้นบน iPhone**: ทำขั้นที่ 7.2 (syncselect) ให้ครบ แล้วเปิดแอปปฏิทินบน iPhone เพื่อให้ดึงข้อมูลใหม่
- **ไม่ได้อีเมลชวนเพิ่มปฏิทิน**: ตรวจตัวแปร `GCAL_SHARE_WITH` แล้วรัน workflow ใหม่ (ระบบจะแชร์ให้เฉพาะอีเมลที่ยังไม่ได้แชร์)
- iPhone ดึงข้อมูลจาก Google ประมาณทุก 15 นาที วิดเจ็ตจึงอาจช้ากว่าแอปเล็กน้อย
- repo นี้เป็น public **log ของ Actions ทุกคนเปิดดูได้** สคริปต์จึงพิมพ์แค่จำนวน ไม่มีชื่องานหรือรายละเอียด

---

## รันบนเครื่อง (สำหรับพัฒนาต่อ)

```bash
npm install
npm run dev
npm test      # เทสต์ส่วนแปลงงานเป็น event ของ Google Calendar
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
  lib/gcal.js             สั่ง GitHub Actions ส่งงานไป Google Calendar หลังแก้งาน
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
    GcalSection.jsx       ตั้งค่า → Google Calendar (สถานะ, ส่งทันที, รหัสสี)
.github/workflows/deploy.yml     build + สร้าง vault.json แล้ว deploy ขึ้น GitHub Pages
.github/workflows/gcal-sync.yml  ส่งงานไป Google Calendar (สั่งจากแอป + ทุก 15 นาที)
scripts/make-vault.mjs           เข้ารหัส token ด้วย username/password
scripts/gcal-sync.mjs            คุยกับ Google Calendar API ด้วย service account
scripts/gcal-lib.mjs             แปลงงานเป็น event + คำนวณสิ่งที่ต้องสร้าง/แก้/ลบ (มีเทสต์)
```

## ไอเดียทำต่อ

- งานที่ทำซ้ำ (ทุกวัน / ทุกสัปดาห์ / ทุกเดือน)
- แจ้งเตือนก่อนถึงเวลา
- Checklist ย่อยภายในงาน
- นำเข้าปฏิทินจาก iPhone (ไฟล์ .ics)
