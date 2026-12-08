const { handleRequestError } = require('../../frameworks/webserver/utils/HOCHandelRequest');
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage');
const { SubmitLogs } = require('../repositories/logactions/logactionsRepository');
const { listForPeriod, saveForPeriod } = require('../services/meterReadings');

// GET /meter-readings?apartmentId&month&year  — ห้องทั้งหมด + เลขเดิม + เลขของรอบนี้ (ใช้ทำไฟล์ Excel และหน้าตรวจ)
exports.listMeterReadings = handleRequestError(async (c) => {
    const { apartmentId, month, year } = c.req.query();
    if (!apartmentId) return sendResponseHono(c, 400, 'ต้องระบุ apartmentId');
    const rows = await listForPeriod(apartmentId, { month, year });
    return sendResponseHono(c, 200, 'ok', rows);
});

// POST /meter-readings { apartmentId, month, year, source, rows }
exports.saveMeterReadings = handleRequestError(async (c) => {
    const { apartmentId, month, year, source, rows } = await c.req.json();
    if (!apartmentId) return sendResponseHono(c, 400, 'ต้องระบุ apartmentId');
    if (source === 'excel') {
        const sub = require('../services/subscription');
        const owner = await sub.ownerForApartment(apartmentId);
        if (!sub.hasFeature(owner, 'meterImport')) return sendResponseHono(c, 403, sub.featureMessage(owner, 'meterImport'));
    }
    const me = c.get('user')?.id || '';
    const result = await saveForPeriod(apartmentId, { month, year }, rows, { source: ['excel', 'image', 'manual'].includes(source) ? source : 'manual', by: me });
    await SubmitLogs({ ipAddress: '', action: 'saveMeterReadings', actor: me, details: { apartmentId, month, year, source, saved: result.saved, errors: result.errors.length } }).catch(() => {});
    return sendResponseHono(c, 200, 'ok', result);
});
