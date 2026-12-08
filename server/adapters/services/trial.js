/**
 * trial.js — ทดลองใช้ฟรี (เจ้าของหอสมัครเอง)
 *  - สมัครแล้วได้บัญชีเจ้าของ plan 'trial' ใช้ได้ TRIAL_DAYS วัน (ค่าเริ่มต้น 30)
 *  - หมดอายุ → ดูข้อมูลได้อย่างเดียว (ทุกคำสั่งแก้ไขของเจ้าของ/staff ถูกปฏิเสธ) จนกว่า Developer จะต่ออายุหรือเปลี่ยนเป็น paid
 *  - บัญชีที่ไม่มี plan (ของเดิม) หรือ plan 'paid' ใช้งานได้ปกติ
 */
const Profile = require('../../frameworks/database/mongoDB/models/profile');

const DAY_MS = 24 * 60 * 60 * 1000;
const TRIAL_DAYS = Math.max(1, Number(process.env.TRIAL_DAYS || 30));

/** สถานะทดลองใช้ของบัญชีเจ้าของ */
function trialStatus(owner, now = new Date()) {
    if (!owner || owner.plan !== 'trial') return { plan: owner?.plan || 'paid', expired: false };
    const endsAt = owner.trialEndsAt ? new Date(owner.trialEndsAt) : null;
    const msLeft = endsAt ? endsAt.getTime() - now.getTime() : -1;
    return {
        plan: 'trial',
        endsAt,
        daysLeft: Math.max(0, Math.ceil(msLeft / DAY_MS)),
        expired: msLeft <= 0,
    };
}

/** บัญชีเจ้าของของผู้ใช้ (Owner = ตัวเอง, staff/ผู้เช่า = บนสุดของสาย) */
async function ownerOf(account) {
    if (!account) return null;
    const role = String(account.role?.name || '').trim();
    if (role === 'Owner') return account;
    const ownerId = (Array.isArray(account.lineage) && account.lineage[0]) || account.parent;
    if (!ownerId) return null;
    return Profile.findById(ownerId).select('plan trialEndsAt planEndsAt planCycle role username').lean();
}

const trialEndFrom = (from = new Date(), days = TRIAL_DAYS) => new Date(new Date(from).getTime() + days * DAY_MS);

module.exports = { TRIAL_DAYS, trialStatus, ownerOf, trialEndFrom };
