/**
 * scope.js — ตรวจว่าผู้ใช้ที่ล็อกอินอยู่มีสิทธิ์กับข้อมูลที่ขอจริงหรือไม่
 *
 * ต้องใช้ต่อจาก `auth` เสมอ (ต้องมี c.get('user'))
 *
 * - scope: ตรวจทุก accountId/profileId/userId และ apartmentId/apartmantId ที่ส่งมา
 *          (จาก URL param, query string, JSON body และ body.value)
 *     • accountId/profileId/userId ต้องเป็น id ของคนที่ล็อกอินอยู่เอง
 *     • apartmentId ต้องเป็นอพาร์ทเมนท์ของ owner ในสายของผู้ใช้ (ตัวเอง หรือ lineage)
 *       หรือเป็น apartmentId ที่ผูกกับบัญชีผู้ใช้
 *     • Developer ผ่านได้ทั้งหมด
 *
 * - ownsDoc(modelName, paramName, opts): ตรวจเอกสารตาม :id ใน URL ว่าอยู่ใน
 *   อพาร์ทเมนท์ที่ผู้ใช้เข้าถึงได้
 */
const mongoose = require('mongoose');
const Profile = require('../../database/mongoDB/models/profile');
const { sendResponseHono } = require('../utils/responseMessage');

const ACCOUNT_KEYS = ['accountId', 'profileId', 'userId'];
const APARTMENT_KEYS = ['apartmentId', 'apartmantId'];

const isSet = (v) => v !== undefined && v !== null && v !== '' && v !== 'undefined' && v !== 'null';
const toStr = (v) => (v && typeof v === 'object' && v._id ? String(v._id) : String(v));

const readJsonBody = async (c) => {
    const method = c.req.method;
    if (method === 'GET' || method === 'HEAD') return null;
    const type = c.req.header('content-type') || '';
    if (!type.includes('application/json')) return null;
    try {
        return await c.req.json(); // Hono cache body ไว้ handler เรียกซ้ำได้
    } catch {
        return null;
    }
};

const collect = async (c) => {
    const sources = [c.req.param() || {}, c.req.query() || {}];
    const body = await readJsonBody(c);
    if (body && typeof body === 'object') {
        sources.push(body);
        if (body.value && typeof body.value === 'object') sources.push(body.value);
    }
    const accountIds = new Set();
    const apartmentIds = new Set();
    for (const src of sources) {
        for (const k of ACCOUNT_KEYS) if (isSet(src[k])) accountIds.add(toStr(src[k]));
        for (const k of APARTMENT_KEYS) if (isSet(src[k])) apartmentIds.add(toStr(src[k]));
    }
    return { accountIds: [...accountIds], apartmentIds: [...apartmentIds] };
};

// โหลดบัญชีของผู้ใช้ที่ล็อกอินอยู่ (cache ไว้ใน context)
const loadAccount = async (c) => {
    let account = c.get('account');
    if (account) return account;
    const user = c.get('user');
    if (!user?.id || !mongoose.isValidObjectId(user.id)) return null;
    account = await Profile.findById(user.id).select('-password').populate('role', 'name').lean();
    if (account) c.set('account', account);
    return account;
};

const isDeveloper = (account) => String(account?.role?.name || '').trim() === 'Developer';

/** อพาร์ทเมนท์นี้ผู้ใช้เข้าถึงได้ไหม */
const canAccessApartment = async (account, apartmentId) => {
    if (!apartmentId) return true;
    if (isDeveloper(account)) return true;
    if (!mongoose.isValidObjectId(apartmentId)) return false;
    if (account.apartmentId && String(account.apartmentId) === String(apartmentId)) return true;
    const ownerIds = [account._id, ...(account.lineage || [])];
    const Apartment = mongoose.model('Apartment');
    const found = await Apartment.exists({ _id: apartmentId, owner: { $in: ownerIds } });
    return !!found;
};

exports.canAccessApartment = canAccessApartment;
exports.loadAccount = loadAccount;

exports.scope = async (c, next) => {
    try {
        const account = await loadAccount(c);
        if (!account) return sendResponseHono(c, 401, 'Unauthorized');
        if (account.enabled === false) return sendResponseHono(c, 403, 'Account is disabled');

        if (isDeveloper(account)) return await next();

        const { accountIds, apartmentIds } = await collect(c);
        const myId = String(account._id);

        for (const id of accountIds) {
            if (id !== myId) return sendResponseHono(c, 403, 'Forbidden: account mismatch');
        }
        for (const aptId of apartmentIds) {
            if (!(await canAccessApartment(account, aptId))) {
                return sendResponseHono(c, 403, 'Forbidden: apartment access denied');
            }
        }
        return await next();
    } catch (error) {
        console.error('scope error:', error?.message || error);
        return sendResponseHono(c, 500, 'Server Error');
    }
};

/**
 * ตรวจเอกสารตาม :param ว่าอยู่ในอพาร์ทเมนท์ที่ผู้ใช้เข้าถึงได้
 * @param {string} modelName  ชื่อ mongoose model เช่น 'Tenant'
 * @param {string} paramName  ชื่อ param ใน URL เช่น 'tenantId'
 * @param {object} opts
 *   - by: field ที่ใช้ค้น (default '_id')
 *   - apartmentField: field ที่เก็บ apartment id (default 'apartmentId')
 *   - ownerField: field ที่เก็บ owner/account id (ถ้ามี จะยอมให้ถ้าเป็นคนในสาย)
 *   - source: 'param' (default) หรือ 'body' (อ่านค่าจาก JSON body)
 *   - optional: true = ถ้าไม่ได้ส่งค่ามา ให้ผ่าน
 */
exports.ownsDoc = (modelName, paramName, opts = {}) => async (c, next) => {
    try {
        const account = await loadAccount(c);
        if (!account) return sendResponseHono(c, 401, 'Unauthorized');
        if (isDeveloper(account)) return await next();

        let value;
        if (opts.source === 'body') {
            const body = (await readJsonBody(c)) || {};
            value = body[paramName] ?? body.value?.[paramName];
            if (value && typeof value === 'object' && value._id) value = value._id;
        } else {
            value = c.req.param(paramName);
        }
        if (!isSet(value)) {
            if (opts.optional) return await next();
            return sendResponseHono(c, 400, `${paramName} is required`);
        }
        value = String(value);
        const by = opts.by || '_id';
        if (by === '_id' && !mongoose.isValidObjectId(value)) {
            return sendResponseHono(c, 400, `Invalid ${paramName}`);
        }
        const Model = mongoose.model(modelName);
        const doc = await Model.findOne({ [by]: value }).lean();
        if (!doc) return sendResponseHono(c, 404, `${modelName} not found`);

        const aptField = opts.apartmentField || 'apartmentId';
        const aptId = doc[aptField];
        if (aptId && (await canAccessApartment(account, String(aptId)))) return await next();

        if (opts.ownerField && doc[opts.ownerField]) {
            const ownerIds = [String(account._id), ...(account.lineage || []).map(String)];
            if (ownerIds.includes(String(doc[opts.ownerField]))) return await next();
        }
        return sendResponseHono(c, 403, 'Forbidden');
    } catch (error) {
        console.error('ownsDoc error:', error?.message || error);
        return sendResponseHono(c, 500, 'Server Error');
    }
};

/** ให้ผ่านเฉพาะผู้ใช้ที่ role เป็น Developer (เช่น API debug / เครื่องมือภายใน) */
exports.developerOnly = async (c, next) => {
    const account = await loadAccount(c);
    if (!isDeveloper(account)) return sendResponseHono(c, 403, 'Developer only');
    return await next();
};
