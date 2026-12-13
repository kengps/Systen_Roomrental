/**
 * Rich Menu ตามกลุ่มผู้ใช้
 *  - guest  → เมนูหลักของ OA (ทุกคนที่ยังไม่ได้ผูกเมนูรายคน)
 *  - tenant / staff → ผูกเมนูให้ทีละคน (ทับเมนูหลัก)
 */
const host = require('../host');
const RichMenuDesign = require('../models/RichMenuDesign');
const { richMenu } = require('./lineApi');

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/** เมนูที่เผยแพร่แล้วของกลุ่มนี้ (richMenuId) */
async function publishedId(apartmentId, audience) {
    await RichMenuDesign.ready();
    const doc = await RichMenuDesign.findOne({ apartmentId, audience }).select('published').lean();
    return doc?.published?.richMenuId || null;
}

/** ผูกเมนูของกลุ่มให้ผู้ใช้หลายคน (ไม่มีเมนูของกลุ่ม → ถอดออก ให้เห็นเมนูคนทั่วไป) */
async function applyTo(token, richMenuId, userIds) {
    let ok = 0;
    for (const ids of chunk(userIds, 500)) {
        const r = richMenuId ? await richMenu.bulkLink(token, richMenuId, ids) : await richMenu.bulkUnlink(token, ids);
        if (r.ok) ok += ids.length;
        else console.error('rich menu bulk:', r.status, r.data?.message);
    }
    return ok;
}

/** ผู้ใช้คนเดียว: ใช้เมนูของกลุ่ม (เช่น เพิ่งผูกบัญชี / ย้ายออก) */
async function assign(apartmentId, lineUserId, audience) {
    const ch = await host.channelOf(apartmentId);
    if (!ch || !lineUserId) return;
    const id = audience === 'guest' ? null : await publishedId(apartmentId, audience);
    const r = id ? await richMenu.linkUser(ch.accessToken, lineUserId, id) : await richMenu.unlinkUser(ch.accessToken, lineUserId);
    if (!r.ok && r.status !== 404) console.error('rich menu assign:', r.status, r.data?.message);
}

/** หลังเผยแพร่/เอาออก: ผูกเมนูของกลุ่มให้ทุกคนในกลุ่มที่ผูก LINE ไว้ */
async function syncAudience(apartmentId, audience, token) {
    if (audience === 'guest') return 0;
    const users = await host.lineUsersOf(apartmentId, audience);
    if (!users.length) return 0;
    return applyTo(token, await publishedId(apartmentId, audience), users);
}

/** ผู้เช่าเปลี่ยนสถานะ (ย้ายออก/กลับมาเช่า) → เมนูผู้เช่า หรือกลับเป็นเมนูคนทั่วไป */
async function syncTenant(tenantId) {
    const info = await host.tenantLineInfo(tenantId);
    if (!info?.apartmentId || !info.userIds.length) return;
    for (const u of info.userIds) await assign(info.apartmentId, u, info.renting ? 'tenant' : 'guest');
}

module.exports = { publishedId, assign, syncAudience, syncTenant };
