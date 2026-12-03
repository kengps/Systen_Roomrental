/**
 * สมัครทดลองใช้ฟรี + จัดการหอทดลอง (Developer)
 *  POST  /signup-trial            สาธารณะ: สร้างบัญชีเจ้าของ (trial) + หอแรก (พร้อมชื่อลิงก์)
 *  GET   /trial-status            ผู้ใช้ที่ล็อกอิน: สถานะทดลองใช้ของหอตัวเอง
 *  GET   /trials                  Developer: รายชื่อบัญชีทดลอง
 *  PATCH /trials/:id  {action}    Developer: 'extend' (days) | 'paid'
 */
const mongoose = require('mongoose');
const Profile = require('../../frameworks/database/mongoDB/models/profile');
const { ApartmentSchemaModel } = require('../../frameworks/database/mongoDB/models/apartments/apartment');
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage');
const { handleRequestError } = require('../../frameworks/webserver/utils/HOCHandelRequest');
const { ensureRoleUnique, hashPassword } = require('../repositories/register');
const { isValidSlug } = require('../repositories/apartment');
const { SubmitLogs } = require('../repositories/logactions/logactionsRepository');
const { TRIAL_DAYS, trialStatus, ownerOf, trialEndFrom } = require('../services/trial');

// กันสมัครถี่ (ต่อ IP): ไม่เกิน 5 ครั้ง / ชั่วโมง  (เก็บในหน่วยความจำ — รีสตาร์ท server แล้วนับใหม่)
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = Number(process.env.SIGNUP_LIMIT_PER_HOUR || 5);
const hits = new Map();
const clientIp = (c) =>
    String(c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || c.env?.incoming?.socket?.remoteAddress || 'unknown')
        .split(',')[0].trim();
const tooMany = (ip) => {
    const now = Date.now();
    const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
    if (list.length >= MAX_PER_WINDOW) { hits.set(ip, list); return true; }
    list.push(now);
    hits.set(ip, list);
    return false;
};

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.signupTrial = handleRequestError(async (c) => {
    const ip = clientIp(c);
    if (tooMany(ip)) return sendResponseHono(c, 429, 'สมัครถี่เกินไป กรุณาลองใหม่ภายหลัง');

    const body = await c.req.json().catch(() => ({}));
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const confirmPassword = String(body.confirmPassword || '');
    const name = String(body.name || '').trim().slice(0, 100);
    const phone = String(body.phone || '').replace(/[^\d+]/g, '').slice(0, 20);
    const email = String(body.email || '').trim().slice(0, 120);
    const apartmentName = String(body.apartmentName || '').trim().slice(0, 120);
    const slug = String(body.slug || '').trim().toLowerCase();

    if (!/^[a-zA-Z0-9._-]{4,30}$/.test(username)) return sendResponseHono(c, 400, 'ชื่อผู้ใช้ 4–30 ตัว ใช้ได้ a-z 0-9 . _ -');
    if (password.length < 8) return sendResponseHono(c, 400, 'รหัสผ่านอย่างน้อย 8 ตัว');
    if (password !== confirmPassword) return sendResponseHono(c, 400, 'ยืนยันรหัสผ่านไม่ตรงกัน');
    if (!name) return sendResponseHono(c, 400, 'กรุณากรอกชื่อผู้ติดต่อ');
    if (phone.replace(/\D/g, '').length < 9) return sendResponseHono(c, 400, 'กรุณากรอกเบอร์โทรให้ถูกต้อง');
    if (!apartmentName) return sendResponseHono(c, 400, 'กรุณากรอกชื่อหอพัก');
    if (!isValidSlug(slug)) return sendResponseHono(c, 400, 'ชื่อลิงก์ใช้ได้เฉพาะ a-z 0-9 และ - (3–40 ตัว)');

    // login ค้นชื่อผู้ใช้แบบไม่สนตัวพิมพ์ → ตรวจซ้ำแบบเดียวกัน
    if (await Profile.exists({ username: { $regex: new RegExp(`^${escapeRe(username)}$`, 'i') } })) {
        return sendResponseHono(c, 409, 'ชื่อผู้ใช้นี้ถูกใช้แล้ว');
    }
    if (await ApartmentSchemaModel.exists({ slug })) return sendResponseHono(c, 409, 'ชื่อลิงก์นี้ถูกใช้แล้ว');

    const role = await ensureRoleUnique('Owner');
    const hashed = await hashPassword(password, confirmPassword);
    const now = new Date();
    const owner = await Profile.create({
        username,
        password: hashed,
        role: role._id || role.id,
        enabled: true,
        parent: null,
        lineage: [],
        plan: 'trial',
        trialEndsAt: trialEndFrom(now),
        signupInfo: { name, phone, email },
        ipAddress: ip,
    });

    let apartment;
    try {
        apartment = await ApartmentSchemaModel.create({
            owner: owner._id,
            apartmentName,
            slug,
            phones: [{ type: 'mobile', number: phone }],
        });
    } catch (e) {
        await Profile.deleteOne({ _id: owner._id }); // ไม่ทิ้งบัญชีครึ่งๆ กลางๆ
        if (e?.code === 11000) return sendResponseHono(c, 409, 'ชื่อลิงก์นี้ถูกใช้แล้ว');
        throw e;
    }

    await SubmitLogs({ ipAddress: ip, action: 'signupTrial', actor: owner._id, details: { username, apartmentName, slug } }).catch(() => {});

    return sendResponseHono(c, 201, `สมัครทดลองใช้ ${TRIAL_DAYS} วันเรียบร้อย`, {
        username,
        slug,
        apartmentId: apartment._id,
        trialEndsAt: owner.trialEndsAt,
    });
});

exports.myTrialStatus = handleRequestError(async (c) => {
    const me = await Profile.findById(c.get('user')?.id).select('plan trialEndsAt role parent lineage').populate('role', 'name').lean();
    const owner = await ownerOf(me);
    return sendResponseHono(c, 200, 'ok', trialStatus(owner));
});

exports.listTrials = handleRequestError(async (c) => {
    const owners = await Profile.find({ $or: [{ plan: 'trial' }, { trialEndsAt: { $exists: true } }] })
        .select('username plan trialEndsAt signupInfo createdAt enabled lastLogin').sort({ createdAt: -1 }).lean();
    const apts = await ApartmentSchemaModel.find({ owner: { $in: owners.map((o) => o._id) } }).select('owner apartmentName slug').lean();
    const Room = mongoose.model('Room');
    const roomCounts = await Room.aggregate([
        { $match: { apartmentId: { $in: apts.map((a) => a._id) } } },
        { $group: { _id: '$apartmentId', n: { $sum: 1 } } },
    ]).catch(() => []);
    const roomsOf = new Map(roomCounts.map((r) => [String(r._id), r.n]));
    const now = new Date();
    const rows = owners.map((o) => {
        const mine = apts.filter((a) => String(a.owner) === String(o._id));
        return {
            _id: o._id,
            username: o.username,
            name: o.signupInfo?.name || '',
            phone: o.signupInfo?.phone || '',
            email: o.signupInfo?.email || '',
            createdAt: o.createdAt,
            lastLogin: o.lastLogin,
            enabled: o.enabled,
            apartments: mine.map((a) => ({ name: a.apartmentName, slug: a.slug, rooms: roomsOf.get(String(a._id)) || 0 })),
            ...trialStatus(o, now),
        };
    });
    return sendResponseHono(c, 200, 'ok', rows);
});

exports.updateTrial = handleRequestError(async (c) => {
    const { id } = c.req.param();
    const { action, days } = await c.req.json().catch(() => ({}));
    if (!mongoose.isValidObjectId(id)) return sendResponseHono(c, 400, 'id ไม่ถูกต้อง');
    const owner = await Profile.findById(id).select('plan trialEndsAt').lean();
    if (!owner) return sendResponseHono(c, 404, 'ไม่พบบัญชี');

    let set;
    if (action === 'extend') {
        const d = Math.min(365, Math.max(1, Math.round(Number(days) || TRIAL_DAYS)));
        // ต่อจากวันหมดอายุเดิม หรือจากวันนี้ถ้าหมดไปแล้ว
        const base = owner.trialEndsAt && new Date(owner.trialEndsAt) > new Date() ? owner.trialEndsAt : new Date();
        set = { plan: 'trial', trialEndsAt: trialEndFrom(base, d) };
    } else if (action === 'paid') {
        set = { plan: 'paid' };
    } else {
        return sendResponseHono(c, 400, 'action ต้องเป็น extend หรือ paid');
    }
    const updated = await Profile.findByIdAndUpdate(id, { $set: set }, { new: true }).select('username plan trialEndsAt').lean();
    await SubmitLogs({ ipAddress: '', action: `trial:${action}`, actor: c.get('user')?.id || '', details: { id, ...set } }).catch(() => {});
    return sendResponseHono(c, 200, 'ok', { ...updated, ...trialStatus(updated) });
});
