const { handleRequestError } = require('../../frameworks/webserver/utils/HOCHandelRequest');
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage');
const svc = require('../services/contracts');
const { SubmitLogs } = require('../repositories/logactions/logactionsRepository');

const body = async (c) => { try { return await c.req.json(); } catch { return {}; } };
const fail = (c, e) => sendResponseHono(c, e.status || 500, e.message || 'เกิดข้อผิดพลาด');
const log = (action, actor, details) => SubmitLogs({ ipAddress: '', action, actor, details }).catch(() => {});

/** GET /contracts?apartmentId=&state=current|active|expiring|expired|renewed|ended|cancelled|all */
exports.listContracts = handleRequestError(async (c) => {
    const { apartmentId, state } = c.req.query();
    if (!apartmentId) return sendResponseHono(c, 400, 'ต้องระบุ apartmentId');
    return sendResponseHono(c, 200, 'ok', await svc.listContracts(apartmentId, { state }));
});

exports.getContract = handleRequestError(async (c) => {
    const data = await svc.getContract(c.req.param('contractId'));
    if (!data) return sendResponseHono(c, 404, 'ไม่พบสัญญา');
    return sendResponseHono(c, 200, 'ok', data);
});

exports.renewContract = handleRequestError(async (c) => {
    const me = c.get('user')?.id;
    try {
        const b = await body(c);
        const created = await svc.renewContract(c.req.param('contractId'), { ...b, by: me });
        await log('renewContract', me, { from: c.req.param('contractId'), to: created._id, monthlyRent: created.monthlyRent });
        return sendResponseHono(c, 200, `ต่อสัญญาแล้ว (${created.contractNumber})`, created);
    } catch (e) { return fail(c, e); }
});

exports.endContract = handleRequestError(async (c) => {
    const me = c.get('user')?.id;
    try {
        const b = await body(c);
        const updated = await svc.endContract(c.req.param('contractId'), { reason: b.cancel ? '__cancel__' : b.reason, at: b.at, by: me });
        await log(b.cancel ? 'cancelContract' : 'endContract', me, { contractId: updated._id, reason: b.reason });
        return sendResponseHono(c, 200, b.cancel ? 'ยกเลิกสัญญาแล้ว' : 'สิ้นสุดสัญญาแล้ว', updated);
    } catch (e) { return fail(c, e); }
});

/** POST /tenants/:tenantId/contracts — ทำสัญญาใหม่ให้ผู้เช่าที่ไม่มีสัญญาใช้งานอยู่ */
exports.createContract = handleRequestError(async (c) => {
    const me = c.get('user')?.id;
    try {
        const Contract = require('../../frameworks/database/mongoDB/models/apartments/contract');
        const tenantId = c.req.param('tenantId');
        if (await Contract.exists({ tenant: tenantId, status: 'active' })) return sendResponseHono(c, 409, 'ผู้เช่ามีสัญญาที่ใช้งานอยู่แล้ว ใช้ "ต่อสัญญา" แทน');
        const b = await body(c);
        const created = await svc.createForTenant(tenantId, { ...b, by: me });
        await log('createContract', me, { contractId: created._id });
        return sendResponseHono(c, 200, `สร้างสัญญาแล้ว (${created.contractNumber})`, created);
    } catch (e) { return fail(c, e); }
});

/** GET/PUT /contract-settings?apartmentId= — ครบกำหนดแล้วต่ออัตโนมัติ หรือต้องต่อเอง */
exports.getContractSettings = handleRequestError(async (c) => {
    const { apartmentId } = c.req.query();
    if (!apartmentId) return sendResponseHono(c, 400, 'ต้องระบุ apartmentId');
    return sendResponseHono(c, 200, 'ok', await svc.settingsOf(apartmentId));
});

exports.updateContractSettings = handleRequestError(async (c) => {
    const me = c.get('user')?.id;
    try {
        const b = await body(c);
        if (!b.apartmentId) return sendResponseHono(c, 400, 'ต้องระบุ apartmentId');
        const saved = await svc.saveSettings(b.apartmentId, b);
        await log('contractSettings', me, { apartmentId: b.apartmentId, ...saved });
        // เปลี่ยนเป็นต่ออัตโนมัติ → ต่อสัญญาที่เลยกำหนดให้ทันที
        const r = saved.autoRenew ? await svc.autoRenewDue(b.apartmentId) : { renewed: 0 };
        return sendResponseHono(c, 200, r.renewed ? `บันทึกแล้ว · ต่อสัญญาที่ครบกำหนดให้ ${r.renewed} ฉบับ` : 'บันทึกแล้ว', saved);
    } catch (e) { return fail(c, e); }
});
