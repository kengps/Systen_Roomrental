const { Hono } = require('hono');
const host = require('./host');
const liff = require('./controllers/liff');
const admin = require('./controllers/admin');

const { auth, adminCheck, scope, requireLine } = host.middleware;
const r = new Hono();

// เข้าระบบผ่าน LIFF (หน้าเว็บใน LINE)
r.get('/line/liff/:apartmentId/config', liff.config);
r.post('/line/liff/login', liff.login);
r.post('/line/liff/link', auth, liff.link);

// รูปที่ใช้ในเมนู (ผ่าน server ให้ canvas ใช้ได้)
r.get('/line/media', admin.media);

// ตั้งค่า (เจ้าของหอ/พนักงานที่มีสิทธิ์)
r.get('/line/settings', auth, adminCheck, scope, admin.getSettings);
r.put('/line/settings', auth, adminCheck, scope, requireLine, admin.saveSettings);
r.get('/line/richmenu', auth, adminCheck, scope, admin.getRichMenu);
r.put('/line/richmenu', auth, adminCheck, scope, requireLine, admin.saveDraft);
r.post('/line/richmenu/publish', auth, adminCheck, scope, requireLine, admin.publish);
r.delete('/line/richmenu/publish', auth, adminCheck, scope, admin.unpublish);

module.exports = r;
