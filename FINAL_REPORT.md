# FINAL REPORT — QA ประเมินคุณภาพระบบห้องเช่า

วันที่จัดทำ: 2026-12-12
ขอบเขต: PHASE 1–9 (Discovery → Test Plan → Test Cases → Automation → Security → Execution → Bug Report → Coverage → Pipeline)
Commit ฐาน: `921fdbd` (working tree ยังมีไฟล์ที่ยังไม่ commit)

> **ข้อจำกัดที่ต้องอ่านก่อน:** รายงานนี้เป็น **static review + unit/DB test จริง** ที่รันแล้ว
> **ยังไม่มี** API integration test, E2E, penetration test จริง หรือ load test
> ตัวเลข coverage ที่รายงานเป็นของ **ไฟล์ที่ถูกโหลดใน test** เท่านั้น ไม่ใช่ทั้งโปรเจกต์
> ไม่มีการแก้ไข Source Code / Business Logic ใด ๆ ในระหว่างการทดสอบ

---

# 1. Executive Summary

| หัวข้อ | ผล |
|---|---|
| **Verdict โดยรวม** | 🔴 **FAIL (Release Blocker)** — มีช่องโหว่ระดับ Critical 1 จุด และ High 2 จุด |
| **คุณภาพเชิงฟังก์ชัน (ส่วนที่ทดสอบ)** | 🟢 **PASS** 52/52 test (unit + DB) |
| **ความครบของ Coverage** | 🟠 **INCOMPLETE** — automate ได้ 6 ไฟล์จาก ~309 ไฟล์ source (< 2%) |
| **จำนวน Bug** | 7 (Critical 1 / High 2 / Medium 2 / Low 2) |
| **สถานะการแก้ไข** | ยังไม่แก้ (รออนุมัติตามข้อกำหนด) |

**สรุปคำตัดสิน:** โค้ดส่วน Business Logic ที่เป็น pure function (ค่าปรับล่าช้า, รอบมิเตอร์, subscription, bill integrity, การ normalize การตั้งค่าแจ้งเตือน) **ทำงานถูกต้องตาม test ที่เขียนขึ้น** แต่ **ชั้น Authorization ของระบบจัดการผู้ใช้ยังไม่ปลอดภัยเพียงพอที่จะขึ้น Production** เพราะอนุญาตให้ยกระดับสิทธิ์ (privilege escalation) และเข้าถึงข้อมูลข้ามหอได้

---

# 2. Project Overview (จาก Source Code จริง)

## 2.1 Stack ที่ใช้จริง

| Layer | เทคโนโลยี | หมายเหตุ |
|---|---|---|
| Frontend | React 18 + Vite + Ant Design v5 + Tailwind + SCSS | SPA, zustand store |
| Backend | **Hono** (ไม่ใช่ Express — Express เหลือแต่ comment) | Node.js |
| Database | **MongoDB + Mongoose 9.13.4** | Atlas (`mongodb+srv`) |
| Auth | JWT (Bearer) + Refresh token cookie (rotation + reuse detection) | |
| Realtime | Socket.IO | แจ้งเตือน |
| Storage | AWS S3 (`@aws-sdk/client-s3`) | รูป/สลิป/PDF |
| แจ้งเตือน | LINE OA Messaging API, Telegram Bot API | |
| Deploy | Render (backend) + Firebase (frontend) | ตาม `client/.env.production` |

## 2.2 ขนาดของระบบ

| ส่วน | จำนวนไฟล์ |
|---|---|
| Server (`.js`, ไม่รวม `node_modules`) | 132 |
| Client (`client/src`, `.js/.jsx`) | 177 |
| **รวม source** | **~309 ไฟล์** |
| Automated test | 6 ไฟล์ / 53 test |

## 2.3 สภาพโปรเจกต์ก่อนการทดสอบ

- ❌ ไม่มี test framework / test file ใด ๆ มาก่อน
- ❌ ไม่มี CI/CD
- ❌ `client/eslint.config.js` ผิด syntax (line 18 `no-unused-vars` options) → lint ใช้ไม่ได้ (pre-existing)
- ⚠️ `README.md` เป็นของโปรเจกต์อื่น (AI Trading MT5) — ไม่ตรงกับ codebase
- ⚠️ `server/.gitignore` มี pattern `test` ทำให้โฟลเดอร์ `server/test/` ถูก ignore (แก้แล้วใน Phase 9)
- ⚠️ โฟลเดอร์ `QA/` ถูก ignore โดย `.gitignore` (line 68) → เอกสาร QA ทั้งชุดยังไม่ถูก track

---

# 3. ลำดับการทำงาน (Phase 1–9)

| Phase | สิ่งที่ทำ | ผลลัพธ์ |
|---|---|---|
| 1 | Discovery — อ่าน stack จริง, module map | `QA/PHASE1_DISCOVERY.md` |
| 2 | Test Plan — 18 กลุ่ม (A–R), ~90 ฟีเจอร์ | `QA/PHASE2_TEST_PLAN.md` |
| 3 | Test Cases — ~160 TC พร้อม ID | `QA/PHASE3_TEST_CASES.md` |
| 4 | Automation — เลือก `node:test` (built-in) | `QA/PHASE4_AUTOMATION.md` + 5 test files |
| 5 | Security — static review auth/authz/IDOR/upload | `QA/PHASE5_SECURITY.md` (7 findings) |
| 6 | Execution — รันจริงบน local test DB | `QA/PHASE6_EXECUTION.md` |
| 7 | Bug Analysis | `BUG_REPORT.md` (7 bugs) |
| 8 | Regression + Coverage Audit | `QA/PHASE8_COVERAGE.md` |
| 9 | Pipeline — scripts + CI + docs | `.github/workflows/qa.yml`, `QA/README_TEST_RUNNER.md` |

---

# 4. Test Environment

| รายการ | ค่า |
|---|---|
| Node.js | v22.22.3 |
| Test runner | `node --test` (built-in, ไม่เพิ่ม dependency) |
| Test DB | `mongodb://127.0.0.1:27017/roomrental_qa_test` (local, แยก) |
| Production DB | **ไม่ถูกเชื่อมต่อ** — test ไม่มี code path ไปยัง `process.env.MONGODB` |
| Cleanup | drop test DB ทุกครั้งหลังรัน (`after` hook) |
| OS ที่รัน | Windows (pwsh) — CI รัน Ubuntu |

**การรับประกันความปลอดภัยของข้อมูลจริง:**
1. Test file ใช้ตัวแปร `MONGODB_TEST` / hardcode local URI เท่านั้น
2. ไม่มีการเรียก endpoint ของ production
3. ไม่มีการแก้ไข/ลบข้อมูลใน Atlas

---

# 5. Test Results (รันจริง)

## 5.1 ภาพรวม

```
# tests       53
# pass        52   ✅
# fail         0
# cancelled    0
# skipped      1
```

Exit code = `0` (ผ่าน gate)

## 5.2 แยกตาม Test File

| Test file | กลุ่ม TC | Pass | Fail | Skip |
|---|---|---|---|---|
| `test/lateFee.test.js` | TC-BILL-* (ค่าปรับ, due date, grace period) | 19 | 0 | 0 |
| `test/ratePeriods.test.js` | TC-BILL-004 / TC-METER-* (รอบบิลตามมิเตอร์) | 8 | 0 | 0 |
| `test/notifySettings.test.js` | TC-NTF-* (normalize ช่องทางแจ้งเตือน) | 7 | 0 | 0 |
| `test/billIntegrity.test.js` | TC-BILL-005 (sign/verify บิล) | 6 | 0 | 0 |
| `test/subscription.test.js` | TC-SUB-* (plan/feature/limit/ต่ออายุ) | 10 | 0 | 0 |
| `test/db.test.js` | TC-DB-001/002/003 | 2 | 0 | **1** |
| **รวม** | | **52** | **0** | **1** |

## 5.3 รายการ SKIP และเหตุผล

| TC | เหตุผล | แนวทางแก้ |
|---|---|---|
| TC-DB-003 (transaction rollback) | local MongoDB เป็น **standalone** ไม่ใช่ replica set → ไม่รองรับ multi-document transaction | รันบน replica set หรือ `mongodb-memory-server` (replSet mode) |

> SKIP ถูกบันทึกตามจริง **ไม่นับเป็น pass**

## 5.4 ปัญหา Flaky ที่พบและแก้แล้ว

| อาการ | Root cause | การแก้ |
|---|---|---|
| TC-DB-002 (unique → error 11000) ผ่านบ้าง fail บ้าง | Mongoose สร้าง unique index แบบ async; insert ซ้ำเกิดก่อน index build เสร็จ | เพิ่ม `await Model.init()` ก่อน insert — **ไม่ลดความเข้มงวดของ expected result** |

---

# 6. Coverage Audit

## 6.1 Coverage จริง (วัดด้วย `node --experimental-test-coverage`)

| Module | % Lines | % Functions | % Branches | ส่วนที่ยังไม่ครอบคลุม |
|---|---|---|---|---|
| `adapters/services/lateFee.js` | 86.52 | 88.00 | 81.82 | `bkkParts`, fallback `computeDueDate` (63–71), `naturalLateFee` (120–127) |
| `adapters/services/ratePeriods.js` | 91.92 | 78.95 | 72.73 | `keyToPeriod` (23–25), `upcoming` (67–71) |
| `adapters/services/billIntegrity.js` | 51.49 | 59.38 | 57.14 | ฟังก์ชันที่ต้องต่อ DB: `signBill/checkBill/alertTamper/backfillUnsigned/scanAll` (56–132) |
| `adapters/services/subscription.js` | 46.01 | 100.00 | 30.77 | `ownerForAccount/ownerForApartment/usageOf/assertLimit/apartmentHasFeature/requireFeature/runSubscriptionReminders` |
| `adapters/services/telegramNotify.js` | 37.10 | 73.33 | 19.23 | `fromNotification/sendToTenant/sendToStaff/pickRoutes/deliver/enqueue/claimOnce` ฯลฯ |

## 6.2 Coverage ของทั้งโปรเจกต์ (ประเมิน)

| ตัวชี้วัด | ค่า |
|---|---|
| Source files ทั้งหมด | ~309 (server 132 + client 177) |
| ไฟล์ที่มี automated test | 6 |
| **สัดส่วนไฟล์ที่มี test** | **≈ 1.9%** |

> ⚠️ ตัวเลข "all files 52.24%" ที่ coverage tool รายงาน = เฉพาะไฟล์ที่ **ถูกโหลดระหว่าง test** เท่านั้น **ห้ามนำไปอ้างเป็น coverage ของโปรเจกต์**

## 6.3 Requirement Coverage (เทียบ ~160 TC ใน Phase 3)

| กลุ่ม | หัวข้อ | สถานะ |
|---|---|---|
| A | Authentication / Session | ❌ ไม่มี automation |
| B | Authorization / IDOR | ❌ ไม่มี automation (ทั้งที่เป็นจุดเสี่ยงสูงสุด) |
| C | Registration / Trial | ❌ |
| D–F | Apartment / Room / Tenant | ❌ |
| G | Billing — pure (lateFee/rate/integrity) | ✅ 33 TC |
| G | Billing — API/DB/transaction | ❌ |
| H | Meter / Rate periods | ✅ 8 TC |
| I–K | Repair / Contract / Announcement | ❌ |
| L | Notification settings | ✅ 7 TC |
| M | Subscription (pure) | ✅ 10 TC |
| N–R | Payment Gateway / Bank / Upload / Telegram / Report | ❌ |
| — | DB CRUD / unique | ✅ 2 TC (+1 skip) |

**สรุป:** automate ได้ **53 จาก ~160 TC (≈ 33%)** และครอบคลุมเฉพาะชั้น pure logic เป็นหลัก

---

# 7. BUG REPORT (สรุป)

รายละเอียดเต็มอยู่ที่ `BUG_REPORT.md`

| ID | Severity | Priority | Module | ปัญหา | หลักฐาน |
|---|---|---|---|---|---|
| **BUG-001** | 🔴 **Critical** | P0 | Auth / User Mgmt | `POST /users/reset-password` ไม่ตรวจ lineage/ownership → Admin เปลี่ยนรหัสผ่านของ Owner/Developer ได้ = **privilege escalation + account takeover** | `routes/registerRoutes.js:46`, `controllers/registerController.js:485-526` |
| **BUG-002** | 🟠 High | P0 | User Mgmt | `GET /users` ไม่กรองสาย/apartment → เห็น username+role ของ **ทุกบัญชีทุกหอ** | `registerRoutes.js:35`, `registerController.js:244-284` |
| **BUG-003** | 🟠 High | P1 | User Mgmt | `PUT/DELETE/PATCH /users/:id` ไม่ตรวจ target ownership; `toggle` ไม่มี role-hierarchy → Admin ปิดบัญชี Owner ได้ | `registerRoutes.js:41-44`, `registerController.js:368-482` |
| **BUG-004** | 🟡 Medium | P2 | User Mgmt | `listUsers` ใช้ `new RegExp(search,'i')` ไม่ escape → ReDoS / regex injection | `registerController.js:256` |
| **BUG-005** | 🟡 Medium | P2 | Upload | `DELETE /upload/file?key=` เช็คแค่ `auth` ไม่เช็คเจ้าของไฟล์ → ลบไฟล์คนอื่นได้ | `routes/uploads.js:55-76` |
| **BUG-006** | 🟢 Low | P3 | Upload | เชื่อ `file.type` จาก client (ไม่ตรวจ magic bytes) → MIME spoofing | `uploads.js:39`, `services/uploadService.js:38` |
| **BUG-007** | 🟢 Low | P3 | Auth | `POST /login` ไม่มี rate-limit / lockout → brute-force ได้ | `controllers/logged.js:107-191` |

## 7.1 ลำดับความเสี่ยงที่ควรจัดการ

1. **BUG-001** — หัวใจของปัญหา: ทำให้ bug อื่น ๆ ในกลุ่มเดียวกันทวีความรุนแรง (ยึดบัญชี Owner แล้วเข้าถึงทุกหอ)
2. **BUG-002, BUG-003** — ข้อมูลผู้ใช้รั่วข้ามองค์กร (multi-tenant isolation แตก)
3. **BUG-004, BUG-005** — DoS / ทำลายข้อมูล
4. **BUG-006, BUG-007** — Defense in depth

---

# 8. จุดที่ตรวจแล้วปลอดภัย (Positive Findings)

| จุด | รายละเอียด |
|---|---|
| Password hashing | `bcryptjs` salt rounds 10 |
| Refresh token | rotation + family revoke + reuse detection (grace 30s) — **ออกแบบแข็งแรง** |
| CSRF | refresh cookie เป็น `httpOnly` + `Secure` (https) + `SameSite=None` / `Lax` (http) |
| Login input | escape regex ของ username ก่อน query (กัน regex injection) |
| File upload (write path) | whitelist MIME 5 ชนิด, จำกัด 10 MB, ชื่อไฟล์สร้างฝั่ง server (ไม่ใช้ชื่อจากผู้ใช้) |
| Path traversal (delete) | บังคับ prefix `apartments/uploads/` + ห้าม `..` |
| Tenant ↔ Bill ownership | `PayMentsTenant` ตรวจ `Tenant.exists({_id: bill.tenant, accountId: me.id})` — ถูกต้อง |
| `scope` / `ownsDoc` | ตรวจ `accountId` / `apartmentId` และ doc ownership ได้ดี |
| Mass assignment | controller สร้าง object อย่างชัดเจน ไม่ spread body ลง model |
| Secret hygiene | `.env` ถูก gitignore; `client/.env.*` ที่ track มีแต่ public URL |

---

# 9. ความเสี่ยงคงค้าง / Open Questions

| # | ประเด็น | ผลกระทบ |
|---|---|---|
| 1 | ไม่มี API integration test (auth, scope, CRUD) | bug ฝั่ง route/middleware หลุดได้ |
| 2 | ไม่มี E2E (Playwright) | UI flow สำคัญยังไม่ถูกพิสูจน์ |
| 3 | ไม่มี Frontend component test (Vitest + RTL) | regression ฝั่ง UI |
| 4 | DB transaction ยังไม่ทดสอบ (standalone) | เสี่ยงข้อมูลไม่ consistent ใน flow หลายขั้น (บิล+ชำระเงิน) |
| 5 | `scope` ตรวจเฉพาะ key `accountId/profileId/userId/apartmentId` | controller ที่อ่าน `owner/ownerId/tenantId` ต้องพึ่ง manual check — เสี่ยงหลุด |
| 6 | Cron jobs ไม่มี test | rent reminder, contract reminder, subscription reminder, telegram poller |
| 7 | Third-party เป็น stub บางจุด (`NotificationService.sendLine()`) | พฤติกรรม production อาจต่างจากที่เห็นในโค้ด |
| 8 | ไม่มี rate limit ที่ชั้น API | DoS + brute force |
| 9 | Password policy ไม่ชัดเจน | รหัสอ่อน |
| 10 | Timezone / การปัดเศษบิล | ยังไม่ยืนยันกับ business owner |
| 11 | Slip verification / Payment Gateway เป็นของจริงหรือ mock | ต้องยืนยัน |
| 12 | `QA/` ถูก gitignore | เอกสาร QA หายจาก repo/CI |
| 13 | `client/eslint.config.js` ผิด syntax | ไม่มี static analysis gate ฝั่ง client |
| 14 | `README.md` เป็นของโปรเจกต์อื่น | onboarding ผิด |

---

# 10. Recommendations (เรียงตามลำดับที่ควรทำ)

## P0 — ก่อนปล่อย Production (บล็อก release)

1. **แก้ BUG-001** — เพิ่มการตรวจสิทธิ์ก่อน `reset-password`:
   - ปฏิเสธถ้า target role ≥ caller role (ยกเว้น Developer)
   - ปฏิเสธถ้า target ไม่ได้อยู่ใน lineage/apartment ของ caller
   - บังคับให้ผู้ใช้ตั้งรหัสเองผ่าน token (flow "ลืมรหัสผ่าน") แทนการที่แอดมินตั้งให้
2. **แก้ BUG-002** — บังคับ filter ตาม lineage/apartment ของผู้เรียกเสมอ (default-deny เมื่อไม่ระบุ `apartmentId`)
3. **แก้ BUG-003** — เพิ่ม ownership + hierarchy check ให้ครบทุก endpoint (`PUT/DELETE/PATCH/permissions`) โดยใช้ middleware กลาง (เช่น `assertManageableTarget`) แทนการเช็คซ้ำในแต่ละ controller

## P1 — หลังปล่อย (ภายใน sprint ถัดไป)

4. แก้ BUG-004 (escape regex — มี helper pattern อยู่แล้วใน `trialController`, `telegramLinkController`)
5. แก้ BUG-005 (ผูก owner กับ S3 key หรือเก็บ metadata `uploadedBy`)
6. เพิ่ม **API integration test** สำหรับ Auth + IDOR (securing test สำหรับ BUG-001..003) — ต้องมีก่อนถือว่าปิด bug ได้จริง
7. ตั้ง **test DB บน CI แบบ replica set** เพื่อให้ TC-DB-003 รันได้ (ไม่ skip)

## P2 — ปรับปรุงระยะกลาง

8. เพิ่ม rate limiting (login, signup, upload, search)
9. ตรวจ magic bytes ของไฟล์ + จำกัด content-type ตอน serve
10. เพิ่ม E2E (Playwright) สำหรับ flow หลัก: สมัคร → สร้างหอ → เพิ่มห้อง → ออกบิล → ชำระเงิน → แจ้งเตือน
11. เพิ่ม Frontend component test (Vitest + RTL)
12. แก้ `client/eslint.config.js`, ใส่ lint gate ใน CI
13. ลบ `QA` ออกจาก `.gitignore` (หรือย้ายเอกสารไป `docs/qa/`) และแก้ `README.md`
14. เพิ่ม coverage threshold gate ใน CI (เช่น 60% สำหรับ service layer ที่มี test อยู่แล้ว)

---

# 11. Automated QA Pipeline (Phase 9 deliverable)

## 11.1 คำสั่งที่ developer ใช้ได้ทันที

```bash
cd server

npm test              # รันทั้งหมด (unit + db)          → 52 pass / 1 skip
npm run test:unit     # unit เท่านั้น (ไม่ต่อ DB)        → 50 pass
npm run test:db       # DB integration                   → 2 pass / 1 skip
npm run test:coverage # รัน + coverage report
npm run test:report   # รัน + JUnit XML → test-results/junit.xml
```

## 11.2 CI

ไฟล์: `.github/workflows/qa.yml`

- Trigger: `push`, `pull_request`
- Node 22 + `mongo:7` service container
- `MONGODB_TEST=mongodb://127.0.0.1:27017/roomrental_qa_test`
- รัน `npm run test:report` → upload artifact `junit-results`
- `db.test.js` auto-SKIP ถ้าไม่มี Mongo → CI ไม่ล้มจาก infra

## 11.3 เอกสาร

- `QA/README_TEST_RUNNER.md` — วิธีรัน, test DB, CI, รายชื่อ test file

---

# 12. ไฟล์ที่สร้าง/แก้ไขในรอบ QA นี้

## 12.1 เอกสาร (ใหม่)

| ไฟล์ | เนื้อหา |
|---|---|
| `QA/PHASE1_DISCOVERY.md` | stack จริง, module map, ข้อจำกัด |
| `QA/PHASE2_TEST_PLAN.md` | coverage matrix A–R, 10 open questions |
| `QA/PHASE3_TEST_CASES.md` | ~160 test case |
| `QA/PHASE4_AUTOMATION.md` | เหตุผลการเลือก `node:test`, TC ที่ automate ไม่ได้ |
| `QA/PHASE5_SECURITY.md` | 7 security findings (static) |
| `QA/PHASE6_EXECUTION.md` | ผลรันจริง + flaky analysis |
| `QA/PHASE8_COVERAGE.md` | coverage audit + untested paths |
| `QA/README_TEST_RUNNER.md` | คู่มือ test runner |
| `BUG_REPORT.md` | 7 bugs (เต็มรูปแบบ) |
| `FINAL_REPORT.md` | เอกสารนี้ |

## 12.2 โค้ด/การตั้งค่า (ใหม่)

| ไฟล์ | การเปลี่ยนแปลง |
|---|---|
| `server/test/lateFee.test.js` | ใหม่ — 19 test |
| `server/test/ratePeriods.test.js` | ใหม่ — 8 test |
| `server/test/notifySettings.test.js` | ใหม่ — 7 test |
| `server/test/billIntegrity.test.js` | ใหม่ — 6 test |
| `server/test/subscription.test.js` | ใหม่ — 10 test |
| `server/test/db.test.js` | ใหม่ — 3 test |
| `.github/workflows/qa.yml` | ใหม่ — CI |
| `server/package.json` | เพิ่ม `test:unit`, `test:db`, `test:coverage`, `test:report`, `pretest:report` |
| `server/.gitignore` | ยกเว้น `test/` ไม่ให้ถูก ignore |
| `.gitignore` (root) | เพิ่ม `test-results/` |

> **ไม่มีการแก้ไข Business Logic หรือ Source Code ของแอปพลิเคชันแม้แต่บรรทัดเดียว**

---

# 13. ข้อความรับรองความถูกต้องของรายงาน

1. Test ทุกตัวที่รายงานว่า **pass** ถูก **execute จริง** และมี output ยืนยัน
2. Test ที่ **skip** ระบุเหตุผลชัดเจน ไม่นับเป็น pass
3. Test case ที่ยังไม่มี automation ระบุว่า **"ยังไม่ทดสอบ"** ไม่ถือว่าผ่าน
4. ไม่มีการอ้าง coverage 100% — ตัวเลขที่ให้มาจาก tool จริงและระบุขอบเขตชัดเจน
5. Security findings เป็น **static review** ไม่ใช่ penetration test — BUG-001..007 ต้องยืนยันด้วย dynamic test ใน test environment ก่อนปิด
6. ไม่มีการแตะ Production Database หรือข้อมูลจริงใด ๆ
7. การทดสอบไม่ส่งผลต่อผู้ใช้จริง ไม่มีการรบกวนระบบที่ deploy อยู่

---

# 14. บทสรุปสุดท้าย

> ระบบห้องเช่าแห่งนี้มี **โครงสร้างธุรกิจที่ครบถ้วนและแข็งแรง** — การคำนวณค่าปรับล่าช้า, รอบบิลตามมิเตอร์, การลงนามความถูกต้องของบิล, ระบบ subscription และการจัดการช่องทางแจ้งเตือน ผ่านการทดสอบทั้งหมด 52 test โดยไม่พบข้อผิดพลาด
>
> แต่ในฐานะระบบ **multi-tenant SaaS** ชั้น Authorization ของ **การจัดการผู้ใช้** ยังมีช่องโหว่ร้ายแรงถึงขั้น **ยึดบัญชีและยกระดับสิทธิ์ข้ามองค์กร** ซึ่งเป็นปัญหาที่ต้องแก้ก่อนเปิดให้ลูกค้าจริงใช้งานโดยเด็ดขาด
>
> ข้อเสนอเชิงกลยุทธ์: **หยุดปล่อยเวอร์ชัน** จนกว่าจะปิด BUG-001/002/003 และมี API integration test คอยป้องกันการถอยหลัง (regression) จากนั้นจึงค่อยลงทุนกับ E2E, frontend test และ coverage gate เพื่อยกระดับคุณภาพในระยะยาว

**สถานะ: 🔴 NOT READY FOR PRODUCTION — ต้องแก้ P0 ก่อน**
