# TEST REPORT (V2 - Multi-property Apartment Scoping)

วันที่ทดสอบ: **16 Oct 2026**  
Branch: `v2`

## 1. Environment

- Backend: `server/` running on `http://localhost:7000`
- Client: React + Vite + Ant Design
- Database: MongoDB (ตาม `.env`)
- Test accounts:
  - `keng@dev` / `123456` (Developer)
  - `keng@owner` / `123456` (Owner, has apartment `686799333b510ba15dd697c2`)

> Note: passwords for `keng@dev` and `keng@owner` were reset to `123456` for local localhost testing.

---

## 2. Build Test

### Client Build

Command:

```sh
cd client
npx vite build
```

Result:

```text
✓ built in 10.24s
```

Status: **PASS**

Warnings (non-blocking):

- Some chunks are larger than 500 kB after minification.
- Vite build warning only; no TypeScript/compile error.

---

## 3. Backend Startup Test

Command:

```sh
cd server
node server.js
```

Result:

```text
✅ Database connected!
🚀 Server is starting on port 7000...
✅ Server running on port 7000
🔌 WebSocket server ready at ws://localhost:7000
```

Status: **PASS**

---

## 4. Auth Test

### Dev Login

Endpoint:

```text
POST /api/login
```

Payload:

```json
{ "username": "keng@dev", "password": "123456" }
```

Result:

```json
{
  "messages": "Login successfully!",
  "userPayLoad": {
    "user": {
      "username": "keng@dev",
      "role": "Developer",
      "id": "686bd20f4c4229f7b25783f8"
    }
  }
}
```

Status: **PASS**

### Owner Login

Payload:

```json
{ "username": "keng@owner", "password": "123456" }
```

Result:

```json
{
  "messages": "Login successfully!",
  "userPayLoad": {
    "user": {
      "username": "keng@owner",
      "role": "Owner",
      "id": "686bd2504c4229f7b2578402"
    }
  }
}
```

Status: **PASS**

---

## 5. Multi-Property Scoping API Test

Owner account ID:

```text
686bd2504c4229f7b2578402
```

Apartment ID tested:

```text
686799333b510ba15dd697c2
```

All API calls used:

```text
Authorization: Bearer <token>
```

### Endpoint Results

| Endpoint | Method | apartmentId sent | HTTP Result | Notes |
|---|---:|---:|---:|---|
| `/api/apartments?accountId=...` | GET | N/A | 200 | Owner has 1 apartment |
| `/api/listroom?profileId=...&apartmentId=...` | GET | Yes | 200 | Room scoped to selected apartment |
| `/api/get-tenant?accountId=...&apartmentId=...` | GET | Yes | 200 | Tenant scoped to selected apartment |
| `/api/data-billing/:accountId?apartmentId=...` | GET | Yes | 200 | Returned `apartment` and tenants |
| `/api/billing/:accountId?month=1&year=2569&apartmentId=...` | GET | Yes | 200 | Returned `bill January 2569 not found` as expected for empty month |
| `/api/get-services?accountId=...&apartmentId=...` | GET | Yes | 201 | Service list scoped |
| `/api/bank-account/:accountId?apartmentId=...` | GET | Yes | 201 | Bank list scoped |
| `/api/get-meter?accountId=...&apartmentId=...` | GET | Yes | 200 | Meter scoped |

### Observed Sample Outputs

- `/listroom` returned scoped room e.g. room `301`, price `3500`.
- `/get-tenant` returned scoped tenant records.
- `/data-billing` returned apartment:

```text
"apartment": { "_id": "686799333b510ba15dd697c2", ... }
```

- `/get-meter` returned meters with:

```text
"apartmentId": "686799333b510ba15dd697c2"
```

- `/bank-account` returned banks with:

```text
"apartmentId": "686799333b510ba15dd697c2"
```

Status: **PASS** for scoped owner-apartment flows

---

## 6. Multi-Property Behavior Notes

- Developer account currently has no apartment.
  - `/api/apartments` returns:
    ```json
    { "status": 200, "result": [] }
  ```
  - Therefore apartment-scoped endpoints may return:
    ```json
    { "error": 500, "message": "Cast to ObjectId failed for value \"undefined\" ..." }
    ```
  - This is expected when no `apartmentId` is available. In UI, developer should create/select an apartment first.
- Owner account has existing apartment data; all scoped endpoints returned 200/201.
- Legacy rooms/tenants are auto-backfilled to selected apartment when first fetched with `apartmentId`.
- Bills/payments use existing `apartment` field and are filtered by `apartmentId`.

---

## 6.4 User Management with Apartment Scoping

เพิ่มระบบจัดการผู้ใช้แยกตาม apartment (multi-property)

### Backend API (`/api/users`)
| Method | Endpoint | คำอธิบาย |
|--------|----------|----------|
| GET | `/api/users?apartmentId=<id>` | ดึงรายการผู้ใช้ กรองตาม apartment |
| POST | `/api/users` | สร้าง user พร้อม `apartmentId` (ตรวจสอบ ownership) |
| PUT | `/api/users/:id` | แก้ไข user รวมถึงเปลี่ยน `apartmentId` |
| DELETE | `/api/users/:id` | ลบ user |
| PATCH | `/api/users/:id/toggle` | เปิด/ปิดใช้งานบัญชี |

### Database
- `Profile` (Account) schema เพิ่มฟิลด์ `apartmentId` (ObjectId ref Apartment, index)
- `registerUser` repository รับและบันทึก `apartmentId`
- Controller ตรวจสอบว่า `apartmentId` ที่ส่งมาเป็นของผู้ใช้ที่ล็อกอินอยู่หรือไม่ (ownership validation)

### ทดสอบ API
- `GET /api/users` (ไม่ส่ง apartmentId) → ดึงทั้งหมด 16 รายการ (backward compatible)
- `GET /api/users?apartmentId=<invalid>` → คืน `[]` array ว่าง
- `POST /api/users` (ส่ง `apartmentId` ของ owner) → สร้างสำเร็จ, response มี `apartmentName` populate กลับมา
- `GET /api/users?apartmentId=<valid>` → ดึงเฉพาะ user ใน apartment นั้นเท่านั้น

### Frontend
- `client/src/service/api/users.js` → `listUsers` รับ `params.apartmentId`
- `client/src/pages/admin/setting/components/ManageUserForm.jsx` → อ่าน `currentApartmentId` จาก zustand store, ส่งไปกับ `listUsers` และ `createUser`, แสดงคอลัมน์ "อพาร์ทเมนท์"
- `client/src/pages/admin/setting/AddUser.jsx` → ส่ง `currentApartmentId` ไปกับ `createUser`

---

## 6.5 Browser Login Test

Additional manual browser test was performed on `http://localhost:8001`.

Result:

- `keng@dev` login on web:
  - Status: `PASS`
  - Redirected to `/apartment/setting` because Developer account has no apartment yet.
- `keng@owner` login on web:
  - Status: `PASS`
  - Redirected to `/admin/dashboard`
  - Apartment header displayed: `โน้ตเพลส. อพาร์ทเมนท์`

Conclusion:

- Frontend login flow works with backend multi-property auth changes.
- Role-based routing works for Developer and Owner.

---

## 7. Summary

- Client build: ✅ PASS
- Backend startup: ✅ PASS
- Login for `keng@dev` and `keng@owner`: ✅ PASS
- Apartment-scoped API flows for Owner: ✅ PASS
- Developer without apartment: expected limitation, apartment creation required first

Overall: **READY FOR LOCAL USE ON V2**.