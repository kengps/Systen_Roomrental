const { handleRequestError } = require('../../frameworks/webserver/utils/HOCHandelRequest');
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage');
const { getRoomHistory, logRoomEvent } = require('../services/roomHistory');

/** GET /rooms/:roomId/history */
exports.roomHistory = handleRequestError(async (c) => {
    const { roomId } = c.req.param();
    const data = await getRoomHistory(roomId);
    if (!data) return sendResponseHono(c, 404, 'ไม่พบห้อง');
    return sendResponseHono(c, 200, 'ok', data);
});

const num = (v) => (v === '' || v === null || v === undefined ? null : Number(String(v).replace(/,/g, '')));

/** POST /rooms/:roomId/history — กรอกข้อมูลเดือนย้อนหลังเอง (เพิ่มอย่างเดียว ไม่แก้ของเดิม) */
exports.addManualRoomHistory = handleRequestError(async (c) => {
    const { roomId } = c.req.param();
    let body = {};
    try { body = await c.req.json(); } catch { /* empty */ }
    const month = Number(body.month);
    let year = Number(body.year);
    if (!(month >= 1 && month <= 12) || !year) return sendResponseHono(c, 400, 'กรุณาระบุเดือนและปี');
    if (year < 2400) year += 543;

    const data = {
        tenantName: String(body.tenantName || '').trim().slice(0, 120) || undefined,
        rent: num(body.rent),
        water: { previous: num(body.water?.previous), current: num(body.water?.current) },
        electric: { previous: num(body.electric?.previous), current: num(body.electric?.current) },
    };
    const vals = [data.rent, data.water.previous, data.water.current, data.electric.previous, data.electric.current];
    if (vals.some((v) => v !== null && (!Number.isFinite(v) || v < 0))) return sendResponseHono(c, 400, 'ตัวเลขไม่ถูกต้อง');
    if (!data.tenantName && vals.every((v) => v === null)) return sendResponseHono(c, 400, 'ยังไม่ได้กรอกข้อมูล');

    const saved = await logRoomEvent({
        room: roomId, type: 'manual', period: { month, year }, data,
        tenantName: data.tenantName, note: String(body.note || '').trim().slice(0, 300) || undefined,
        by: c.get('user')?.id, source: 'manual',
    });
    if (!saved) return sendResponseHono(c, 500, 'บันทึกไม่สำเร็จ');
    return sendResponseHono(c, 200, 'บันทึกแล้ว', saved);
});
