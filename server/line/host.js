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

// หน้าในระบบที่ปุ่ม Rich Menu เปิดได้ (key → path ของหน้าเว็บผู้เช่า)
const PAGES = {
    bills: { label: 'บิล / ชำระค่าเช่า', path: '/member/listbills/bills' },
    history: { label: 'ประวัติการชำระ', path: '/member/listbills/history' },
    repairs: { label: 'แจ้งซ่อม', path: '/member/repairs' },
    announcements: { label: 'ประกาศ', path: '/member/announcements' },
    info: { label: 'ข้อมูลหอพัก', path: '/member/homepage' },
};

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

/** บัญชีที่ผูกกับ LINE user นี้ในหอนี้ (ผู้เช่าที่ยังเช่าอยู่) → profile หรือ null */
async function findLinkedProfile(apartmentId, lineUserId) {
    const links = await SocialAccount.find({ socialName: 'line', socialId: lineUserId, role: 'tenant' }).select('tenantId').lean();
    if (!links.length) return null;
    const tenants = await Tenant.find({ _id: { $in: links.map((l) => l.tenantId) }, tenancyStatus: 'renting' })
        .select('accountId apartmentId room').populate('room', 'apartmentId').lean();
    const t = tenants.find((x) => tenantInApartment(x, apartmentId) && x.accountId);
    if (!t) return null;
    return Profile.findById(t.accountId).select('username role enabled').populate('role', 'name').lean();
}

/** ผูก LINE user กับบัญชีผู้เช่าที่ล็อกอินอยู่ (ต้องเป็นผู้เช่าของหอนี้) */
async function linkProfile(apartmentId, lineUserId, profileId, displayName) {
    if (!mongoose.isValidObjectId(profileId)) return { ok: false, error: 'บัญชีไม่ถูกต้อง' };
    const tenant = await Tenant.findOne({ accountId: profileId, tenancyStatus: 'renting' })
        .select('_id apartmentId room firstName').populate('room', 'apartmentId roomNumber').lean();
    if (!tenant) return { ok: false, error: 'บัญชีนี้ไม่ใช่ผู้เช่าที่กำลังเช่าอยู่' };
    if (!tenantInApartment(tenant, apartmentId)) return { ok: false, error: 'บัญชีนี้ไม่ได้เป็นผู้เช่าของหอนี้' };
    await SocialAccount.findOneAndUpdate(
        { tenantId: tenant._id, socialName: 'line' },
        { $set: { socialId: lineUserId, socialDisplayName: displayName || null, active: true, role: 'tenant' } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    return { ok: true };
}

/** ออก session ของระบบ (เหมือนล็อกอินปกติ) */
const issueSession = (c, profile) => require('../adapters/controllers/logged').issueLoginSession(c, profile, 'login:line');

const frontUrl = () => primaryFront();

// รูปที่อัปโหลดผ่าน /upload (S3) — ใช้เป็นรูปพื้นหลังปุ่ม/เมนู
const UPLOAD_KEY = /^apartments\/uploads\/[\w.-]+\.(jpe?g|png|webp)$/i;
const readUpload = (key) => require('../frameworks/services/uploadService').getFile(key);

module.exports = { PAGES, middleware, respond, channelOf, findLinkedProfile, linkProfile, issueSession, frontUrl, UPLOAD_KEY, readUpload };
