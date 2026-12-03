/**
 * ดึงบิลกลับ → แก้ไข → ส่งใหม่
 *
 *  POST /api/bills/:billId/recall   { reason }            ดึงกลับ (ผู้เช่าจะเห็นว่า "กำลังแก้ไข" และจ่ายไม่ได้)
 *  PUT  /api/bills/:billId          { items, dueDate, notes } แก้ไข (ได้เฉพาะบิลที่ถูกดึงกลับ)
 *  POST /api/bills/:billId/resend   { }                   ส่งฉบับแก้ไขให้ผู้เช่า (revision + 1)
 *
 * route ใส่ auth + adminCheck + ownsDoc(Bill) แล้ว
 * หมายเหตุ: ใช้ findOneAndUpdate เสมอ ห้ามใช้ bill.save() เพราะ pre('save') ของ Bill คำนวณ status ใหม่ทับ
 */
const mongoose = require('mongoose');
const { handleRequestError } = require('../../frameworks/webserver/utils/HOCHandelRequest');
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage');
const { Bill, Payment, BillCategory } = require('../../frameworks/database/mongoDB/models/bill/bill');
const Tenant = require('../../frameworks/database/mongoDB/models/tenant');
const { NotificationService } = require('../../frameworks/database/mongoDB/models/apartments/notifications');
const { SubmitLogs } = require('../repositories/logactions/logactionsRepository');
const { canRecall, canCancel, normalizeItems, computeTotal, snapshotOf, RECALLABLE_STATUSES, CANCELLABLE_STATUSES } = require('../services/billRevision');
const { lateFeeForBill } = require('../services/lateFee');

const THAI_MONTHS = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const periodText = (bill) => `${THAI_MONTHS[bill?.billingPeriod?.month] || ''}/${bill?.billingPeriod?.year || ''}`;
const baht = (n) => (Number(n) || 0).toLocaleString('th-TH');

const readJson = async (c) => {
    try { return await c.req.json(); } catch { return {}; }
};

// แจ้งเตือนผู้เช่า (ถ้าแจ้งไม่สำเร็จ ไม่ทำให้การดึงกลับ/ส่งใหม่ล้ม)
const notifyTenant = async (bill, type, title, body) => {
    try {
        const tenant = await Tenant.findById(bill.tenant).select('accountId').lean();
        if (!tenant?.accountId) return;
        await NotificationService.create({
            type,
            recipient: { userId: tenant.accountId, tenantId: tenant._id, userType: 'User' },
            relatedData: { bill: bill._id, billId: bill.billId, apartmentId: bill.apartment, amount: bill.totalAmount },
            message: { title, body, actionUrl: `/member/listbills/bills/${bill.billId}` },
            channels: ['inapp'],
            priority: 'high',
        });
    } catch (err) {
        console.warn(`notify ${type} failed:`, err?.message || err);
    }
};

const log = (action, actor, details) =>
    SubmitLogs({ ipAddress: '', action, actor, details }).catch(() => {});

/* ------------------------------------------------------------------ */
/* ดึงกลับ                                                             */
/* ------------------------------------------------------------------ */
exports.recallBill = handleRequestError(async (c) => {
    const { billId } = c.req.param();
    const { reason } = await readJson(c);
    const me = c.get('user');

    const bill = await Bill.findById(billId).lean();
    const hasWaitingSlip = bill ? !!(await Payment.exists({ bill: bill._id, paymentStatus: 'waiting' })) : false;
    const check = canRecall(bill, hasWaitingSlip);
    if (!check.ok) return sendResponseHono(c, bill ? 409 : 404, check.reason);

    const cleanReason = String(reason || '').trim().slice(0, 300);
    const now = new Date();

    // เงื่อนไขซ้ำใน query → ถ้าผู้เช่าจ่ายเงินเข้ามาพร้อมกัน การดึงกลับจะไม่สำเร็จ (ไม่ทับข้อมูลการจ่าย)
    const updated = await Bill.findOneAndUpdate(
        { _id: bill._id, status: { $in: RECALLABLE_STATUSES }, $or: [{ paidAmount: 0 }, { paidAmount: null }] },
        {
            $set: { status: 'recalled', recall: { at: now, by: String(me?.id || ''), reason: cleanReason }, updatedBy: String(me?.id || '') },
            $push: { revisions: snapshotOf(bill, { recalledBy: String(me?.id || ''), reason: cleanReason, at: now }) },
        },
        { new: true }
    ).lean();

    if (!updated) return sendResponseHono(c, 409, 'สถานะบิลเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่');

    await notifyTenant(updated, 'bill_recalled', 'บิลถูกดึงกลับเพื่อแก้ไข',
        `บิลเดือน ${periodText(updated)} ถูกดึงกลับเพื่อแก้ไข กรุณารอบิลฉบับใหม่ก่อนชำระ`);
    await log('recallBill', me?.id, { billId: updated.billId, reason: cleanReason });

    return sendResponseHono(c, 200, 'ดึงบิลกลับแล้ว', updated);
});

/* ------------------------------------------------------------------ */
/* แก้ไข (เฉพาะบิลที่ถูกดึงกลับ)                                         */
/* ------------------------------------------------------------------ */
exports.updateRecalledBill = handleRequestError(async (c) => {
    const { billId } = c.req.param();
    const body = await readJson(c);
    const me = c.get('user');

    const bill = await Bill.findById(billId).lean();
    if (!bill) return sendResponseHono(c, 404, 'ไม่พบบิล');
    if (String(bill.status).trim() !== 'recalled') {
        return sendResponseHono(c, 409, 'ต้องดึงบิลกลับก่อนจึงจะแก้ไขได้');
    }

    const { items, errors } = normalizeItems(body.items, bill.items);
    if (errors.length) return sendResponseHono(c, 400, errors.join(' / '));

    const total = computeTotal(items);
    if (total < 0) return sendResponseHono(c, 400, 'ยอดรวมติดลบ กรุณาตรวจสอบส่วนลด');

    // รายการใหม่: หา/สร้างหมวดค่าใช้จ่ายตามชื่อ (Bill.items.category เป็น required)
    const Apartment = mongoose.model('Apartment');
    const apt = await Apartment.findById(bill.apartment).select('owner').lean();
    for (const it of items) {
        if (!it.itemId) it.itemId = new mongoose.Types.ObjectId().toString();
        if (it.category) continue;
        let cat = await BillCategory.findOne({ owner: apt?.owner, categoryName: it.categoryName }).select('_id').lean();
        if (!cat) {
            cat = await BillCategory.create({
                owner: apt?.owner,
                tenantId: bill.tenant,
                categoryName: it.categoryName,
                categoryGroup: it.amount < 0 ? 'discount' : 'other',
                categoryCode: `CUSTOM_${Date.now().toString(36)}`,
                description: `${it.categoryName} - เพิ่มตอนแก้ไขบิล`,
                isActive: true,
            });
        }
        it.category = cat._id;
    }

    const $set = { items, totalAmount: total, updatedBy: String(me?.id || '') };
    if (body.dueDate) {
        const due = new Date(body.dueDate);
        if (Number.isNaN(due.getTime())) return sendResponseHono(c, 400, 'วันครบกำหนดไม่ถูกต้อง');
        $set.dueDate = due;
    }
    if (body.notes !== undefined) $set.notes = String(body.notes || '').trim().slice(0, 500);

    const updated = await Bill.findOneAndUpdate({ _id: bill._id, status: 'recalled' }, { $set }, { new: true }).lean();
    if (!updated) return sendResponseHono(c, 409, 'สถานะบิลเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่');

    await log('updateRecalledBill', me?.id, { billId: updated.billId, totalAmount: total });
    return sendResponseHono(c, 200, 'บันทึกการแก้ไขแล้ว', updated);
});

/* ------------------------------------------------------------------ */
/* ส่งใหม่                                                              */
/* ------------------------------------------------------------------ */
exports.resendBill = handleRequestError(async (c) => {
    const { billId } = c.req.param();
    const me = c.get('user');

    const bill = await Bill.findById(billId).lean();
    if (!bill) return sendResponseHono(c, 404, 'ไม่พบบิล');
    if (String(bill.status).trim() !== 'recalled') return sendResponseHono(c, 409, 'บิลนี้ไม่ได้อยู่ระหว่างแก้ไข');
    if (!Array.isArray(bill.items) || bill.items.length === 0) return sendResponseHono(c, 400, 'บิลไม่มีรายการค่าใช้จ่าย');

    const now = new Date();
    const status = bill.dueDate && new Date(bill.dueDate) < now ? 'overdue' : 'pending';

    const updated = await Bill.findOneAndUpdate(
        { _id: bill._id, status: 'recalled' },
        { $set: { status, resentAt: now, updatedBy: String(me?.id || '') }, $inc: { revision: 1 }, $unset: { recall: '' } },
        { new: true }
    ).lean();
    if (!updated) return sendResponseHono(c, 409, 'สถานะบิลเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่');

    const prev = (updated.revisions || [])[updated.revisions.length - 1];
    const changeText = prev && prev.totalAmount !== updated.totalAmount
        ? ` ยอดใหม่ ${baht(updated.totalAmount)} บาท (เดิม ${baht(prev.totalAmount)} บาท)`
        : ` ยอด ${baht(updated.totalAmount)} บาท`;
    await notifyTenant(updated, 'bill_revised', 'ได้รับบิลฉบับแก้ไข',
        `บิลเดือน ${periodText(updated)} ได้รับการแก้ไขแล้ว${changeText}`);
    await log('resendBill', me?.id, { billId: updated.billId, revision: updated.revision });

    return sendResponseHono(c, 200, 'ส่งบิลฉบับแก้ไขแล้ว', updated);
});

/* ------------------------------------------------------------------ */
/* ยกเลิกบิล  POST /api/bills/:billId/cancel  { reason }                */
/* ใช้กับผู้เช่าที่ย้ายออกโดยไม่จ่าย / ออกบิลผิด — บิลไม่ค้างในระบบอีก   */
/* ยอดที่ยังไม่ได้รับเก็บไว้ใน cancel.writtenOff (หนี้สูญ) เพื่อดูย้อนหลัง  */
/* ------------------------------------------------------------------ */
exports.cancelBill = handleRequestError(async (c) => {
    const { billId } = c.req.param();
    const { reason } = await readJson(c);
    const me = c.get('user');

    const bill = await Bill.findById(billId).lean();
    const hasWaitingSlip = bill ? !!(await Payment.exists({ bill: bill._id, paymentStatus: 'waiting' })) : false;
    const cleanReason = String(reason || '').trim().slice(0, 300);
    const check = canCancel(bill, hasWaitingSlip, cleanReason);
    if (!check.ok) return sendResponseHono(c, bill ? 409 : 404, check.reason);

    const Apartment = mongoose.model('Apartment');
    const apt = await Apartment.findById(bill.apartment).select('billingSettings').lean();
    const fee = lateFeeForBill(bill, apt?.billingSettings, new Date());
    const writtenOff = Math.max(0, (Number(bill.totalAmount) || 0) + fee.amount - (Number(bill.paidAmount) || 0));
    const now = new Date();

    // เงื่อนไขสถานะซ้ำใน query → ถ้าผู้เช่าส่งสลิปเข้ามาพร้อมกัน การยกเลิกจะไม่สำเร็จ
    const updated = await Bill.findOneAndUpdate(
        { _id: bill._id, status: { $in: CANCELLABLE_STATUSES } },
        {
            $set: {
                status: 'cancelled',
                cancel: { at: now, by: String(me?.id || ''), reason: cleanReason, writtenOff },
                updatedBy: String(me?.id || ''),
            },
        },
        { new: true }
    ).lean();
    if (!updated) return sendResponseHono(c, 409, 'สถานะบิลเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่');

    await notifyTenant(updated, 'bill_cancelled', 'บิลถูกยกเลิก',
        `บิลเดือน ${periodText(updated)} ถูกยกเลิกโดยเจ้าของหอ${cleanReason ? ` (${cleanReason})` : ''}`);
    await log('cancelBill', me?.id, { billId: updated.billId, reason: cleanReason, writtenOff });

    return sendResponseHono(c, 200, 'ยกเลิกบิลแล้ว', updated);
});
