const mongoose = require('mongoose');
const { handleRequestError } = require('../../frameworks/webserver/utils/HOCHandelRequest');
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage');
const Profile = require('../../frameworks/database/mongoDB/models/profile');
const { MENUS, LEVELS, resolvePermissions } = require('../../config/permissions');
const { loadAccount } = require('../../frameworks/webserver/middleware/scope');
const { SubmitLogs } = require('../repositories/logactions/logactionsRepository');

/** GET /my-permissions — สิทธิ์ของบัญชีที่ล็อกอินอยู่ */
exports.myPermissions = handleRequestError(async (c) => {
    const me = await Profile.findById(c.get('user')?.id).select('role permissions').populate('role', 'name').lean();
    return sendResponseHono(c, 200, 'ok', { ...resolvePermissions(me), menus: MENUS, levels: LEVELS });
});

const canManage = async (c, targetId) => {
    const me = await loadAccount(c);
    const role = String(me?.role?.name || '').trim();
    if (role !== 'Owner' && role !== 'Developer') return { error: [403, 'เฉพาะเจ้าของหอเท่านั้นที่กำหนดสิทธิ์ได้'] };
    if (!mongoose.isValidObjectId(targetId)) return { error: [400, 'id ไม่ถูกต้อง'] };
    const target = await Profile.findById(targetId).select('username role permissions parent lineage').populate('role', 'name').lean();
    if (!target) return { error: [404, 'ไม่พบบัญชี'] };
    if (String(target.role?.name || '').trim() !== 'Admin') return { error: [400, 'กำหนดสิทธิ์ได้เฉพาะบัญชีพนักงาน'] };
    const mine = role === 'Developer' || String(target.parent) === String(me._id) || (target.lineage || []).some((x) => String(x) === String(me._id));
    if (!mine) return { error: [403, 'บัญชีนี้ไม่ได้อยู่ในหอของคุณ'] };
    return { me, target };
};

/** GET /users/:id/permissions */
exports.getUserPermissions = handleRequestError(async (c) => {
    const r = await canManage(c, c.req.param('id'));
    if (r.error) return sendResponseHono(c, ...r.error);
    return sendResponseHono(c, 200, 'ok', { username: r.target.username, ...resolvePermissions(r.target), menus: MENUS, levels: LEVELS });
});

/** PUT /users/:id/permissions  body: { permissions: { menuKey: 'none'|'view'|'edit' } } */
exports.setUserPermissions = handleRequestError(async (c) => {
    const r = await canManage(c, c.req.param('id'));
    if (r.error) return sendResponseHono(c, ...r.error);
    let body = {};
    try { body = await c.req.json(); } catch { /* empty */ }
    const input = body.permissions || {};
    const clean = {};
    for (const m of MENUS) {
        const v = input[m.key];
        if (v === undefined) continue;
        if (!LEVELS.includes(v)) return sendResponseHono(c, 400, `ค่าสิทธิ์ของ ${m.label} ไม่ถูกต้อง`);
        clean[m.key] = v;
    }
    await Profile.updateOne({ _id: r.target._id }, { $set: { permissions: clean } });
    await SubmitLogs({ ipAddress: '', action: 'setPermissions', actor: r.me._id, details: { target: r.target._id, permissions: clean } }).catch(() => {});
    const updated = await Profile.findById(r.target._id).select('role permissions').populate('role', 'name').lean();
    return sendResponseHono(c, 200, 'บันทึกสิทธิ์แล้ว', resolvePermissions(updated));
});
