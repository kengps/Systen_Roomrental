/**
 * subscription.js — แพ็กเกจของเจ้าของหอ (ครอบคลุมทุกหอของเจ้าของ)
 *  - statusOf(owner)    : แพ็กเกจ + สถานะ (active / grace / expired) + readOnly
 *  - usageOf(ownerId)   : จำนวนหอ / ห้อง / พนักงานที่ใช้อยู่
 *  - assertLimit()      : เกินโควตา → error 403 พร้อมข้อความให้อัปเกรด
 *  - hasFeature()       : ฟีเจอร์ของแพ็กเกจ
 *  - requireFeature(f)  : middleware ของ route
 */
const mongoose = require('mongoose');
const Profile = require('../../frameworks/database/mongoDB/models/profile');
const { PLANS, GRACE_DAYS, FEATURE_LABELS, LIMIT_LABELS } = require('../../config/plans');
const { ownerOf } = require('./trial');

const DAY = 24 * 3600 * 1000;
const httpError = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });

const planKeyOf = (owner) => {
    const p = owner?.plan;
    if (p === 'trial' || p === 'basic' || p === 'standard' || p === 'pro') return p;
    return 'legacy';
};

function statusOf(owner, now = new Date()) {
    const plan = planKeyOf(owner);
    const def = PLANS[plan];
    const base = { plan, name: def.name, limits: def.limits, features: def.features, cycle: owner?.planCycle || null };
    if (plan === 'legacy') return { ...base, state: 'active', endsAt: null, daysLeft: null, readOnly: false };

    const endsAt = plan === 'trial' ? owner?.trialEndsAt : owner?.planEndsAt;
    if (!endsAt) return { ...base, state: plan === 'trial' ? 'expired' : 'active', endsAt: null, daysLeft: null, readOnly: plan === 'trial' };
    const msLeft = new Date(endsAt).getTime() - now.getTime();
    const daysLeft = Math.ceil(msLeft / DAY);
    if (msLeft > 0) return { ...base, state: 'active', endsAt, daysLeft, readOnly: false };
    if (plan !== 'trial' && msLeft > -GRACE_DAYS * DAY) {
        return { ...base, state: 'grace', endsAt, daysLeft, graceEndsAt: new Date(new Date(endsAt).getTime() + GRACE_DAYS * DAY), readOnly: false };
    }
    return { ...base, state: 'expired', endsAt, daysLeft, readOnly: true };
}

/** หาเจ้าของจาก account (Owner/staff) หรือ apartmentId */
async function ownerForAccount(account) {
    const o = await ownerOf(account);
    if (!o) return null;
    if (o.plan !== undefined || o.planEndsAt !== undefined) return o;
    return Profile.findById(o._id).select('plan trialEndsAt planEndsAt planCycle role username').lean();
}

async function ownerForApartment(apartmentId) {
    if (!apartmentId || !mongoose.isValidObjectId(apartmentId)) return null;
    const apt = await mongoose.model('Apartment').findById(apartmentId).select('owner').lean();
    if (!apt?.owner) return null;
    return Profile.findById(apt.owner).select('plan trialEndsAt planEndsAt planCycle username').lean();
}

async function usageOf(ownerId) {
    const Apartment = mongoose.model('Apartment');
    const apts = await Apartment.find({ owner: ownerId }).select('_id').lean();
    const aptIds = apts.map((a) => a._id);
    const Room = mongoose.model('Room');
    const Role = mongoose.model('Role');
    const adminRole = await Role.findOne({ name: 'Admin' }).select('_id').lean();
    const [rooms, staff] = await Promise.all([
        aptIds.length ? Room.countDocuments({ apartmentId: { $in: aptIds } }) : 0,
        adminRole ? Profile.countDocuments({ role: adminRole._id, $or: [{ parent: ownerId }, { lineage: ownerId }] }) : 0,
    ]);
    return { apartments: apts.length, rooms, staff };
}

/** เพิ่ม `add` รายการแล้วเกินโควตาไหม → throw 403 */
async function assertLimit(owner, key, add = 1) {
    if (!owner) return;
    const st = statusOf(owner);
    const max = st.limits?.[key];
    if (max === null || max === undefined) return;
    const used = (await usageOf(owner._id))[key] || 0;
    if (used + add > max) {
        const label = LIMIT_LABELS[key] || key;
        throw httpError(403, max === 0
            ? `แพ็กเกจ${st.name}ไม่มี${label} กรุณาอัปเกรดแพ็กเกจ`
            : `แพ็กเกจ${st.name}ใช้ได้สูงสุด ${max.toLocaleString('th-TH')} ${label} (ใช้อยู่ ${used.toLocaleString('th-TH')}${add > 1 ? `, กำลังเพิ่ม ${add}` : ''}) กรุณาอัปเกรดแพ็กเกจ`,
        { code: 'PLAN_LIMIT', limit: key });
    }
}

function hasFeature(owner, feature) {
    if (!owner) return true; // หาเจ้าของไม่เจอ (ข้อมูลเก่า) → ไม่บล็อก
    return !!statusOf(owner).features?.[feature];
}

async function apartmentHasFeature(apartmentId, feature) {
    const owner = await ownerForApartment(apartmentId);
    return hasFeature(owner, feature);
}

const featureMessage = (owner, feature) =>
    `${FEATURE_LABELS[feature] || feature} ไม่มีในแพ็กเกจ${statusOf(owner).name} กรุณาอัปเกรดแพ็กเกจ`;

/** middleware: ต้องมีฟีเจอร์ (Developer ผ่านได้) */
const requireFeature = (feature) => async (c, next) => {
    const { loadAccount } = require('../../frameworks/webserver/middleware/scope');
    const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage');
    const account = await loadAccount(c);
    if (String(account?.role?.name || '').trim() === 'Developer') return next();
    const owner = await ownerForAccount(account);
    if (!hasFeature(owner, feature)) return sendResponseHono(c, 403, featureMessage(owner, feature));
    return next();
};

/** วันหมดอายุใหม่เมื่อซื้อ/ต่อแพ็กเกจ: ต่อจากวันหมดเดิมถ้ายังไม่หมดและเป็นแพ็กเกจเดิม */
function nextEndDate(owner, plan, cycle, now = new Date()) {
    const months = cycle === 'yearly' ? 12 : 1;
    const cur = owner?.planEndsAt ? new Date(owner.planEndsAt) : null;
    const base = cur && cur > now && owner.plan === plan ? cur : now;
    const d = new Date(base);
    d.setMonth(d.getMonth() + months);
    return d;
}

/** เตือนเจ้าของก่อนแพ็กเกจ/ทดลองใช้หมด 7, 3, 0 วัน และวันสุดท้ายของช่วงผ่อนผัน */
async function runSubscriptionReminders(now = new Date()) {
    if ((now.getUTCHours() + 7) % 24 < 9) return { created: 0 };
    const { NotificationService } = require('../../frameworks/database/mongoDB/models/apartments/notifications');
    const { claimOnce } = require('./telegramNotify');
    const soon = new Date(now.getTime() + 8 * DAY);
    const past = new Date(now.getTime() - (GRACE_DAYS + 1) * DAY);
    const owners = await Profile.find({
        $or: [
            { plan: 'trial', trialEndsAt: { $gte: past, $lte: soon } },
            { plan: { $in: ['basic', 'standard', 'pro'] }, planEndsAt: { $gte: past, $lte: soon } },
        ],
    }).select('plan trialEndsAt planEndsAt').lean();
    const bkkDay = (d) => Math.floor((new Date(d).getTime() + 7 * 3600 * 1000) / DAY);
    let created = 0;
    for (const o of owners) {
        const st = statusOf(o, now);
        const d = bkkDay(st.endsAt) - bkkDay(now);
        let title = null;
        if ([7, 3].includes(d)) title = `${st.plan === 'trial' ? 'ทดลองใช้' : `แพ็กเกจ${st.name}`}จะหมดในอีก ${d} วัน`;
        else if (d === 0) title = `${st.plan === 'trial' ? 'ทดลองใช้' : `แพ็กเกจ${st.name}`}หมดวันนี้`;
        else if (st.plan !== 'trial' && d === -(GRACE_DAYS - 1)) title = 'พรุ่งนี้ระบบจะเปลี่ยนเป็นดูข้อมูลได้อย่างเดียว';
        if (!title) continue;
        if (!(await claimOnce(`sub:${o._id}:${new Date(st.endsAt).toISOString().slice(0, 10)}:${d}`))) continue;
        try {
            await NotificationService.create({
                type: 'subscription',
                recipient: { userId: o._id, userType: 'Owner' },
                message: { title, body: 'ต่ออายุหรือเลือกแพ็กเกจได้ที่เมนู แพ็กเกจ', actionUrl: '/apartment/subscription' },
                channels: ['inapp'],
                priority: 'high',
            });
            created++;
        } catch (e) {
            console.error('subscription reminder:', e.message);
        }
    }
    return { created };
}

module.exports = {
    runSubscriptionReminders,
    PLANS, statusOf, planKeyOf, ownerForAccount, ownerForApartment, usageOf,
    assertLimit, hasFeature, apartmentHasFeature, requireFeature, featureMessage, nextEndDate,
};
