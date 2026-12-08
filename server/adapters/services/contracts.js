/**
 * สัญญาเช่า: สร้างตอนเพิ่มผู้เช่า, ต่อสัญญา, สิ้นสุด, สร้างย้อนหลังให้ผู้เช่าเดิม, เตือนก่อนหมด
 */
const mongoose = require('mongoose');
const Contract = require('../../frameworks/database/mongoDB/models/apartments/contract');
const Tenant = require('../../frameworks/database/mongoDB/models/tenant');
const { Room } = require('../../frameworks/database/mongoDB/models/roomDetail');

const DAY = 24 * 3600 * 1000;
const httpError = (status, message) => Object.assign(new Error(message), { status });
const oid = (v) => (v && mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : undefined);
const nameOf = (t) => (t ? `${t.prefix ? `${t.prefix} ` : ''}${t.firstName || ''} ${t.lastName || ''}`.trim() : '');
// วันตามเวลาไทย (นับเป็นจำนวนวัน)
const bkkDay = (d) => Math.floor((new Date(d).getTime() + 7 * 3600 * 1000) / DAY);

/** วันสิ้นสุด = เริ่ม + n เดือน − 1 วัน */
function endOf(start, months) {
    const s = new Date(start);
    const e = new Date(s);
    e.setDate(1);
    e.setMonth(e.getMonth() + Number(months || 0));
    const last = new Date(e.getFullYear(), e.getMonth() + 1, 0).getDate();
    e.setDate(Math.min(s.getDate(), last));
    e.setDate(e.getDate() - 1);
    return e;
}

/** การตั้งค่าสัญญาของหอ (ค่าเริ่มต้น: ต่ออัตโนมัติ ระยะเท่าเดิม) */
async function settingsOf(apartmentId) {
    const apt = apartmentId && mongoose.isValidObjectId(apartmentId)
        ? await mongoose.model('Apartment').findById(apartmentId).select('contractSettings').lean() : null;
    const s = apt?.contractSettings || {};
    return { autoRenew: s.autoRenew !== false, renewMonths: Number(s.renewMonths) || null };
}

async function saveSettings(apartmentId, { autoRenew, renewMonths } = {}) {
    const set = { 'contractSettings.autoRenew': autoRenew !== false };
    const m = Number(renewMonths);
    const update = { $set: set };
    if (renewMonths === null || renewMonths === '' || renewMonths === undefined) update.$unset = { 'contractSettings.renewMonths': 1 };
    else if (m >= 1 && m <= 120) set['contractSettings.renewMonths'] = Math.round(m);
    else throw httpError(400, 'ระยะต่อสัญญาต้องอยู่ระหว่าง 1–120 เดือน');
    await mongoose.model('Apartment').updateOne({ _id: oid(apartmentId) }, update);
    return settingsOf(apartmentId);
}

/** จำนวนรอบ (ทีละ months) ที่ต้องต่อให้สัญญาครอบคลุมวันนี้ */
function cyclesToCover(start, months, now = new Date()) {
    let k = 1;
    while (k * months < 120 && bkkDay(endOf(start, months * k)) < bkkDay(now)) k++;
    return k;
}

async function nextNumber(apartmentId, date = new Date()) {
    const be = new Date(date).getFullYear() + 543;
    const prefix = `C${be}-`;
    const last = await Contract.findOne({ apartmentId: oid(apartmentId), contractNumber: { $regex: `^${prefix}` } })
        .sort({ contractNumber: -1 }).select('contractNumber').lean();
    const n = last ? Number(String(last.contractNumber).slice(prefix.length)) || 0 : 0;
    return `${prefix}${String(n + 1).padStart(4, '0')}`;
}

/** สร้างสัญญาให้ผู้เช่า (ใช้ทั้งตอนเพิ่มผู้เช่า สร้างย้อนหลัง และต่อสัญญา) */
async function createForTenant(tenantOrId, opts = {}) {
    const tenant = tenantOrId?._id ? tenantOrId : await Tenant.findById(tenantOrId).lean();
    if (!tenant) throw httpError(404, 'ไม่พบผู้เช่า');
    const room = await Room.findById(opts.room || tenant.room).select('roomNumber floor price apartmentId owner').lean();
    if (!room) throw httpError(404, 'ไม่พบห้องของผู้เช่า');

    const start = new Date(opts.startDate || tenant.moveInDate || tenant.createdAt || Date.now());
    if (Number.isNaN(start.getTime())) throw httpError(400, 'วันเริ่มสัญญาไม่ถูกต้อง');
    const months = Number(opts.months ?? tenant.contractDuration ?? 12) || 12;
    if (months < 1 || months > 120) throw httpError(400, 'ระยะสัญญาต้องอยู่ระหว่าง 1–120 เดือน');
    const end = opts.endDate ? new Date(opts.endDate) : endOf(start, months);
    if (!(end > start)) throw httpError(400, 'วันสิ้นสุดต้องหลังวันเริ่ม');
    const apartmentId = opts.apartmentId || tenant.apartmentId || room.apartmentId;

    return Contract.create({
        contractNumber: await nextNumber(apartmentId, start),
        apartmentId: oid(apartmentId),
        owner: oid(tenant.owner || room.owner),
        room: room._id,
        tenant: tenant._id,
        snapshot: {
            tenantName: nameOf(tenant),
            phone: tenant.phone,
            nationalId: opts.nationalId || undefined,
            address: opts.address || undefined,
            roomNumber: room.roomNumber,
            floor: room.floor,
        },
        startDate: start,
        endDate: end,
        durationMonths: months,
        monthlyRent: Number(opts.monthlyRent ?? room.price ?? 0) || 0,
        deposit: Number(opts.deposit ?? tenant.deposit ?? 0) || 0,
        terms: opts.terms || undefined,
        remarks: opts.remarks || undefined,
        renewedFrom: oid(opts.renewedFrom),
        backfilled: !!opts.backfilled,
        autoRenewed: !!opts.autoRenewed,
        createdBy: oid(opts.by),
    });
}

/** ผู้เช่าที่ยังเช่าอยู่แต่ไม่มีสัญญา → สร้างจากข้อมูลผู้เช่า (วันย้ายเข้า, ระยะสัญญา, ค่าเช่าห้อง) */
async function backfill(apartmentId) {
    const q = { tenancyStatus: 'renting' };
    if (apartmentId) q.apartmentId = oid(apartmentId);
    const tenants = await Tenant.find(q).lean();
    if (!tenants.length) return 0;
    const has = new Set((await Contract.find({ tenant: { $in: tenants.map((t) => t._id) }, status: { $in: ['active', 'renewed', 'ended'] } })
        .select('tenant').lean()).map((c) => String(c.tenant)));
    const settings = await settingsOf(apartmentId);
    let n = 0;
    for (const t of tenants) {
        if (has.has(String(t._id)) || !t.room) continue;
        try {
            const opts = { backfilled: true };
            // ต่ออัตโนมัติ: เริ่มจากรอบที่ครอบคลุมวันนี้ (ไม่สร้างสัญญาย้อนหลังทีละรอบ)
            const months = Number(t.contractDuration) || 12;
            const start = new Date(t.moveInDate || t.createdAt || Date.now());
            if (settings.autoRenew && bkkDay(endOf(start, months)) < bkkDay(new Date())) {
                const k = cyclesToCover(start, months) - 1;
                const s = new Date(start);
                s.setMonth(s.getMonth() + months * k);
                opts.startDate = s;
                opts.remarks = `ย้ายเข้า ${start.toLocaleDateString('th-TH')} (ต่ออัตโนมัติมาแล้ว ${k} รอบ)`;
            }
            await createForTenant(t, opts);
            n++;
        } catch (e) { console.warn('contract backfill:', e.message); }
    }
    return n;
}

const decorate = (c, today = bkkDay(new Date())) => {
    const daysLeft = bkkDay(c.endDate) - today;
    let state = c.status;
    if (c.status === 'active') state = daysLeft < 0 ? 'expired' : daysLeft <= 30 ? 'expiring' : 'active';
    return { ...c, daysLeft, state };
};

async function listContracts(apartmentId, { state } = {}) {
    await backfill(apartmentId);
    await autoRenewDue(apartmentId).catch((e) => console.warn('auto renew:', e.message));
    const q = {};
    if (apartmentId) q.apartmentId = oid(apartmentId);
    const rows = await Contract.find(q)
        .populate({ path: 'tenant', select: 'prefix firstName lastName phone tenancyStatus' })
        .populate({ path: 'room', select: 'roomNumber floor price' })
        .sort({ endDate: 1 })
        .lean();
    const list = rows.map((c) => decorate(c));
    const counts = list.reduce((acc, c) => { acc[c.state] = (acc[c.state] || 0) + 1; acc.all++; return acc; }, { all: 0 });
    const filtered = !state || state === 'all' ? list
        : state === 'current' ? list.filter((c) => ['active', 'expiring', 'expired'].includes(c.state))
            : list.filter((c) => c.state === state);
    return { list: filtered, counts };
}

async function getContract(id) {
    const c = await Contract.findById(id)
        .populate({ path: 'tenant', select: 'prefix firstName lastName phone tenancyStatus deposit' })
        .populate({ path: 'room', select: 'roomNumber floor price' })
        .populate({ path: 'apartmentId', select: 'apartmentName addressLine tambon amphure province zipCode phones owner' })
        .populate({ path: 'renewedFrom', select: 'contractNumber startDate endDate monthlyRent' })
        .lean();
    return c ? decorate(c) : null;
}

/** ต่อสัญญา: ฉบับเดิม → renewed, สร้างฉบับใหม่ต่อจากวันสิ้นสุดเดิม */
async function renewContract(id, { months, monthlyRent, deposit, startDate, terms, remarks, by, auto = false } = {}) {
    const old = await Contract.findById(id).lean();
    if (!old) throw httpError(404, 'ไม่พบสัญญา');
    if (old.status !== 'active') throw httpError(409, 'ต่อสัญญาได้เฉพาะสัญญาที่ใช้งานอยู่');
    const tenant = await Tenant.findById(old.tenant).lean();
    if (!tenant || tenant.tenancyStatus === 'moved') throw httpError(409, 'ผู้เช่าย้ายออกแล้ว');

    const start = startDate ? new Date(startDate) : new Date(new Date(old.endDate).getTime() + DAY);
    const rent = monthlyRent === undefined || monthlyRent === null || monthlyRent === '' ? old.monthlyRent : Number(monthlyRent);
    if (!Number.isFinite(rent) || rent < 0) throw httpError(400, 'ค่าเช่าไม่ถูกต้อง');

    const created = await createForTenant(tenant, {
        room: old.room, apartmentId: old.apartmentId, startDate: start,
        months: months || old.durationMonths || 12, monthlyRent: rent,
        deposit: deposit ?? old.deposit, terms: terms ?? old.terms, remarks,
        nationalId: old.snapshot?.nationalId, address: old.snapshot?.address,
        renewedFrom: old._id, by, autoRenewed: auto,
    });
    await Contract.updateOne({ _id: old._id, status: 'active' }, { $set: { status: 'renewed', renewedTo: created._id } });
    if (!auto) await Tenant.updateOne({ _id: tenant._id }, { $set: { contractDuration: created.durationMonths } });

    // ค่าเช่าเปลี่ยน → ปรับค่าเช่าห้อง + ลงประวัติห้อง
    if (Number(rent) !== Number(old.monthlyRent)) {
        const room = await Room.findById(old.room).select('price apartmentId').lean();
        if (room && Number(room.price) !== Number(rent)) {
            await Room.updateOne({ _id: room._id }, { $set: { price: rent } });
            await require('./roomHistory').logRoomEvent({
                room: room._id, apartmentId: room.apartmentId, type: 'rent_change', field: 'rent',
                from: room.price, to: rent, tenant: tenant._id, tenantName: nameOf(tenant), by,
                note: `ต่อสัญญา ${created.contractNumber}`, at: start > new Date() ? new Date() : start,
            });
        }
    }
    return created;
}

async function endContract(id, { reason, at, by } = {}) {
    const c = await Contract.findById(id).lean();
    if (!c) throw httpError(404, 'ไม่พบสัญญา');
    if (c.status !== 'active') throw httpError(409, 'สัญญานี้ไม่ได้ใช้งานอยู่');
    const status = reason === '__cancel__' ? 'cancelled' : 'ended';
    return Contract.findByIdAndUpdate(id, {
        $set: { status, ended: { at: at ? new Date(at) : new Date(), reason: status === 'cancelled' ? 'ยกเลิก (สร้างผิด)' : (reason || '').slice(0, 300), by: oid(by) } },
    }, { new: true }).lean();
}

/** ผู้เช่าย้ายออก → ปิดสัญญาที่ใช้งานอยู่ */
async function endForTenant(tenantId, { at, by } = {}) {
    try {
        await Contract.updateMany({ tenant: oid(tenantId), status: 'active' },
            { $set: { status: 'ended', ended: { at: at ? new Date(at) : new Date(), reason: 'ผู้เช่าย้ายออก', by: oid(by) } } });
    } catch (e) {
        console.warn('end contract on move-out:', e.message);
    }
}

/**
 * ต่อสัญญาอัตโนมัติ: สัญญาที่เลยวันสิ้นสุดแล้ว ของหอที่ตั้ง "ต่ออัตโนมัติ" และผู้เช่ายังเช่าอยู่
 * ใช้ค่าเช่าปัจจุบันของห้อง ระยะตามที่หอตั้ง (หรือเท่าเดิม) ถ้าเลยมาหลายรอบ ต่อครั้งเดียวให้ครอบคลุมถึงวันนี้
 */
async function autoRenewDue(apartmentId) {
    const today = bkkDay(new Date());
    const q = { status: 'active', endDate: { $lt: new Date() } };
    if (apartmentId) q.apartmentId = oid(apartmentId);
    const due = (await Contract.find(q).lean()).filter((c) => bkkDay(c.endDate) < today);
    if (!due.length) return { renewed: 0 };
    const settingsCache = new Map();
    let renewed = 0;
    for (const c of due) {
        const key = String(c.apartmentId);
        if (!settingsCache.has(key)) settingsCache.set(key, await settingsOf(c.apartmentId));
        const st = settingsCache.get(key);
        if (!st.autoRenew) continue;
        const tenant = await Tenant.findById(c.tenant).select('tenancyStatus accountId firstName lastName prefix').lean();
        if (!tenant || tenant.tenancyStatus === 'moved') continue;
        const room = await Room.findById(c.room).select('price').lean();
        const base = st.renewMonths || c.durationMonths || 12;
        const start = new Date(new Date(c.endDate).getTime() + DAY);
        const k = cyclesToCover(start, base);
        try {
            const created = await renewContract(c._id, {
                auto: true, months: Math.min(120, base * k), monthlyRent: room?.price ?? c.monthlyRent,
                remarks: k > 1 ? `ต่ออัตโนมัติ (รวม ${k} รอบ รอบละ ${base} เดือน)` : 'ต่ออัตโนมัติ',
            });
            renewed++;
            await notifyRenewed(created, tenant).catch(() => {});
        } catch (e) {
            console.warn('auto renew contract:', c.contractNumber, e.message);
        }
    }
    return { renewed };
}

async function notifyRenewed(contract, tenant) {
    const { NotificationService } = require('../../frameworks/database/mongoDB/models/apartments/notifications');
    const apt = await mongoose.model('Apartment').findById(contract.apartmentId).select('owner').lean();
    const endText = new Date(contract.endDate).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
    const base = { type: 'contract_expiring', relatedData: { apartmentId: contract.apartmentId }, channels: ['inapp'], priority: 'medium' };
    if (apt?.owner) {
        await NotificationService.create({
            ...base,
            recipient: { userId: apt.owner, tenantId: contract.tenant, userType: 'Owner' },
            message: { title: `ต่อสัญญาห้อง ${contract.snapshot?.roomNumber || ''} อัตโนมัติแล้ว`, body: `${contract.snapshot?.tenantName || ''} · ${contract.contractNumber} ถึง ${endText} · ค่าเช่า ${Number(contract.monthlyRent || 0).toLocaleString('th-TH')} บาท`, actionUrl: '/setting/leaseAgreement' },
        });
    }
    if (tenant?.accountId) {
        await NotificationService.create({
            ...base,
            recipient: { userId: tenant.accountId, tenantId: tenant._id, userType: 'User' },
            message: { title: 'ต่อสัญญาเช่าอัตโนมัติแล้ว', body: `สัญญา ${contract.contractNumber} ใช้ได้ถึง ${endText}`, actionUrl: '/member' },
        });
    }
}

/** เตือนสัญญาใกล้หมด 30 / 7 วัน และวันที่หมด (ทั้งเจ้าของและผู้เช่า) */
const EXPIRY_MARKS = [30, 7, 0];
async function runContractReminders(now = new Date()) {
    const { NotificationService } = require('../../frameworks/database/mongoDB/models/apartments/notifications');
    const { claimOnce } = require('./telegramNotify');
    if ((now.getUTCHours() + 7) % 24 < 9) return { created: 0 };
    await autoRenewDue().catch((e) => console.error('auto renew:', e.message));
    const today = bkkDay(now);
    const soon = new Date(now.getTime() + 31 * DAY);
    const list = await Contract.find({ status: 'active', endDate: { $lte: soon } }).lean();
    let created = 0;
    const settingsCache = new Map();
    for (const c of list) {
        const d = bkkDay(c.endDate) - today;
        if (!EXPIRY_MARKS.includes(d)) continue;
        const sk = String(c.apartmentId);
        if (!settingsCache.has(sk)) settingsCache.set(sk, await settingsOf(c.apartmentId));
        const auto = settingsCache.get(sk).autoRenew;
        if (auto && d === 0) continue; // ต่ออัตโนมัติ: แจ้งอีกครั้งตอนต่อแล้ว
        if (!(await claimOnce(`contract:${c._id}:${d}`))) continue;
        const tenant = await Tenant.findById(c.tenant).select('accountId tenancyStatus').lean();
        if (!tenant || tenant.tenancyStatus === 'moved') continue;
        const apt = await mongoose.model('Apartment').findById(c.apartmentId).select('owner').lean();
        const endText = new Date(c.endDate).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
        const when = d === 0 ? 'หมดวันนี้' : auto ? `จะต่ออัตโนมัติในอีก ${d} วัน` : `จะหมดในอีก ${d} วัน`;
        const base = { type: 'contract_expiring', relatedData: { apartmentId: c.apartmentId }, channels: ['inapp'], priority: d <= 7 ? 'high' : 'medium' };
        try {
            if (apt?.owner) {
                await NotificationService.create({
                    ...base,
                    recipient: { userId: apt.owner, tenantId: c.tenant, userType: 'Owner' },
                    message: { title: `สัญญาห้อง ${c.snapshot?.roomNumber || ''} ${when}`, body: `${c.snapshot?.tenantName || ''} · สัญญา ${c.contractNumber} สิ้นสุด ${endText}`, actionUrl: '/setting/leaseAgreement' },
                });
                created++;
            }
            if (tenant.accountId) {
                await NotificationService.create({
                    ...base,
                    recipient: { userId: tenant.accountId, tenantId: tenant._id, userType: 'User' },
                    message: { title: `สัญญาเช่า${when}`, body: auto ? `สัญญา ${c.contractNumber} ครบกำหนด ${endText} และจะต่อให้อัตโนมัติ หากไม่ต้องการต่อกรุณาแจ้งเจ้าของหอ` : `สัญญา ${c.contractNumber} สิ้นสุด ${endText} หากต้องการต่อสัญญากรุณาติดต่อเจ้าของหอ`, actionUrl: '/member' },
                });
                created++;
            }
        } catch (e) {
            console.error('contract reminder:', e.message);
        }
    }
    return { created };
}

module.exports = { settingsOf, saveSettings, autoRenewDue, createForTenant, backfill, listContracts, getContract, renewContract, endContract, endForTenant, runContractReminders, endOf };
