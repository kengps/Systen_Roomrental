/**
 * เลขมิเตอร์รายรอบ: ดึงรายการห้องพร้อมเลขเดิม และบันทึกเลขใหม่ที่นำเข้ามา
 */
const mongoose = require('mongoose');
const MeterReading = require('../../frameworks/database/mongoDB/models/apartments/meterReading');
const { Room } = require('../../frameworks/database/mongoDB/models/roomDetail');
const Tenant = require('../../frameworks/database/mongoDB/models/tenant');
const { periodKey } = require('./ratePeriods');

const httpError = (status, message) => Object.assign(new Error(message), { status });
const normRoom = (v) => String(v ?? '').trim().toUpperCase();

/** แปลงค่าจากไฟล์เป็นตัวเลข: ว่าง → null, ผิดรูป → NaN */
const toReading = (v) => {
    if (v === null || v === undefined || String(v).trim() === '') return null;
    const n = Number(String(v).replace(/,/g, '').trim());
    return Number.isFinite(n) ? n : NaN;
};

const lastUsage = (prev, kind, key) => {
    if (!prev || prev.key !== key - 1) return null;
    const cur = prev[kind];
    const before = prev[`${kind}Prev`];
    if (cur === null || cur === undefined || before === null || before === undefined) return null;
    const u = Number(cur) - Number(before);
    return u >= 0 ? u : null;
};

/**
 * ห้องทั้งหมดของหอ + เลขเดิม (เลขใหม่ของรอบก่อนหน้า หรือเลขล่าสุดของห้อง) + เลขที่บันทึกไว้แล้วของรอบนี้
 */
async function listForPeriod(apartmentId, period) {
    const key = periodKey(period);
    if (key == null) throw httpError(400, 'รอบบิลไม่ถูกต้อง');
    const aptId = new mongoose.Types.ObjectId(apartmentId);

    const rooms = await Room.find({ apartmentId: aptId }).select('roomNumber floor unitMeter').lean();
    const roomIds = rooms.map((r) => r._id);
    const [tenants, current, prevs] = await Promise.all([
        Tenant.find({ room: { $in: roomIds }, tenancyStatus: 'renting' }).select('room firstName lastName').lean(),
        MeterReading.find({ apartmentId: aptId, periodKey: key }).lean(),
        // เลขล่าสุดก่อนรอบนี้ของแต่ละห้อง
        MeterReading.aggregate([
            { $match: { apartmentId: aptId, periodKey: { $lt: key } } },
            { $sort: { periodKey: -1 } },
            { $group: { _id: '$room', water: { $first: '$water.current' }, electric: { $first: '$electric.current' }, waterPrev: { $first: '$water.previous' }, electricPrev: { $first: '$electric.previous' }, key: { $first: '$periodKey' } } },
        ]),
    ]);
    const tenantOf = new Map(tenants.map((t) => [String(t.room), `${t.firstName || ''} ${t.lastName || ''}`.trim()]));
    const curOf = new Map(current.map((r) => [String(r.room), r]));
    const prevOf = new Map(prevs.map((r) => [String(r._id), r]));

    return rooms
        .map((r) => {
            const id = String(r._id);
            const cur = curOf.get(id);
            const prev = prevOf.get(id);
            return {
                roomId: id,
                roomNumber: r.roomNumber,
                floor: r.floor,
                tenantName: tenantOf.get(id) || '',
                occupied: tenantOf.has(id),
                water: {
                    previous: cur?.water?.previous ?? prev?.water ?? r.unitMeter?.water ?? 0,
                    current: cur?.water?.current ?? null,
                    // หน่วยที่ใช้ของรอบก่อนหน้า (ถ้ารอบก่อนคือเดือนที่แล้วพอดี) — ไว้เทียบ %
                    lastUsage: lastUsage(prev, 'water', key),
                },
                electric: {
                    previous: cur?.electric?.previous ?? prev?.electric ?? r.unitMeter?.electric ?? 0,
                    current: cur?.electric?.current ?? null,
                    lastUsage: lastUsage(prev, 'electric', key),
                },
                saved: !!cur,
            };
        })
        .sort((a, b) => (a.floor ?? 0) - (b.floor ?? 0) || String(a.roomNumber).localeCompare(String(b.roomNumber), 'th', { numeric: true }));
}

/**
 * บันทึกเลขใหม่ของรอบ
 * rows: [{ roomNumber, water, electric, confirmLower? }]  (water/electric = เลขใหม่, ว่าง = ไม่เปลี่ยน)
 * ห้องที่เลขใหม่น้อยกว่าเลขเดิมต้องส่ง confirmLower: true (เช่น เปลี่ยนมิเตอร์ใหม่)
 */
async function saveForPeriod(apartmentId, period, rows, { source = 'excel', by = '' } = {}) {
    const key = periodKey(period);
    if (key == null) throw httpError(400, 'รอบบิลไม่ถูกต้อง');
    if (!Array.isArray(rows) || rows.length === 0) throw httpError(400, 'ไม่มีข้อมูลให้บันทึก');
    if (rows.length > 5000) throw httpError(400, 'ข้อมูลเกิน 5,000 แถว กรุณาแบ่งไฟล์');

    const list = await listForPeriod(apartmentId, period);
    const byRoom = new Map(list.map((r) => [normRoom(r.roomNumber), r]));
    const seen = new Set();
    const errors = [];
    const ops = [];
    const history = [];

    for (const row of rows) {
        const rn = normRoom(row?.roomNumber);
        if (!rn) continue;
        const room = byRoom.get(rn);
        if (!room) { errors.push({ roomNumber: row.roomNumber, reason: 'ไม่พบห้องนี้ในหอ' }); continue; }
        if (seen.has(rn)) { errors.push({ roomNumber: row.roomNumber, reason: 'ห้องซ้ำในไฟล์' }); continue; }
        seen.add(rn);

        const set = {};
        let bad = null;
        for (const kind of ['water', 'electric']) {
            const v = toReading(row[kind]);
            if (v === null) continue;
            if (Number.isNaN(v) || v < 0) { bad = `เลข${kind === 'water' ? 'น้ำ' : 'ไฟ'}ไม่ถูกต้อง`; break; }
            const prev = Number(room[kind].previous) || 0;
            if (v < prev && !row.confirmLower) { bad = `เลข${kind === 'water' ? 'น้ำ' : 'ไฟ'}ใหม่ (${v}) น้อยกว่าเลขเดิม (${prev})`; break; }
            set[`${kind}.previous`] = prev;
            set[`${kind}.current`] = v;
            const old = room[kind].current;
            if (old == null) {
                history.push({ room: room.roomId, apartmentId, type: 'meter_reading', field: kind, from: prev, to: v, tenantName: room.tenantName, period: { month: Number(period.month), year: Number(period.year) }, by, source });
            } else if (Number(old) !== v) {
                history.push({ room: room.roomId, apartmentId, type: 'meter_correction', field: kind, from: Number(old), to: v, tenantName: room.tenantName, period: { month: Number(period.month), year: Number(period.year) }, by, source, note: 'แก้เลขมิเตอร์ของรอบ' });
            }
        }
        if (bad) { errors.push({ roomNumber: row.roomNumber, reason: bad }); continue; }
        if (!Object.keys(set).length) continue;

        ops.push({
            updateOne: {
                filter: { room: new mongoose.Types.ObjectId(room.roomId), periodKey: key },
                update: {
                    $set: { ...set, roomNumber: room.roomNumber, source, updatedBy: String(by || '') },
                    $setOnInsert: { apartmentId: new mongoose.Types.ObjectId(apartmentId), month: Number(period.month), year: Number(period.year), createdBy: String(by || '') },
                },
                upsert: true,
            },
        });
    }

    if (ops.length) await MeterReading.bulkWrite(ops, { ordered: false });
    if (history.length) {
        const ok = new Set(ops.map((o) => String(o.updateOne.filter.room)));
        await require('./roomHistory').logRoomEvents(history.filter((h) => ok.has(String(h.room))));
    }
    return { saved: ops.length, errors };
}

/** เลขของรอบนี้ แยกตามห้อง (ใช้เติมหน้าออกบิล) */
async function readingsByRoom(apartmentId, period) {
    const key = periodKey(period);
    if (key == null || !apartmentId) return new Map();
    const rows = await MeterReading.find({ apartmentId: new mongoose.Types.ObjectId(apartmentId), periodKey: key }).lean();
    return new Map(rows.map((r) => [String(r.room), r]));
}

module.exports = { listForPeriod, saveForPeriod, readingsByRoom, toReading };
