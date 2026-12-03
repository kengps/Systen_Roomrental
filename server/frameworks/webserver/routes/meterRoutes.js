const {auth} = require('../middleware/auth');
const {adminCheck} = require('../middleware/adminCheck');
const {scope} = require('../middleware/scope');
const { Hono } = require("hono");
const { addMeter ,getMeter} = require("../../../adapters/controllers/meterController");
const { listMeterReadings, saveMeterReadings } = require("../../../adapters/controllers/meterReadingController");

const appMeter = new Hono()


appMeter.post('/add-meter', auth, adminCheck, scope, addMeter)

appMeter.get('/get-meter', auth, adminCheck, scope, getMeter)

// เลขมิเตอร์รายรอบ (นำเข้าจาก Excel / อ่านจากรูป) — scope ตรวจว่า apartmentId เป็นของผู้ใช้
appMeter.get('/meter-readings', auth, adminCheck, scope, listMeterReadings)
appMeter.post('/meter-readings', auth, adminCheck, scope, saveMeterReadings)

module.exports = appMeter