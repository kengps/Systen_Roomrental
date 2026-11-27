# AI Trading MT5 (Hono + MongoDB + Python Bridge)

ระบบช่วยเทรดฟอเร็กซ์และคริปโตเชื่อมต่อ MetaTrader 5 (MT5) ด้วยสถาปัตยกรรมแบ่งส่วน

## สถาปัตยกรรม

```
Frontend (React)  -->  Backend (Node.js Hono + MongoDB)  -->  Python MT5 Bridge (FastAPI)  -->  MT5 Terminal (Windows VPS)
```

## โฟลเดอร์หลัก

| โฟลเดอร์ | เทคโนโลยี | ทำงานบน |
|-----------|-----------|----------|
| `mt5-bridge/` | Python + FastAPI + MetaTrader5 | Windows VPS ที่เปิด MT5 Terminal |
| `backend/` | Node.js + Hono + TypeScript + MongoDB | Linux VPS / Cloud |
| `frontend/` | React + Vite + Tailwind | Browser / Vercel / Netlify |

## การติดตั้งคร่าวๆ

### 1. MT5 Bridge (Windows VPS)
```bash
cd mt5-bridge
pip install -r requirements.txt
cp .env.example .env
# แก้ไข MT5_LOGIN, MT5_PASSWORD, MT5_SERVER ใน .env
uvicorn main:app --host 0.0.0.0 --port 8001
```

### 2. Backend (Node.js)
```bash
cd backend
npm install
cp .env.example .env
# แก้ไข MONGODB_URI และ MT5_BRIDGE_URL
npx tsx src/index.ts
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```

> **ข้อควรระวัง:** ระบบนี้สำหรับการเรียนรู้และทดลองบนบัญชี **Demo** ก่อนเสมอ ไม่ใช่คำแนะนำการลงทุน การเทรดมีความเสี่ยงสูง