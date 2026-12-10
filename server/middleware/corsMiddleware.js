const { cors } = require('hono/cors')
const { Hono } = require('hono')

const appCors = new Hono()

appCors.use('*', cors({
  // เพิ่ม URL หน้าเว็บจริงจาก .env (MY_URL_FRONT) ด้วย
  // MY_URL_FRONT ใส่ได้หลายโดเมน คั่นด้วย , (ดู utils/frontOrigins.js)
  origin: [...new Set(['http://localhost:8001', 'http://localhost:5173', 'http://192.168.88.145:8001', ...require('../utils/frontOrigins').frontOrigins()])],
  credentials: true,
  allowHeaders: ['Content-Type', 'Authorization'],
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], // เดิมขาด PATCH ทำให้ยกเลิกชำระ/เปิด-ปิดบัญชีไม่ได้
  maxAge: 86400,
  exposeHeaders: ['Content-Type', 'Authorization'],
}))


module.exports = appCors