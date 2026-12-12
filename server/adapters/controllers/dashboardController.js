/**
 * dashboardController — ข้อมูลสรุปสำหรับหน้า "ภาพรวม" ของแอดมิน
 * GET /api/dashboard/summary?apartmentId=...&month=12&year=2026   (month/year ไม่ใส่ = เดือนปัจจุบัน; year รับทั้ง ค.ศ./พ.ศ.)
 * (route ใส่ auth + adminCheck + scope แล้ว จึงมั่นใจได้ว่าผู้ใช้เข้าถึง apartment นี้ได้)
 *
 * รูปแบบผลลัพธ์ตรงกับหน้า Dashboard.jsx:
 *   period, rooms, bills, outstanding, pendingSlips, sparklines,
 *   trendLabels/trendBilled/trendCollected/trendUnpaid (6 เดือนล่าสุดถึงรอบที่เลือก),
 *   revenueBreakdown, floors, overdueBills, maintenance
 */
const mongoose = require('mongoose');
const { handleRequestError } = require('../../frameworks/webserver/utils/HOCHandelRequest');
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage');
const { Room } = require('../../frameworks/database/mongoDB/models/roomDetail');
const Tenant = require('../../frameworks/database/mongoDB/models/tenant');
const { Bill, Payment } = require('../../frameworks/database/mongoDB/models/bill/bill');
const RepairRequest = require('../../frameworks/database/mongoDB/models/apartments/repairRequest');

const num = (v) => Number(v) || 0;
const TH_SHORT = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const UNPAID = ['pending', 'waiting', 'outstanding', 'outstanding ', 'partial', 'overdue', 'unpaid', 'rejected'];
const REPAIR_OPEN = { open: 'รอรับเรื่อง', accepted: 'รับเรื่องแล้ว', in_progress: 'กำลังซ่อม' };
const BREAKDOWN = [
    { label: 'ค่าเช่าห้อง', color: '#4F46E5', test: /เช่า/ },
    { label: 'ค่าไฟฟ้า', color: '#0284C7', test: /ไฟ/ },
    { label: 'ค่าน้ำประปา', color: '#10B981', test: /น้ำ/ },
    { label: 'บริการเสริม / อื่น ๆ', color: '#F59E0B', test: null },
];

// ปีในบิลมีทั้ง ค.ศ. และ พ.ศ. → ค.ศ.
const toCE = (y) => (num(y) > 2400 ? num(y) - 543 : num(y));
const ym = (y, m) => toCE(y) * 12 + (num(m) - 1);
const fromYm = (k) => ({ year: Math.floor(k / 12), month: (k % 12) + 1 });
const due = (b) => num(b.totalAmount) + num(b.penaltyAmount);

exports.dashboardSummary = handleRequestError(async (c) => {
    const { apartmentId, month: qMonth, year: qYear } = c.req.query();
    if (!mongoose.isValidObjectId(apartmentId)) {
        return sendResponseHono(c, 400, 'apartmentId is required');
    }
    const apt = new mongoose.Types.ObjectId(apartmentId);

    const now = new Date();
    const nowKey = ym(now.getFullYear(), now.getMonth() + 1);
    let key = nowKey;
    if (qMonth && qYear && num(qMonth) >= 1 && num(qMonth) <= 12) key = Math.min(ym(qYear, qMonth), nowKey);
    const { month, year: yearCE } = fromYm(key);
    const firstKey = key - 5; // 6 เดือนล่าสุด
    const monthKeys = Array.from({ length: 6 }, (_, i) => firstKey + i);
    const yearsInRange = [...new Set(monthKeys.map((k) => fromYm(k).year))].flatMap((y) => [y, y + 543]);

    const [rooms, occupiedRoomIds, rangeBills, unpaidBills, pendingCount, pendingList, payments, repairs] = await Promise.all([
        Room.find({ apartmentId: apt }).select('_id floor').lean(),
        Tenant.distinct('room', { apartmentId: apt, tenancyStatus: 'renting', room: { $ne: null } }),
        Bill.find({ apartment: apt, status: { $ne: 'cancelled' }, 'billingPeriod.year': { $in: yearsInRange } })
            .select('billingPeriod totalAmount penaltyAmount paidAmount status items.categoryName items.amount')
            .lean(),
        Bill.find({ apartment: apt, status: { $in: UNPAID } })
            .select('totalAmount penaltyAmount paidAmount dueDate roomNumber tenant')
            .populate({ path: 'tenant', select: 'firstName lastName room', populate: { path: 'room', select: 'roomNumber' } })
            .lean(),
        Payment.countDocuments({ apartment: apt, paymentStatus: 'waiting' }),
        Payment.find({ apartment: apt, paymentStatus: 'waiting' })
            .sort({ paymentDate: -1, createdAt: -1 })
            .limit(5)
            .select('paymentId paymentDate createdAt amount totalAmount tenant bill')
            .populate({ path: 'tenant', select: 'firstName lastName room', populate: { path: 'room', select: 'roomNumber' } })
            .lean(),
        Payment.find({ apartment: apt, paymentDate: { $gte: new Date(Date.UTC(fromYm(firstKey).year, fromYm(firstKey).month - 1, 1) - 7 * 3600e3) } })
            .select('paymentDate')
            .lean(),
        RepairRequest.find({ apartmentId: apt, status: { $in: Object.keys(REPAIR_OPEN) } })
            .sort({ urgency: -1, createdAt: -1 })
            .limit(6)
            .select('number roomNumber title status urgency')
            .lean(),
    ]);

    // ---- ห้อง / ชั้น ----
    const occupiedSet = new Set(occupiedRoomIds.map(String));
    const roomsTotal = rooms.length;
    const roomsOccupied = rooms.filter((r) => occupiedSet.has(String(r._id))).length;
    const floorMap = new Map();
    for (const r of rooms) {
        const f = num(r.floor) || 1;
        const e = floorMap.get(f) || { floor: f, occupied: 0, vacant: 0, total: 0 };
        e.total += 1;
        if (occupiedSet.has(String(r._id))) e.occupied += 1; else e.vacant += 1;
        floorMap.set(f, e);
    }
    const floors = [...floorMap.values()].sort((a, b) => a.floor - b.floor);

    // ---- บิลแยกตามเดือน ----
    const byMonth = new Map(monthKeys.map((k) => [k, { billed: 0, collected: 0, count: 0, bills: [] }]));
    for (const b of rangeBills) {
        const k = ym(b.billingPeriod?.year, b.billingPeriod?.month);
        const e = byMonth.get(k);
        if (!e) continue;
        e.billed += due(b);
        e.collected += Math.min(num(b.paidAmount), due(b));
        e.count += 1;
        e.bills.push(b);
    }
    const cur = byMonth.get(key);
    const prev = byMonth.get(key - 1);

    // ---- สลิปต่อเดือน (ตามวันที่ชำระ เวลาไทย) ----
    const slipsByMonth = new Map(monthKeys.map((k) => [k, 0]));
    for (const p of payments) {
        const d = new Date(new Date(p.paymentDate).getTime() + 7 * 3600e3);
        const k = ym(d.getUTCFullYear(), d.getUTCMonth() + 1);
        if (slipsByMonth.has(k)) slipsByMonth.set(k, slipsByMonth.get(k) + 1);
    }

    const series = monthKeys.map((k) => byMonth.get(k));
    const trendBilled = series.map((e) => Math.round(e.billed));
    const trendCollected = series.map((e) => Math.round(e.collected));
    const trendUnpaid = series.map((e) => Math.max(0, Math.round(e.billed - e.collected)));
    const trendLabels = monthKeys.map((k) => {
        const p = fromYm(k);
        return `${TH_SHORT[p.month]} ${String(p.year + 543).slice(-2)}`;
    });

    // ---- สัดส่วนรายรับของรอบที่เลือก (จากรายการในบิล) ----
    const sums = BREAKDOWN.map(() => 0);
    for (const b of cur.bills) {
        for (const it of b.items || []) {
            const name = String(it.categoryName || '');
            const idx = BREAKDOWN.findIndex((g) => g.test && g.test.test(name));
            sums[idx === -1 ? BREAKDOWN.length - 1 : idx] += num(it.amount);
        }
    }
    const revenueBreakdown = {
        labels: BREAKDOWN.map((g) => g.label),
        values: sums.map((v) => Math.max(0, Math.round(v))),
        colors: BREAKDOWN.map((g) => g.color),
    };

    // ---- ค้างชำระ ----
    const remainingOf = (b) => Math.max(0, due(b) - num(b.paidAmount));
    const unpaid = unpaidBills.filter((b) => remainingOf(b) > 0);
    const DAY = 86400e3;
    const overdueBills = unpaid
        .filter((b) => b.dueDate && new Date(b.dueDate).getTime() < now.getTime())
        .map((b) => ({
            id: String(b._id),
            room: b.roomNumber || b.tenant?.room?.roomNumber || '-',
            tenant: [b.tenant?.firstName, b.tenant?.lastName].filter(Boolean).join(' ') || '-',
            amount: remainingOf(b),
            daysLate: Math.max(1, Math.floor((now.getTime() - new Date(b.dueDate).getTime()) / DAY)),
        }))
        .sort((a, b) => b.daysLate - a.daysLate)
        .slice(0, 10);

    return sendResponseHono(c, 200, 'dashboard summary', {
        period: { month, year: yearCE + 543, key: `${yearCE}-${String(month).padStart(2, '0')}` },
        rooms: { total: roomsTotal, occupied: roomsOccupied, vacant: Math.max(0, roomsTotal - roomsOccupied) },
        bills: {
            issued: cur.count,
            expected: roomsOccupied,
            billedAmount: Math.round(cur.billed),
            collectedAmount: Math.round(cur.collected),
            previous: prev && prev.count ? { billedAmount: Math.round(prev.billed), collectedAmount: Math.round(prev.collected), issued: prev.count } : null,
        },
        outstanding: {
            count: unpaid.length,
            amount: Math.round(unpaid.reduce((s, b) => s + remainingOf(b), 0)),
        },
        pendingSlips: {
            count: pendingCount,
            items: pendingList.map((p) => ({
                paymentId: p.paymentId,
                billId: p.bill,
                amount: num(p.totalAmount) || num(p.amount),
                date: p.paymentDate || p.createdAt,
                tenantName: [p.tenant?.firstName, p.tenant?.lastName].filter(Boolean).join(' '),
                roomNumber: p.tenant?.room?.roomNumber || '',
            })),
        },
        // กราฟเส้นเล็กในการ์ด (6 เดือน): อัตราเข้าพัก ≈ ห้องที่ออกบิล / ห้องทั้งหมด
        sparklines: {
            occupancy: series.map((e) => (roomsTotal ? Math.round((e.count / roomsTotal) * 100) : 0)),
            outstanding: trendUnpaid,
            slips: monthKeys.map((k) => slipsByMonth.get(k)),
            collected: trendCollected,
        },
        trendLabels,
        trendBilled,
        trendCollected,
        trendUnpaid,
        revenueBreakdown,
        floors,
        overdueBills,
        maintenance: repairs.map((r) => ({
            id: String(r._id),
            room: r.roomNumber || '-',
            title: r.title,
            status: REPAIR_OPEN[r.status] || r.status,
            urgent: r.urgency === 'urgent',
        })),
    });
});
