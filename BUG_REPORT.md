# BUG REPORT

วันที่: 2026-12-12
อ้างอิง: `QA/PHASE5_SECURITY.md`, `QA/PHASE6_EXECUTION.md`
หมายเหตุ: ยังไม่มีการแก้ไข Source Code (รออนุมัติ)

---

## BUG-001 — Privilege Escalation via reset-password

- **Severity**: Critical
- **Priority**: P0
- **Module**: Auth / User Management (`registerController.js`)
- **Related TC**: TC-AUTHZ-013, TC-AUTHZ-014

**Description**
`POST /api/users/reset-password` ให้ Admin/Owner เปลี่ยนรหัสผ่านของผู้ใช้**บทบาทสูงกว่า** (เช่น Admin → Owner/Developer) หรือผู้ใช้**หออื่น** ได้ โดยระบุ `id` ตามใจ

**Steps to Reproduce**
1. Login ด้วยบัญชี Admin (role=Admin)
2. `POST /api/users/reset-password` body `{ "id": "<owner_id>", "newPassword": "hack123" }`
3. Login ด้วย `<owner_id>` + `hack123`

**Expected Result**: ปฏิเสธ (403) — Admin เปลี่ยนรหัสผ่าน Owner/Developer หรือข้ามหอไม่ได้

**Actual Result**: เปลี่ยนรหัสผ่านสำเร็จ → account takeover + privilege escalation

**Root Cause**
- Route มีแค่ `auth, adminCheck` (ตรวจ role เท่านั้น) ไม่มี `scope`/`ownsDoc`/lineage check
- `resetPasswordTenant()` ทำ `profile.findOneAndUpdate({_id:id}, {$set:{password}})` โดยไม่ตรวจ target

**Evidence**
- `server/frameworks/webserver/routes/registerRoutes.js:46`
- `server/adapters/controllers/registerController.js:485-526`

**Suggested Fix**
ตรวจก่อน reset: target role < caller role (Developer เท่านั้นที่ reset Developer ได้) + target อยู่ใน lineage/apartment เดียวกับ caller

---

## BUG-002 — IDOR: listUsers ข้าม apartment

- **Severity**: High
- **Priority**: P0
- **Module**: User Management (`registerController.js`)

**Description**
`GET /api/users` คืนรายชื่อผู้ใช้ทั้งระบบเมื่อไม่ส่ง `apartmentId` และเมื่อส่ง `apartmentId` ก็ไม่ตรวจ ownership → Owner/Admin เห็น username+role ของทุกบัญชีทุกหอ

**Steps to Reproduce**
1. Login เป็น Owner (มีหอ A)
2. `GET /api/users` (ไม่ส่ง apartmentId) หรือ `?apartmentId=<หอ B>`

**Expected Result**: คืนเฉพาะผู้ใช้ในสาย/apartment ของตัวเอง

**Actual Result**: คืนผู้ใช้ทั้งหมด / ผู้ใช้หอ B

**Root Cause**
`listUsers()` รับ `apartmentId` จาก query ตรง ๆ สร้าง `filter.apartmentId` โดยไม่ตรวจ ownership; route มีแค่ `adminCheck`

**Evidence**
- `server/frameworks/webserver/routes/registerRoutes.js:35`
- `server/adapters/controllers/registerController.js:244-284`

**Suggested Fix**
บังคับ filter ตาม lineage/apartment ของ caller + ตรวจ ownership ของ `apartmentId`

---

## BUG-003 — IDOR: user management ไม่ตรวจ target ownership

- **Severity**: High
- **Priority**: P1
- **Module**: User Management (`registerController.js`, `permissionController.js`)

**Description**
`PUT/DELETE /users/:id`, `PATCH /users/:id/toggle`, `PUT /users/:id/permissions` ไม่ตรวจว่า target อยู่ในสาย/apartment เดียวกับผู้เรียก

**Steps to Reproduce**
1. Login เป็น Owner A
2. `PATCH /api/users/:id/toggle` กับ `id` = Owner B (หรือ user หออื่น)

**Expected Result**: 403 (ห้ามข้ามหอ / ห้ามกระทำต่อบัญชีระดับสูงกว่า)

**Actual Result**: เปลี่ยนสถานะ/แก้ไข/ลบได้; `toggleManagedUser` ไม่มี role-hierarchy → Admin ปิด Owner ได้

**Root Cause**
Route มีแค่ `auth, adminCheck`; controller ตรวจ role hierarchy บางจุดแต่ไม่ตรวจ ownership/lineage ของ target

**Evidence**
- `server/frameworks/webserver/routes/registerRoutes.js:41-44`
- `server/adapters/controllers/registerController.js:368-482`

**Suggested Fix**
เพิ่ม lineage/apartment ownership check + role-hierarchy (ห้ามกระทำต่อ role ≥ ตัวเอง) ทุก endpoint

---

## BUG-004 — ReDoS / RegExp injection ใน listUsers

- **Severity**: Medium
- **Priority**: P2
- **Module**: User Management

**Description**
`listUsers` ใช้ `new RegExp(search, 'i')` จาก query **ไม่ escape** → regex injection / ReDoS

**Steps to Reproduce**
`GET /api/users?search=<pattern อันตราย>` (เช่น nested quantifier)

**Expected Result**: ค้นแบบ literal string

**Actual Result**: search ถูกตีความเป็น regex

**Root Cause**
ขาด `escapeRegExp` (มี pattern ใช้แล้วใน `repairController`, `telegramLinkController`, `trialController`)

**Evidence**: `server/adapters/controllers/registerController.js:256`

**Suggested Fix**: escape regex ก่อน `new RegExp`

---

## BUG-005 — IDOR: ลบไฟล์ของคนอื่น

- **Severity**: Medium
- **Priority**: P2
- **Module**: File Upload (`uploads.js`)

**Description**
`DELETE /api/upload/file?key=` เช็คแค่ `auth` ไม่เช็ค ownership → ผู้ใช้ลบสลิป/โลโก้/เอกสารของผู้อื่นได้ถ้ารู้ key (key คาดเดาได้: timestamp + 6 ตัวอักษร)

**Steps to Reproduce**
1. Login เป็น User A
2. `DELETE /api/upload/file?key=apartments/uploads/<key ของ User B>`

**Expected Result**: 403 (ลบได้เฉพาะไฟล์ของตัวเอง)

**Actual Result**: ลบสำเร็จ

**Root Cause**
`uploads.js` ตรวจแค่ prefix + ไม่มี `..` (กัน path traversal) แต่ไม่ผูก owner กับ key

**Evidence**: `server/frameworks/webserver/routes/uploads.js:55-76`

**Suggested Fix**: เก็บ owner ใน key/metadata และตรวจก่อนลบ

---

## BUG-006 — MIME spoofing บน upload

- **Severity**: Low
- **Priority**: P3
- **Module**: File Upload

**Description**
ใช้ `file.type` จาก client ตัดสินชนิดไฟล์ (ไม่ verify magic bytes) → อัปโหลดเนื้อหาปลอม content-type ได้

**Evidence**: `server/frameworks/webserver/routes/uploads.js:39`, `server/frameworks/services/uploadService.js:38`

**Suggested Fix**: ตรวจ magic bytes; จำกัด render ตาม content-type

---

## BUG-007 — ไม่มี rate-limit/brute-force บน login

- **Severity**: Low
- **Priority**: P3
- **Module**: Auth (`logged.js`)

**Description**
`POST /api/login` ไม่มี lockout/rate-limit → brute-force password ได้ (signup trial มี limit แต่ login ไม่มี)

**Evidence**: `server/adapters/controllers/logged.js:107-191`

**Suggested Fix**: เพิ่ม rate-limit/backoff ต่อ IP+username

---

## สรุป

| Bug | Severity | Priority | สถานะ |
|---|---|---|---|
| BUG-001 reset-password escalation | Critical | P0 | แก้แล้ว (2026-12-12) — `assertManageableTarget` + `test/manageTarget.test.js` |
| BUG-002 listUsers IDOR | High | P0 | แก้แล้ว (2026-12-12) — กรองเฉพาะบัญชีในองค์กรของผู้เรียก (Developer เห็นทั้งหมด) |
| BUG-003 user mgmt IDOR | High | P1 | แก้แล้ว (2026-12-12) — PUT/DELETE/PATCH toggle ใช้ `assertManageableTarget` (permissions มีตรวจอยู่แล้ว) |
| BUG-004 ReDoS listUsers | Medium | P2 | แก้แล้ว (2026-12-12) — escape regex + จำกัด 64 ตัวอักษร |
| BUG-005 file delete IDOR | Medium | P2 | แก้แล้ว (2026-12-12) — เก็บผู้อัปโหลดใน S3 metadata ตรวจก่อนลบ + ชื่อไฟล์สุ่ม 24 hex |
| BUG-006 MIME spoofing | Low | P3 | แก้แล้ว (2026-12-12) — ตรวจ magic bytes (`utils/fileSignature.js`) ใช้ชนิดที่ตรวจได้เป็น ContentType |
| BUG-007 login brute-force | Low | P3 | แก้แล้ว (2026-12-12) — ผิด 5 ครั้ง/IP+user หรือ 30 ครั้ง/IP ใน 15 นาที → ล็อก 15 นาที (429) |

**แก้ครบทั้ง 7 รายการแล้ว (2026-12-12)** — test: `server/test/manageTarget.test.js`, `server/test/securityFixes.test.js` (รวมอยู่ใน `npm run test:unit`)
ยังควรยืนยันด้วย API integration test บน test environment (ตาม FINAL_REPORT ข้อ 10.6)
