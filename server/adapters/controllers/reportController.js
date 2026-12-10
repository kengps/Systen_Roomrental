/**
 * รายงานสรุป (หน้า ภาพรวม → สรุปรายรับ / Export)
 * GET /reports/summary?apartmentId=&from=YYYY-MM&to=YYYY-MM   (เดือนแบบ ค.ศ.)
 *  - months   : แยกตามรอบบิล — ยอดออกบิล / ค่าปรับ / เก็บได้ / ค้าง / จำนวนบิล
 *  - receipts : รายรับที่ยืนยันแล้ว แยกตามบัญชีที่รับเงิน × เดือนที่ยืนยัน + รวม
 *  - payments : รายการรับชำระทั้งหมดในช่วง (สำหรับ export)
 */
const mongoose = require('mongoose');
const { handleRequestError } = require('../../frameworks/webserver/utils/HOCHandelRequest');
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage');
const { Bill, Payment } = require('../../frameworks/database/mongoDB/models/bill/bill');
const Banks = require('../../frameworks/database/mongoDB/models/apartments/banks');
const { accountMatches } = require('../services/slipVerify');

const num = (v) => Number(v) || 0;
const TZ = 7 * 3600 * 1000;
const ymOf = (d) => { const t = new Date(new Date(d).getTime() + TZ); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`; };
const parseYM = (s) => { const m = /^(\d{4})-(\d{2})$/.exec(String(s || '')); return m ? { y: +m[1], m: +m[2] } : null; };
const monthsBetween = (a, b) => { const out = []; let y = a.y, m = a.m; while (y < b.y || (y === b.y && m <= b.m)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } if (out.length > 60) break; } return out; };
const CASH = { key: 'cash', label: 'เงินสด' };
const UNKNOWN = { key: 'unknown', label: 'ไม่ระบุบัญชี' };

exports.reportSummary = handleRequestError(async (c) => {
    const { apartmentId, from, to } = c.req.query();
    if (!mongoose.isValidObjectId(apartmentId)) return sendResponseHono(c, 400, 'apartmentId is required');
    const now = new Date();
    const defTo = parseYM(ymOf(now));
    const end = parseYM(to) || defTo;
    const start = parseYM(from) || (() => { let y = end.y, m = end.m - 5; while (m < 1) { m += 12; y--; } return { y, m }; })();
    if (start.y * 12 + start.m > end.y * 12 + end.m) return sendResponseHono(c, 400, 'ช่วงเดือนไม่ถูกต้อง');
    const months = monthsBetween(start, end);
    if (months.length > 36) return sendResponseHono(c, 400, 'เลือกได้สูงสุด 36 เดือน');
    const apt = new mongoose.Types.ObjectId(apartmentId);

    // ช่วงเวลา (เวลาไทย) สำหรับรายรับ
    const fromDate = new Date(Date.UTC(start.y, start.m - 1, 1) - TZ);
    const toDate = new Date(Date.UTC(end.y, end.m, 1) - TZ);

    const [bills, payments, banks] = await Promise.all([
        Bill.find({
            apartment: apt, status: { $ne: 'cancelled' },
            $or: months.map((k) => { const [y, m] = k.split('-').map(Number); return { 'billingPeriod.month': m, 'billingPeriod.year': { $in: [y, y + 543] } }; }),
        }).select('billingPeriod totalAmount penaltyAmount paidAmount status items tenant')
            .populate({ path: 'tenant', select: 'firstName lastName room', populate: { path: 'room', select: 'roomNumber floor' } })
            .lean(),
        Payment.find({
            apartment: apt, paymentStatus: { $in: ['completed', 'outstanding'] },
            $or: [{ confirmedAt: { $gte: fromDate, $lt: toDate } }, { confirmedAt: null, paymentDate: { $gte: fromDate, $lt: toDate } }],
        }).select('paymentId paymentDate confirmedAt confirmedAuto amount paidAmount paymentMethod receivedTo slipCheck tenant bill')
            .populate({ path: 'tenant', select: 'firstName lastName room', populate: { path: 'room', select: 'roomNumber' } })
            .populate({ path: 'bill', select: 'billNumber billingPeriod' })
            .lean(),
        Banks.find({ apartmentId: apt }).select('bankKey accountNumber accountName').lean(),
    ]);

    // ---- แยกตามรอบบิล ----
    const byMonth = new Map(months.map((k) => [k, { month: k, billed: 0, lateFee: 0, collected: 0, outstanding: 0, bills: 0, paidBills: 0 }]));
    for (const b of bills) {
        const y = b.billingPeriod.year > 2400 ? b.billingPeriod.year - 543 : b.billingPeriod.year;
        const r = byMonth.get(`${y}-${String(b.billingPeriod.month).padStart(2, '0')}`);
        if (!r) continue;
        const due = num(b.totalAmount) + num(b.penaltyAmount);
        r.billed += num(b.totalAmount);
        r.lateFee += num(b.penaltyAmount);
        r.collected += Math.min(num(b.paidAmount), due);
        r.outstanding += Math.max(0, due - num(b.paidAmount));
        r.bills += 1;
        if (b.status === 'paid') r.paidBills += 1;
    }

    // ---- การใช้น้ำ-ไฟ: เดือนล่าสุดในช่วง เทียบเดือนก่อน แยกห้อง ----
    const UTIL = { water: ['ค่าน้ำ', 'ค่าน้ำประปา'], electric: ['ค่าไฟฟ้า', 'ค่าไฟ'] };
    const usageOf = (b, kind) => {
        const it = (b.items || []).find((x) => UTIL[kind].includes(String(x.categoryName || '').trim()));
        if (!it || it.previousUnit == null || it.currentUnit == null) return null;
        return Number(it.currentUnit) - Number(it.previousUnit);
    };
    const monthOfBill = (b) => { const y = b.billingPeriod.year > 2400 ? b.billingPeriod.year - 543 : b.billingPeriod.year; return `${y}-${String(b.billingPeriod.month).padStart(2, '0')}`; };
    const lastM = months[months.length - 1];
    const prevM = months.length > 1 ? months[months.length - 2] : null;
    const roomUse = new Map(); // roomId → { room, tenant, cur:{water,electric}, prev:{...} }
    for (const b of bills) {
        const m = monthOfBill(b);
        if (m !== lastM && m !== prevM) continue;
        const room = b.tenant?.room;
        const key = String(room?._id || b.tenant?._id || b._id);
        if (!roomUse.has(key)) roomUse.set(key, { roomNumber: room?.roomNumber || '', floor: room?.floor, tenant: `${b.tenant?.firstName || ''} ${b.tenant?.lastName || ''}`.trim(), cur: {}, prev: {} });
        const slot = roomUse.get(key)[m === lastM ? 'cur' : 'prev'];
        for (const k of ['water', 'electric']) { const u = usageOf(b, k); if (u !== null) slot[k] = (slot[k] || 0) + u; }
    }
    const usage = [...roomUse.values()].map((r) => {
        const out = { roomNumber: r.roomNumber, floor: r.floor, tenant: r.tenant };
        for (const k of ['water', 'electric']) {
            const c = r.cur[k]; const p = r.prev[k];
            out[k] = { current: c ?? null, previous: p ?? null, diff: c != null && p != null ? c - p : null, pct: c != null && p ? Math.round(((c - p) / p) * 1000) / 10 : null };
        }
        return out;
    }).sort((a, b) => String(a.roomNumber).localeCompare(String(b.roomNumber), 'th', { numeric: true }));

    // ---- รายรับแยกบัญชี ----
    const accounts = new Map(banks.map((b) => [String(b._id), {
        key: String(b._id), bankKey: b.bankKey, accountNumber: b.accountNumber, accountName: b.accountName,
        label: `${String(b.bankKey || '').toUpperCase()} ${b.accountNumber || ''}`.trim(),
    }]));
    const accountOf = (p) => {
        if (p.receivedTo?.bankId && accounts.has(String(p.receivedTo.bankId))) return String(p.receivedTo.bankId);
        if (p.paymentMethod === 'cash') return CASH.key;
        const masked = p.slipCheck?.receiverAccount;
        if (masked) {
            const hits = banks.filter((b) => accountMatches(masked, b.accountNumber) === true);
            if (hits.length === 1) return String(hits[0]._id);
        }
        return UNKNOWN.key;
    };
    const receipts = new Map();
    const rows = [];
    for (const p of payments) {
        const amount = num(p.paidAmount) || num(p.amount);
        const ym = ymOf(p.confirmedAt || p.paymentDate);
        const acc = accountOf(p);
        if (!receipts.has(acc)) receipts.set(acc, { total: 0, count: 0, byMonth: {} });
        const r = receipts.get(acc);
        r.total += amount; r.count += 1;
        r.byMonth[ym] = (r.byMonth[ym] || 0) + amount;
        const bp = p.bill?.billingPeriod;
        rows.push({
            paymentId: p.paymentId, date: p.confirmedAt || p.paymentDate, amount,
            room: p.tenant?.room?.roomNumber || '', tenant: `${p.tenant?.firstName || ''} ${p.tenant?.lastName || ''}`.trim(),
            billNumber: p.bill?.billNumber || '', billPeriod: bp ? `${bp.month}/${bp.year}` : '',
            method: p.paymentMethod, account: acc, auto: !!p.confirmedAuto,
        });
    }
    const accountList = [
        ...[...accounts.values()],
        ...(receipts.has(CASH.key) ? [CASH] : []),
        ...(receipts.has(UNKNOWN.key) ? [UNKNOWN] : []),
    ].map((a) => ({ ...a, ...(receipts.get(a.key) || { total: 0, count: 0, byMonth: {} }) }));
    rows.sort((a, b) => new Date(a.date) - new Date(b.date));

    const monthRows = [...byMonth.values()];
    const sum = (k) => monthRows.reduce((s, r) => s + r[k], 0);
    return sendResponseHono(c, 200, 'ok', {
        range: { from: months[0], to: months[months.length - 1], months },
        months: monthRows,
        totals: { billed: sum('billed'), lateFee: sum('lateFee'), collected: sum('collected'), outstanding: sum('outstanding'), bills: sum('bills'), paidBills: sum('paidBills'), received: accountList.reduce((s, a) => s + a.total, 0) },
        accounts: accountList,
        payments: rows.slice(0, 5000),
        usage: { month: lastM, previousMonth: prevM, rooms: usage },
    });
});
