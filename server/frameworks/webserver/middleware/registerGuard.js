/**
 * registerGuard — ป้องกันการสมัครบัญชีโดยไม่ได้รับอนุญาต
 *
 * - ถ้าระบบยังไม่มีผู้ใช้เลย (ติดตั้งครั้งแรก) → ให้สมัครได้ เพื่อสร้างบัญชีแรก
 * - นอกนั้นต้องล็อกอิน และสร้างได้เฉพาะ role ที่ต่ำกว่าตัวเอง
 *   (Developer > Owner > Admin > User)
 * - profileId (parent) ที่ส่งมา ต้องเป็นของคนที่ล็อกอินอยู่เท่านั้น
 */
const Profile = require('../../database/mongoDB/models/profile');
const { ROLE_LEVELS } = require('../../database/mongoDB/models/roleModel');
const { sendResponseHono } = require('../utils/responseMessage');
const { auth } = require('./auth');
const { loadAccount } = require('./scope');

const normalizeRole = (role) => {
    const s = String(role || '').trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
};

exports.registerGuard = async (c, next) => {
    try {
        const count = await Profile.estimatedDocumentCount();
        if (count === 0) return await next(); // bootstrap บัญชีแรกของระบบ

        return await auth(c, async () => {
            const account = await loadAccount(c);
            if (!account || account.enabled === false) {
                return sendResponseHono(c, 401, 'Unauthorized');
            }

            const body = await c.req.json().catch(() => ({}));
            // หมายเหตุ: RoleEnum.DEVELOPER ใน roleModel มีช่องว่างต่อท้าย ('Developer ') จึง trim key ก่อนใช้
            const LEVELS = Object.fromEntries(Object.entries(ROLE_LEVELS).map(([k, v]) => [k.trim(), v]));
            const myRole = String(account.role?.name || '').trim();
            const newRole = normalizeRole(body.role);
            const myLevel = LEVELS[myRole];
            const newLevel = LEVELS[newRole];

            if (!newLevel) return sendResponseHono(c, 400, 'Invalid role');
            if (!myLevel || myLevel <= newLevel) {
                return sendResponseHono(c, 403, 'ไม่สามารถสร้างผู้ใช้ที่มีระดับเท่ากับหรือสูงกว่าตัวเองได้');
            }
            if (body.profileId && String(body.profileId) !== String(account._id)) {
                return sendResponseHono(c, 403, 'Forbidden: profileId mismatch');
            }
            if (!body.profileId && newRole !== 'Owner') {
                return sendResponseHono(c, 400, 'profileId is required');
            }
            return await next();
        });
    } catch (error) {
        console.error('registerGuard error:', error?.message || error);
        return sendResponseHono(c, 500, 'Server Error');
    }
};
