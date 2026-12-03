/**
 * Session / refresh token
 *
 * นโยบาย (ปรับได้ใน .env):
 *   ผู้เช่า (User)              : อายุ 30 วัน นับใหม่ทุกครั้งที่ใช้งาน (sliding) — REFRESH_TTL_TENANT_DAYS
 *   เจ้าของ/แอดมิน/Developer    : อายุ 7 วัน sliding                          — REFRESH_TTL_STAFF_DAYS
 *                                 และหมดถ้าไม่ได้ใช้งานเกิน 24 ชม.              — STAFF_IDLE_HOURS
 *   access token                : 15 นาที                                     — ACCESS_TOKEN_TTL
 *
 * refresh token เปลี่ยนใหม่ทุกครั้งที่ /refresh (rotation)
 * ถ้ามีการใช้ token เก่าที่ถูกแทนไปแล้วเกิน REUSE_GRACE_SECONDS → ถือว่าหลุด ยกเลิกทั้ง family
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const config = () => ({
    tenantTtlMs: num(process.env.REFRESH_TTL_TENANT_DAYS, 30) * DAY,
    staffTtlMs: num(process.env.REFRESH_TTL_STAFF_DAYS, 7) * DAY,
    staffIdleMs: num(process.env.STAFF_IDLE_HOURS, 24) * HOUR,
    accessTtl: process.env.ACCESS_TOKEN_TTL || '15m',
    reuseGraceMs: num(process.env.REUSE_GRACE_SECONDS, 30) * 1000,
});

const isTenant = (role) => String(role || '').trim() === 'User';

/** อายุ refresh token และเวลาว่างสูงสุดตาม role */
function policyFor(role) {
    const c = config();
    return isTenant(role)
        ? { ttlMs: c.tenantTtlMs, idleMs: null }
        : { ttlMs: c.staffTtlMs, idleMs: c.staffIdleMs };
}

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

/**
 * ตรวจ record ของ refresh token (pure)
 * @returns {{ok: true} | {ok: false, reason: 'missing'|'expired'|'idle'|'reused'|'grace'}}
 *   - grace = token เก่าเพิ่งถูกแทนไม่กี่วินาที (เช่น 2 แท็บ refresh พร้อมกัน) → ไม่ถือว่าหลุด แต่ไม่ออก token ใหม่ให้
 */
function checkRecord(record, now = Date.now()) {
    if (!record) return { ok: false, reason: 'missing' };
    if (record.expiresAt && new Date(record.expiresAt).getTime() <= now) return { ok: false, reason: 'expired' };
    if (record.revokedAt) {
        const since = now - new Date(record.revokedAt).getTime();
        return since <= config().reuseGraceMs ? { ok: false, reason: 'grace' } : { ok: false, reason: 'reused' };
    }
    const { idleMs } = policyFor(record.role);
    if (idleMs && record.lastUsedAt && now - new Date(record.lastUsedAt).getTime() > idleMs) {
        return { ok: false, reason: 'idle' };
    }
    return { ok: true };
}

const payloadOf = (user) => ({ user: { id: String(user.id), role: user.role, username: user.username } });

const signAccess = (user) => jwt.sign(payloadOf(user), process.env.JWT_SECRET, { expiresIn: config().accessTtl });

function signRefresh(user, family, ttlMs) {
    const token = jwt.sign(
        { ...payloadOf(user), fam: family, jti: crypto.randomUUID() },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: Math.floor(ttlMs / 1000) }
    );
    return token;
}

/* ------------------------------ DB ------------------------------ */
const Token = () => require('../../frameworks/database/mongoDB/models/tokenModel');

/** ออก refresh token ใหม่ (family ใหม่ = ล็อกอินใหม่ / family เดิม = rotation) */
async function issueRefresh(user, family = crypto.randomUUID(), now = Date.now()) {
    const { ttlMs } = policyFor(user.role);
    const token = signRefresh(user, family, ttlMs);
    const tokenHash = hashToken(token);
    await Token().create({
        userId: String(user.id), accountId: user.id, tokenHash, family, role: user.role,
        lastUsedAt: new Date(now), expiresAt: new Date(now + ttlMs),
    });
    return { token, tokenHash, family, maxAgeSec: Math.floor(ttlMs / 1000) };
}

const findRecord = (token) => Token().findOne({ $or: [{ tokenHash: hashToken(token) }, { token }] });

const revokeFamily = (family) => (family ? Token().deleteMany({ family }) : Promise.resolve());
const revokeUser = (userId) => Token().deleteMany({ userId: String(userId) });

/**
 * ใช้ refresh token: ตรวจ → หมุนเป็น token ใหม่ → คืน access token ใหม่
 * @returns {{ok: true, accessToken, refresh?: {token, maxAgeSec}} | {ok: false, status, reason}}
 */
async function rotate(refreshToken, now = Date.now()) {
    if (!refreshToken) return { ok: false, status: 401, reason: 'missing' };
    let payload;
    try {
        payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch {
        return { ok: false, status: 401, reason: 'invalid' };
    }
    const record = await findRecord(refreshToken);
    const check = checkRecord(record, now);
    const user = { id: payload.user.id, role: payload.user.role, username: payload.user.username };

    if (!check.ok) {
        if (check.reason === 'grace') {
            // อีกแท็บเพิ่ง refresh ไป: ให้ access token ใช้ต่อได้ แต่ไม่ออก refresh ใหม่ (cookie ใหม่มาจากแท็บนั้นแล้ว)
            return { ok: true, accessToken: signAccess(user) };
        }
        if (check.reason === 'reused') await revokeFamily(record.family || payload.fam); // token หลุด → ตัดทั้ง session
        if (check.reason === 'idle' && record) await revokeFamily(record.family);
        return { ok: false, status: 401, reason: check.reason };
    }

    const family = record.family || payload.fam || crypto.randomUUID();
    const next = await issueRefresh(user, family, now);
    await Token().updateOne({ _id: record._id }, { $set: { revokedAt: new Date(now), replacedBy: next.tokenHash } });
    return { ok: true, accessToken: signAccess(user), refresh: { token: next.token, maxAgeSec: next.maxAgeSec } };
}

/** ใช้ใน auth middleware (fallback ด้วย cookie): ตรวจอย่างเดียว ไม่หมุน */
async function validate(refreshToken, now = Date.now()) {
    try {
        const payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
        const check = checkRecord(await findRecord(refreshToken), now);
        return check.ok ? payload.user : null;
    } catch {
        return null;
    }
}

module.exports = {
    config, policyFor, checkRecord, hashToken, isTenant,
    signAccess, issueRefresh, rotate, validate, findRecord, revokeFamily, revokeUser,
};
