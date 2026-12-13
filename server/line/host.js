/**
 * host.js — จุดเชื่อมเดียวระหว่างโมดูล LINE กับระบบห้องเช่า
 * (ไฟล์อื่นในโฟลเดอร์ line/ ห้าม require ของระบบห้องเช่าตรง ๆ ให้เรียกผ่านที่นี่)
 * ถ้าวันหนึ่งแยกโมดูลนี้ไปใช้กับระบบอื่น → เขียนไฟล์นี้ใหม่ไฟล์เดียว
 */
const mongoose = require('mongoose');
const LineChannel = require('../frameworks/database/mongoDB/models/lineChannelModel');
const SocialAccount = require('../frameworks/database/mongoDB/models/socailAccountModel');
const Tenant = require('../frameworks/database/mongoDB/models/tenant');
const Profile = require('../frameworks/database/mongoDB/models/profile');
const { primaryFront } = require('../utils/frontOrigins');

// หน้าในระบบที่ปุ่ม Rich Menu เปิดได้ (แยกตามกลุ่มของเมนู)
//  path = หน้าของผู้เช่า · adminPath = หน้าที่ตรงกันของเจ้าของหอ/พนักงาน (เผื่อกดเมนูผู้เช่า)
const PAGES = {
    bills: { label: 'บิล / ชำระค่าเช่า', path: '/member/listbills/bills', adminPath: '/apartment/payment' },
    history: { label: 'ประวัติการชำระ', path: '/member/listbills/history', adminPath: '/apartment/payment' },
    repairs: { label: 'แจ้งซ่อม', path: '/member/repairs', adminPath: '/apartment/repairs' },
    announcements: { label: 'ประกาศ', path: '/member/announcements', adminPath: '/apartment/announcements' },
    info: { label: 'ข้อมูลหอพัก', path: '/member/homepage', adminPath: '/admin/dashboard' },
};

// เมนูเจ้าของหอ/พนักงาน
const ADMIN_PAGES = {
    payments: { label: 'ตรวจการชำระเงิน', adminPath: '/apartment/payment' },
    billing: { label: 'ออกบิล', adminPath: '/apartment/billing' },
    meter: { label: 'จดมิเตอร์', adminPath: '/setting/unitMeter' },
    repairs: { label: 'แจ้งซ่อม', adminPath: '/apartment/repairs' },
    announcements: { label: 'ประกาศ', adminPath: '/apartment/announcements' },
    tenants: { label: 'ผู้เช่า', adminPath: '/admin/dashboard/tenantManagement' },
    rooms: { label: 'ห้องพัก', adminPath: '/admin/dashboard/listroom' },
    dashboard: { label: 'ภาพรวม', adminPath: '/admin/dashboard' },
};
// เมนูคนทั่วไป: ยังไม่ได้ผูกบัญชี → ปุ่มพาไปเข้าสู่ระบบ/เชื่อมบัญชี (แล้วไปหน้าแรกตามบทบาท)
const GUEST_PAGES = {
    login: { label: 'เข้าสู่ระบบ / เชื่อมบัญชี', path: '/member/homepage', adminPath: '/admin/dashboard' },
};
const pagesFor = (audience) => (audience === 'staff' ? ADMIN_PAGES : audience === 'tenant' ? PAGES : GUEST_PAGES);

const middleware = {
    auth: require('../frameworks/webserver/middleware/auth').auth,
    adminCheck: require('../frameworks/webserver/middleware/adminCheck').adminCheck,
    scope: require('../frameworks/webserver/middleware/scope').scope,
    // แพ็กเกจต้องมี LINE OA
    requireLine: require('../adapters/services/subscription').requireFeature('lineOA'),
};

const respond = require('../frameworks/webserver/utils/responseMessage').sendResponseHono;

/** LINE OA ของหอ (token สำหรับ Messaging API) */
const channelOf = (apartmentId) => LineChannel.findOne({ apartmentId, enabled: { $ne: false } }).lean();

const tenantInApartment = (t, apartmentId) =>
    String(t?.apartmentId || t?.room?.apartmentId || '') === String(apartmentId);

const roleOf = (p) => String(p?.role?.name || '').trim();

/** เจ้าของหอ/พนักงานคนนี้ดูแลหอนี้ไหม (เจ้าของหอ = owner ของหอ, พนักงาน = อยู่ใต้ owner นั้น และถ้าผูกหอไว้ต้องเป็นหอนี้) */
async function staffAllowed(profile, apartmentId) {
    const role = roleOf(profile);
    if (role === 'Developer') return true;
    if (!['Owner', 'Admin'].includes(role)) return false;
    const { ApartmentSchemaModel } = require('../frameworks/database/mongoDB/models/apartments/apartment');
    const apt = await ApartmentSchemaModel.findById(apartmentId).select('owner').lean();
    if (!apt) return false;
    const org = role === 'Owner' ? String(profile._id) : String((profile.lineage || [])[0] || profile.parent || '');
    if (String(apt.owner) !== org) return false;
    if (role === 'Admin' && profile.apartmentId && String(profile.apartmentId) !== String(apartmentId)) return false;
    return true;
}

const loadProfile = (id) => Profile.findById(id).select('username role enabled lineage parent apartmentId').populate('role', 'name').lean();

/**
 * บัญชีที่ผูกกับ LINE user นี้ในหอนี้ → profile หรือ null
 *  ผู้เช่าที่ยังเช่าอยู่ก่อน แล้วค่อยดูเจ้าของหอ/พนักงานของหอนี้
 */
async function findLinkedProfile(apartmentId, lineUserId) {
    const links = await SocialAccount.find({ socialName: 'line', socialId: lineUserId, active: { $ne: false } })
        .select('role tenantId accountId apartmentId').lean();
    if (!links.length) return null;

    const tenantIds = links.filter((l) => l.role !== 'staff' && l.tenantId).map((l) => l.tenantId);
    if (tenantIds.length) {
        const tenants = await Tenant.find({ _id: { $in: tenantIds }, tenancyStatus: 'renting' })
            .select('accountId apartmentId room').populate('room', 'apartmentId').lean();
        const t = tenants.find((x) => tenantInApartment(x, apartmentId) && x.accountId);
        if (t) return loadProfile(t.accountId);
    }
    for (const l of links.filter((x) => x.role === 'staff' && String(x.apartmentId) === String(apartmentId) && x.accountId)) {
        const p = await loadProfile(l.accountId);
        if (p && (await staffAllowed(p, apartmentId))) return p;
    }
    return null;
}

/** ผูก LINE user กับบัญชีที่ล็อกอินอยู่ — ผู้เช่าของหอนี้ หรือเจ้าของหอ/พนักงานที่ดูแลหอนี้ */
async function linkProfile(apartmentId, lineUserId, profileId, displayName) {
    if (!mongoose.isValidObjectId(profileId)) return { ok: false, error: 'บัญชีไม่ถูกต้อง' };
    const profile = await loadProfile(profileId);
    if (!profile) return { ok: false, error: 'ไม่พบบัญชี' };
    if (roleOf(profile) !== 'User') {
        if (!(await staffAllowed(profile, apartmentId))) return { ok: false, error: 'บัญชีนี้ไม่ได้ดูแลหอนี้' };
        await SocialAccount.findOneAndUpdate(
            { role: 'staff', accountId: profile._id, apartmentId, socialName: 'line' },
            { $set: { socialId: lineUserId, socialDisplayName: displayName || null, active: true } },
            { upsert: true, new: true, setDefaultsOnInsert: true },
        );
        return { ok: true, audience: 'staff' };
    }
    const tenant = await Tenant.findOne({ accountId: profileId, tenancyStatus: 'renting' })
        .select('_id apartmentId room firstName').populate('room', 'apartmentId roomNumber').lean();
    if (!tenant) return { ok: false, error: 'บัญชีนี้ไม่ใช่ผู้เช่าที่กำลังเช่าอยู่' };
    if (!tenantInApartment(tenant, apartmentId)) return { ok: false, error: 'บัญชีนี้ไม่ได้เป็นผู้เช่าของหอนี้' };
    await SocialAccount.findOneAndUpdate(
        { tenantId: tenant._id, socialName: 'line' },
        { $set: { socialId: lineUserId, socialDisplayName: displayName || null, active: true, role: 'tenant' } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    return { ok: true, audience: 'tenant' };
}

/** ออก session ของระบบ (เหมือนล็อกอินปกติ) */
const issueSession = (c, profile) => require('../adapters/controllers/logged').issueLoginSession(c, profile, 'login:line');

const frontUrl = () => primaryFront();

/** LINE userId ของผู้ใช้ที่ผูกแล้วในหอนี้ ตามกลุ่ม (tenant = ผู้เช่าที่ยังเช่าอยู่, staff = เจ้าของหอ/พนักงาน) */
async function lineUsersOf(apartmentId, audience) {
    if (audience === 'staff') {
        const links = await SocialAccount.find({ socialName: 'line', role: 'staff', apartmentId, active: { $ne: false } }).select('socialId').lean();
        return [...new Set(links.map((l) => l.socialId).filter(Boolean))];
    }
    if (audience !== 'tenant') return [];
    const tenants = await Tenant.find({ tenancyStatus: 'renting', $or: [{ apartmentId }, { apartmentId: null }, { apartmentId: { $exists: false } }] })
        .select('_id apartmentId room').populate('room', 'apartmentId').lean();
    const ids = tenants.filter((t) => tenantInApartment(t, apartmentId)).map((t) => t._id);
    if (!ids.length) return [];
    const links = await SocialAccount.find({ socialName: 'line', role: { $ne: 'staff' }, tenantId: { $in: ids }, active: { $ne: false } }).select('socialId').lean();
    return [...new Set(links.map((l) => l.socialId).filter(Boolean))];
}

/** สถานะ LINE ของผู้เช่าคนหนึ่ง → { apartmentId, renting, userIds } */
async function tenantLineInfo(tenantId) {
    const t = await Tenant.findById(tenantId).select('apartmentId room tenancyStatus').populate('room', 'apartmentId').lean();
    if (!t) return null;
    const links = await SocialAccount.find({ socialName: 'line', tenantId, active: { $ne: false } }).select('socialId').lean();
    return { apartmentId: String(t.apartmentId || t.room?.apartmentId || ''), renting: t.tenancyStatus === 'renting', userIds: links.map((l) => l.socialId).filter(Boolean) };
}

/** กลุ่มเมนูของบัญชีนี้ */
const audienceOf = (profile) => (roleOf(profile) === 'User' ? 'tenant' : 'staff');

// รูปที่อัปโหลดผ่าน /upload (S3) — ใช้เป็นรูปพื้นหลังปุ่ม/เมนู
const UPLOAD_KEY = /^apartments\/uploads\/[\w.-]+\.(jpe?g|png|webp)$/i;
const readUpload = (key) => require('../frameworks/services/uploadService').getFile(key);

module.exports = { PAGES, ADMIN_PAGES, GUEST_PAGES, pagesFor, lineUsersOf, tenantLineInfo, audienceOf, middleware, respond, channelOf, findLinkedProfile, linkProfile, issueSession, frontUrl, UPLOAD_KEY, readUpload };
