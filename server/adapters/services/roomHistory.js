/**
 * ประวัติห้องรายเดือน
 *  - logRoomEvent(): บันทึกเหตุการณ์ (ไม่ทำให้งานหลักล้มถ้าบันทึกไม่สำเร็จ)
 *  - getRoomHistory(): รวมบิล + เลขมิเตอร์รายรอบ + เหตุการณ์ + ข้อมูลที่กรอกย้อนหลัง เป็นแถวต่อเดือน
 * ตัวเลขของแต่ละเดือนอ่านจากเอกสารของเดือนนั้น (บิล/เลขมิเตอร์รอบนั้น) จึงไม่ถูกเปลี่ยนตามค่าเช่าปัจจุบัน
 */
const mongoose = require('mongoose');
const RoomHistory = require('../../frameworks/database/mongoDB/models/apartments/roomHistory');
const MeterReading = require('../../frameworks/database/mongoDB/models/apartments/meterReading');
const { Room } = require('../../frameworks/database/mongoDB/models/roomDetail');
const Tenant = require('../../frameworks/database/mongoDB/models/tenant');
const { Bill } = require('../../frameworks/database/mongoDB/models/bill/bill');

const oid = (v) => (v && mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : undefined);
const toBE = (y) => { const n = Number(y); return n && n < 2400 ? n + 543 : n; };
const keyOf = (month, year) => toBE(year) * 12 + (Number(month) - 1);
const fromKey = (k) => ({ month: (k % 12) + 1, year: Math.floor(k / 12) });
// เดือน/ปี พ.ศ. ตามเวลาไทยของวันที่
const periodOfDate = (d) => {
    const t = new Date(new Date(d).getTime() + 7 * 3600 * 1000);
    return { month: t.getUTCMonth() + 1, year: t.getUTCFullYear() + 543 };
};
const tenantNameOf = (t) => (t ? `${t.firstName || ''} ${t.lastName || ''}`.trim() : '');

async function logRoomEvent(evt) {
    try {
        if (!evt?.room || !mongoose.isValidObjectId(evt.room)) return null;
        let apartmentId = evt.apartmentId;
        if (!apartmentId) apartmentId = (await Room.findById(evt.room).select('apartmentId').lean())?.apartmentId;
        return await RoomHistory.create({
            ...evt,
            room: oid(evt.room),
            apartmentId: oid(apartmentId),
            tenant: oid(evt.tenant),
            by: oid(evt.by),
        });
    } catch (e) {
        console.warn('[roomHistory] log failed:', e.message);
        return null;
    }
}

async function logRoomEvents(list) {
    for (const e of list || []) await logRoomEvent(e);
}

/** ดึงค่าจากรายการในบิล */
const billFigures = (bill) => {
    const items = bill.items || [];
    const find = (names) => items.find((it) => names.includes(String(it.categoryName || '').trim()));
    const rentIt = find(['ค่าเช่าห้อง', 'ค่าเช่า']);
    const waterIt = find(['ค่าน้ำ', 'ค่าน้ำประปา']);
    const elecIt = find(['ค่าไฟฟ้า', 'ค่าไฟ']);
    const pair = (it) => (it && (it.previousUnit != null || it.currentUnit != null)
        ? { previous: it.previousUnit ?? null, current: it.currentUnit ?? null } : null);
    return {
        rent: rentIt ? Number(rentIt.amount ?? (rentIt.unitPrice || 0) * (rentIt.quantity || 1)) : null,
        water: pair(waterIt),
        electric: pair(elecIt),
    };
};

async function getRoomHistory(roomId) {
    const room = await Room.findById(roomId).lean();
    if (!room) return null;

    const events = await RoomHistory.find({ room: room._id }).sort({ at: 1, createdAt: 1 })
        .populate({ path: 'by', select: 'username' }).lean();
    const eventTenantIds = events.map((e) => e.tenant).filter(Boolean);
    const tenants = await Tenant.find({ $or: [{ room: room._id }, { _id: { $in: eventTenantIds } }] })
        .select('firstName lastName prefix moveInDate moveOutDate tenancyStatus room').lean();
    const tenantById = new Map(tenants.map((t) => [String(t._id), t]));
    const inRoom = tenants.filter((t) => String(t.room) === String(room._id));

    const [bills, readings] = await Promise.all([
        Bill.find({ tenant: { $in: inRoom.map((t) => t._id) }, status: { $ne: 'cancelled' } })
            .select('tenant billingPeriod items billNumber status totalAmount').lean(),
        MeterReading.find({ room: room._id }).lean(),
    ]);

    const rows = new Map();
    const row = (k) => {
        if (!rows.has(k)) {
            rows.set(k, {
                key: k, ...fromKey(k), tenants: [], rent: null, rentFrom: null,
                water: null, electric: null, corrections: [], events: [], bill: null, source: null,
            });
        }
        return rows.get(k);
    };
    const addTenant = (r, name) => { if (name && !r.tenants.includes(name)) r.tenants.push(name); };

    // 1) บิลของเดือน (หลักฐานหลัก)
    for (const b of bills) {
        if (!b.billingPeriod?.month) continue;
        const r = row(keyOf(b.billingPeriod.month, b.billingPeriod.year));
        const f = billFigures(b);
        addTenant(r, tenantNameOf(tenantById.get(String(b.tenant))));
        if (f.rent != null) r.rent = f.rent;
        if (f.water) r.water = f.water;
        if (f.electric) r.electric = f.electric;
        r.bill = { billNumber: b.billNumber, status: b.status, total: b.totalAmount };
        r.source = 'bill';
    }

    // 2) เลขมิเตอร์รายรอบ (ยังไม่ออกบิลก็มีได้)
    for (const m of readings) {
        const r = row(m.periodKey ?? keyOf(m.month, m.year));
        if (!r.water && m.water?.current != null) r.water = { previous: m.water.previous ?? null, current: m.water.current };
        if (!r.electric && m.electric?.current != null) r.electric = { previous: m.electric.previous ?? null, current: m.electric.current };
        if (!r.source) r.source = 'reading';
    }

    // 3) ช่วงที่ผู้เช่าอยู่ในห้อง (จากวันย้ายเข้า-ออก)
    const nowKey = keyOf(periodOfDate(new Date()).month, periodOfDate(new Date()).year);
    for (const t of inRoom) {
        if (!t.moveInDate) continue;
        const p0 = periodOfDate(t.moveInDate);
        const p1 = t.moveOutDate ? periodOfDate(t.moveOutDate) : null;
        const end = Math.min(p1 ? keyOf(p1.month, p1.year) : nowKey, nowKey);
        for (let k = Math.max(keyOf(p0.month, p0.year), end - 59); k <= end; k++) addTenant(row(k), tenantNameOf(t));
    }

    // 4) เหตุการณ์
    const log = [];
    for (const e of events) {
        const p = e.period?.month && e.period?.year ? { month: e.period.month, year: toBE(e.period.year) } : periodOfDate(e.at);
        const r = row(keyOf(p.month, p.year));
        const item = {
            _id: e._id, type: e.type, at: e.at, field: e.field, from: e.from, to: e.to, note: e.note,
            tenantName: e.tenantName || tenantNameOf(tenantById.get(String(e.tenant))),
            by: e.by?.username || null, month: p.month, year: p.year, data: e.data,
        };
        log.push(item);
        r.events.push(item);
        if (e.type === 'move_in' || e.type === 'move_out') addTenant(r, item.tenantName);
        if (e.type === 'rent_change') {
            if (r.rentFrom == null) r.rentFrom = e.from;
            r.rentTo = e.to;
            if (r.source !== 'bill') r.rent = e.to;
        }
        if (e.type === 'meter_correction' || e.type === 'rent_correction') r.corrections.push(item);
        if (e.type === 'meter_reading' && e.field && !r[e.field]) {
            r[e.field] = { previous: e.from ?? null, current: e.to ?? null };
        }
        if (e.type === 'manual' && e.data) {
            const d = e.data;
            if (d.tenantName) addTenant(r, d.tenantName);
            if (r.rent == null && d.rent != null && d.rent !== '') r.rent = Number(d.rent);
            for (const f of ['water', 'electric']) {
                if (!r[f] && d[f] && (d[f].previous != null || d[f].current != null)) r[f] = { previous: d[f].previous ?? null, current: d[f].current ?? null };
            }
            if (!r.source) r.source = 'manual';
        }
    }

    // เติมค่าเช่าเดือนที่ยังไม่มีบิล: ใช้ค่าที่รู้ล่าสุดก่อนหน้า (แสดงเป็นค่าโดยประมาณ)
    const keys = [...rows.keys()].sort((a, b) => a - b);
    let lastRent = null;
    for (const k of keys) {
        const r = rows.get(k);
        if (r.rent == null && r.rentTo != null) r.rent = r.rentTo;
        if (r.rent == null && lastRent != null && r.tenants.length) { r.rent = lastRent; r.rentEstimated = true; }
        // ค่าเช่าที่ใช้ต่อไปเดือนถัดไป: ค่าหลังเปลี่ยน (ถ้ามี) ไม่งั้นค่าของเดือนนี้
        if (r.rentTo != null) lastRent = r.rentTo;
        else if (r.rent != null && !r.rentEstimated) lastRent = r.rent;
        if (r.rentFrom != null && Number(r.rentFrom) === Number(r.rentTo)) { r.rentFrom = null; r.rentTo = null; }
    }

    return {
        room: { _id: room._id, roomNumber: room.roomNumber, floor: room.floor, price: room.price, status: room.status, apartmentId: room.apartmentId },
        months: keys.reverse().map((k) => rows.get(k)),
        events: log.reverse(),
        currentTenants: inRoom.filter((t) => t.tenancyStatus === 'renting').map(tenantNameOf),
    };
}

module.exports = { logRoomEvent, logRoomEvents, getRoomHistory, periodOfDate, tenantNameOf };
