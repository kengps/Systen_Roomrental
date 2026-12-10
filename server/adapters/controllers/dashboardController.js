/**
 * dashboardController — ข้อมูลสรุปสำหรับหน้า "ภาพรวม" ของแอดมิน
 * GET /api/dashboard/summary?apartmentId=...
 * (route ใส่ auth + adminCheck + scope แล้ว จึงมั่นใจได้ว่าผู้ใช้เข้าถึง apartment นี้ได้)
 */
const mongoose = require('mongoose');
const { handleRequestError } = require('../../frameworks/webserver/utils/HOCHandelRequest');
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage');
const { Room } = require('../../frameworks/database/mongoDB/models/roomDetail');
const Tenant = require('../../frameworks/database/mongoDB/models/tenant');
const { Bill, Payment } = require('../../frameworks/database/mongoDB/models/bill/bill');

const num = (v) => Number(v) || 0;

exports.dashboardSummary = handleRequestError(async (c) => {
    const { apartmentId } = c.req.query();
    if (!mongoose.isValidObjectId(apartmentId)) {
        return sendResponseHono(c, 400, 'apartmentId is required');
    }
    const apt = new mongoose.Types.ObjectId(apartmentId);

    // รอบบิลเดือนปัจจุบัน (ระบบเก็บปีได้ทั้ง ค.ศ. และ พ.ศ. จึงค้นทั้งสองแบบ)
    const now = new Date();
    const month = now.getMonth() + 1;
    const yearCE = now.getFullYear();
    const years = [yearCE, yearCE + 543];

    const [roomsTotal, occupiedRoomIds, monthBills, outstandingAgg, pendingCount, pendingList] = await Promise.all([
        Room.countDocuments({ apartmentId: apt }),
        Tenant.distinct('room', { apartmentId: apt, tenancyStatus: 'renting', room: { $ne: null } }),
        Bill.find({ apartment: apt, 'billingPeriod.month': month, 'billingPeriod.year': { $in: years } })
            .select('totalAmount penaltyAmount paidAmount status')
            .lean(),
        Bill.aggregate([
            { $match: { apartment: apt, status: { $nin: ['paid', 'cancelled'] } } },
            {
                $group: {
                    _id: null,
                    count: { $sum: 1 },
                    amount: {
                        $sum: {
                            $subtract: [
                                { $add: [{ $ifNull: ['$totalAmount', 0] }, { $ifNull: ['$penaltyAmount', 0] }] },
                                { $ifNull: ['$paidAmount', 0] },
                            ],
                        },
                    },
                },
            },
        ]),
        Payment.countDocuments({ apartment: apt, paymentStatus: 'waiting' }),
        Payment.find({ apartment: apt, paymentStatus: 'waiting' })
            .sort({ paymentDate: -1, createdAt: -1 })
            .limit(5)
            .select('paymentId paymentDate createdAt amount totalAmount tenant bill')
            .populate({ path: 'tenant', select: 'firstName lastName room', populate: { path: 'room', select: 'roomNumber' } })
            .lean(),
    ]);

    // เดือนก่อน (ไว้เทียบ %)
    const pm = month === 1 ? 12 : month - 1;
    const py = month === 1 ? yearCE - 1 : yearCE;
    const prevBills = await Bill.find({ apartment: apt, status: { $ne: 'cancelled' }, 'billingPeriod.month': pm, 'billingPeriod.year': { $in: [py, py + 543] } })
        .select('totalAmount penaltyAmount paidAmount').lean();
    const prevBilledAmount = prevBills.reduce((s, b) => s + num(b.totalAmount) + num(b.penaltyAmount), 0);
    const prevCollectedAmount = prevBills.reduce((s, b) => s + num(b.paidAmount), 0);

    const roomsOccupied = occupiedRoomIds.length;
    const billed = monthBills.filter((b) => b.status !== 'cancelled');
    const billedAmount = billed.reduce((s, b) => s + num(b.totalAmount) + num(b.penaltyAmount), 0);
    const collectedAmount = billed.reduce((s, b) => s + num(b.paidAmount), 0);

    return sendResponseHono(c, 200, 'dashboard summary', {
        period: { month, year: yearCE + 543 },
        rooms: { total: roomsTotal, occupied: roomsOccupied, vacant: Math.max(0, roomsTotal - roomsOccupied) },
        bills: {
            issued: billed.length,
            expected: roomsOccupied,
            billedAmount,
            collectedAmount,
            previous: prevBills.length ? { billedAmount: prevBilledAmount, collectedAmount: prevCollectedAmount, issued: prevBills.length } : null,
        },
        outstanding: {
            count: outstandingAgg[0]?.count || 0,
            amount: Math.max(0, outstandingAgg[0]?.amount || 0),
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
    });
});
