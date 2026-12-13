/** เข้าระบบผ่าน LIFF (หน้าเว็บที่เปิดใน LINE) */
const mongoose = require('mongoose');
const host = require('../host');
const LiffConfig = require('../models/LiffConfig');
const { verifyIdToken } = require('../services/lineApi');
const { LIFF_SDK } = require('../config');
const menus = require('../services/menus');

const aptOk = (id) => id && mongoose.isValidObjectId(id);

// GET /line/liff/:apartmentId/config  (สาธารณะ) → ค่าที่หน้า LIFF ต้องใช้
exports.config = async (c) => {
    const apartmentId = c.req.param('apartmentId');
    if (!aptOk(apartmentId)) return host.respond(c, 400, 'apartmentId ไม่ถูกต้อง');
    const [cfg, ch] = await Promise.all([LiffConfig.findOne({ apartmentId }).lean(), host.channelOf(apartmentId)]);
    if (!cfg?.liffId) return host.respond(c, 404, 'หอนี้ยังไม่ได้ตั้งค่า LINE LIFF');
    return host.respond(c, 200, 'ok', {
        liffId: cfg.liffId,
        sdk: LIFF_SDK,
        oaName: ch?.displayName || null,
        addFriendUrl: ch?.basicId ? `https://line.me/R/ti/p/${encodeURIComponent(ch.basicId)}` : null,
        // ?to=<key> → หน้าที่จะเปิด (ผู้เช่า / เจ้าของหอ-พนักงาน)
        pages: Object.fromEntries([...Object.entries(host.PAGES), ...Object.entries(host.GUEST_PAGES)].map(([k, v]) => [k, v.path])),
        adminPages: Object.fromEntries([...Object.entries(host.PAGES), ...Object.entries(host.ADMIN_PAGES), ...Object.entries(host.GUEST_PAGES)].map(([k, v]) => [k, v.adminPath])),
    });
};

async function verify(apartmentId, idToken) {
    const cfg = await LiffConfig.findOne({ apartmentId }).lean();
    if (!cfg?.loginChannelId) return { ok: false, status: 404, error: 'หอนี้ยังไม่ได้ตั้งค่า LINE LIFF' };
    const v = await verifyIdToken(idToken, cfg.loginChannelId);
    return v.ok ? v : { ...v, status: 401 };
}

// POST /line/liff/login { apartmentId, idToken }  (สาธารณะ)
//  ผูกบัญชีแล้ว → session เหมือน /login ; ยังไม่ผูก → { linked:false } ให้หน้าเว็บพาไปล็อกอินครั้งแรก
exports.login = async (c) => {
    const { apartmentId, idToken } = await c.req.json().catch(() => ({}));
    if (!aptOk(apartmentId) || !idToken) return host.respond(c, 400, 'ข้อมูลไม่ครบ');
    const v = await verify(apartmentId, idToken);
    if (!v.ok) return host.respond(c, v.status, v.error);
    const profile = await host.findLinkedProfile(apartmentId, v.sub);
    if (!profile) return host.respond(c, 200, 'not linked', { linked: false, lineName: v.name, picture: v.picture });
    if (!profile.enabled) return host.respond(c, 403, 'บัญชีนี้ถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลหอพัก');
    const session = await host.issueSession(c, profile);
    // ให้เห็นเมนูของกลุ่มตัวเอง (เผื่อผูกไว้ก่อนมีเมนูแยกกลุ่ม)
    menus.assign(apartmentId, v.sub, host.audienceOf(profile)).catch(() => {});
    return host.respond(c, 200, 'ok', { linked: true, lineName: v.name, ...session });
};

// POST /line/liff/link { apartmentId, idToken }  (ต้องล็อกอินแล้ว) → ผูก LINE กับบัญชีที่ล็อกอินอยู่
exports.link = async (c) => {
    const { apartmentId, idToken } = await c.req.json().catch(() => ({}));
    if (!aptOk(apartmentId) || !idToken) return host.respond(c, 400, 'ข้อมูลไม่ครบ');
    const v = await verify(apartmentId, idToken);
    if (!v.ok) return host.respond(c, v.status, v.error);
    const r = await host.linkProfile(apartmentId, v.sub, c.get('user')?.id, v.name);
    if (!r.ok) return host.respond(c, 400, r.error);
    menus.assign(apartmentId, v.sub, r.audience).catch(() => {});
    return host.respond(c, 200, 'เชื่อมบัญชี LINE แล้ว', { linked: true });
};
