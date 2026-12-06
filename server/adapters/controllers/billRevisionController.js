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
const { lateFeeForBill, naturalLateFee, validateLateFeeAdjust, LIVE_STATUSES } = require('../services/lateFee');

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

// แก้บิล: เก็บประวัติห้องว่าเลขมิเตอร์/ค่าเช่าถูกแก้จากเท่าไรเป็นเท่าไร
const logBillCorrections = async (before, after, by) => {
    try {
        const { logRoomEvents, tenantNameOf } = require('../services/roomHistory');
        const tenant = await Tenant.findById(before.tenant).select('room firstName lastName').lean();
        if (!tenant?.room) return;
        const pick = (bill, names) => (bill.items || []).find((it) => names.includes(String(it.categoryName || '').trim()));
        const period = { month: before.billingPeriod?.month, year: before.billingPeriod?.year };
        const base = { room: tenant.room, apartmentId: before.apartment, tenant: tenant._id, tenantName: tenantNameOf(tenant), period, by, source: 'bill_edit', note: `แก้ไขบิล ${before.billNumber || before.billId || ''}`.trim() };
        const evts = [];
        for (const [field, names] of [['water', ['ค่าน้ำ', 'ค่าน้ำประปา']], ['electric', ['ค่าไฟฟ้า', 'ค่าไฟ']]]) {
            const a = pick(before, names); const b = pick(after, names);
            if (!a || !b) continue;
            for (const k of ['previousUnit', 'currentUnit']) {
                if (a[k] != null && b[k] != null && Number(a[k]) !== Number(b[k])) {
                    evts.push({ ...base, type: 'meter_correction', field, from: Number(a[k]), to: Number(b[k]), note: `${base.note} (${k === 'previousUnit' ? 'เลขเดิม' : 'เลขใหม่'})` });
                }
            }
        }
        const ra = pick(before, ['ค่าเช่าห้อง', 'ค่าเช่า']); const rb = pick(after, ['ค่าเช่าห้อง', 'ค่าเช่า']);
        if (ra && rb && Number(ra.amount) !== Number(rb.amount)) evts.push({ ...base, type: 'rent_correction', field: 'rent', from: Number(ra.amount), to: Number(rb.amount) });
        await logRoomEvents(evts);
    } catch (e) {
        console.warn('room history (bill edit) failed:', e.message);
    }
};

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
    // แก้บิลผ่านระบบ → เซ็นใหม่
    await require('../services/billIntegrity').signBill(updated._id).catch(() => {});

    await log('updateRecalledBill', me?.id, { billId: updated.billId, totalAmount: total });
    await logBillCorrections(bill, updated, me?.id);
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

    // ค่าซ่อมที่อยู่ในบิลนี้ → กลับไปรอเข้าบิลใหม่
    await require('./repairController').releaseRepairsFromBill(updated._id);

    await notifyTenant(updated, 'bill_cancelled', 'บิลถูกยกเลิก',
        `บิลเดือน ${periodText(updated)} ถูกยกเลิกโดยเจ้าของหอ${cleanReason ? ` (${cleanReason})` : ''}`);
    await log('cancelBill', me?.id, { billId: updated.billId, reason: cleanReason, writtenOff });

    return sendResponseHono(c, 200, 'ยกเลิกบิลแล้ว', updated);
});

/* ------------------------------------------------------------------ */
/* แก้ค่าปรับ  PATCH /api/bills/:billId/late-fee  { amount, reason }      */
/* ลดหรือยกเว้นได้ (0 ถึงค่าปรับตามเงื่อนไข) ต้องระบุเหตุผล               */
/* หลังแก้ ค่าปรับของบิลนี้คงที่ ไม่นับเพิ่มอีก                             */
/* ------------------------------------------------------------------ */
exports.adjustLateFee = handleRequestError(async (c) => {
    const { billId } = c.req.param();
    const { amount, reason } = await readJson(c);
    const me = c.get('user');

    const bill = await Bill.findById(billId).lean();
    if (!bill) return sendResponseHono(c, 404, 'ไม่พบบิล');
    const Apartment = mongoose.model('Apartment');
    const apt = await Apartment.findById(bill.apartment).select('billingSettings').lean();
    const now = new Date();
    const max = naturalLateFee(bill, apt?.billingSettings, now);
    const cleanReason = String(reason || '').trim().slice(0, 300);
    const check = validateLateFeeAdjust(bill, amount, cleanReason, max);
    if (!check.ok) return sendResponseHono(c, 409, check.reason);

    const status = String(bill.status || '').trim();
    const frozen = !LIVE_STATUSES.includes(status); // มีสลิปรอตรวจ/จ่ายบางส่วน → ค่าปรับถูกบันทึกในบิลแล้ว
    const set = {
        lateFeeOverride: { amount: check.amount, original: max, reason: cleanReason, by: String(me?.id || ''), at: now },
        updatedBy: String(me?.id || ''),
    };
    if (frozen) set.penaltyAmount = check.amount;

    // เงื่อนไขสถานะเดิมใน query → ถ้าสถานะเปลี่ยนระหว่างนั้น (เช่น ยืนยันเงินไปแล้ว) จะไม่ทับ
    const updated = await Bill.findOneAndUpdate({ _id: bill._id, status: bill.status }, { $set: set }, { new: true }).lean();
    if (!updated) return sendResponseHono(c, 409, 'สถานะบิลเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่');
    // แก้ค่าปรับผ่านระบบ → เซ็นใหม่ (ค่าปรับที่แก้อยู่ในข้อมูลที่เซ็น)
    await require('../services/billIntegrity').signBill(updated._id).catch(() => {});

    // สลิปที่รอตรวจอยู่: ปรับยอดในรายการชำระให้ตรง (ใช้ตอนยืนยันและพิมพ์ใบเสร็จ)
    if (frozen) {
        const waiting = await Payment.find({ bill: bill._id, paymentStatus: 'waiting' }).select('_id amount').lean();
        for (const p of waiting) {
            await Payment.updateOne({ _id: p._id }, { $set: { penaltyAmount: check.amount, totalAmount: (Number(p.amount) || 0) + check.amount } });
        }
    }

    const text = check.amount === 0 ? 'ยกเว้นค่าปรับ' : `ปรับค่าปรับเป็น ${baht(check.amount)} บาท (เดิม ${baht(max)} บาท)`;
    await notifyTenant(updated, 'late_fee_adjusted', 'เจ้าของหอแก้ค่าปรับให้แล้ว',
        `บิลเดือน ${periodText(updated)}: ${text}${cleanReason ? ` · ${cleanReason}` : ''}`);
    await log('adjustLateFee', me?.id, { billId: updated.billId, amount: check.amount, original: max, reason: cleanReason });

    return sendResponseHono(c, 200, 'แก้ค่าปรับแล้ว', updated);
});
