/**
 * slipAutoCheck.js — ตรวจสลิปอัตโนมัติทันทีที่ผู้เช่าส่งการชำระเงิน
 *
 * ทำงานเมื่อหอเปิด "ตรวจสลิปอัตโนมัติ" (apartment.isSlipCheckEnabled)
 *   ผ่านทุกข้อ  → ยืนยันการชำระ (บิล = ชำระแล้ว) ทันที
 *   ไม่ผ่าน/ตรวจไม่ได้ (SlipOK ล่ม, ยังไม่ตั้งค่า) → คงสถานะ "รอตรวจสอบ" ให้เจ้าของหอ พร้อมเหตุผล
 * ไม่ว่าผลจะเป็นอย่างไร การส่งชำระของผู้เช่าถูกบันทึกไว้แล้ว (ไม่มีวันทำให้การส่งล้ม)
 * ผลการตรวจเก็บใน payment.slipCheck
 */
const { Bill, Payment } = require('../../frameworks/database/mongoDB/models/bill/bill');
const SlipUpload = require('../../frameworks/database/mongoDB/models/bill/slip');
const banks = require('../../frameworks/database/mongoDB/models/apartments/banks');
const { ApartmentSchemaModel } = require('../../frameworks/database/mongoDB/models/apartments/apartment');
const { checkSlipOK } = require('../../frameworks/services/checkSlipOK');
const { confirmBillAndPayment } = require('../repositories/billing/billingRepoII');
const { evaluateSlip } = require('./slipVerify');

const record = async (payment, status, reasons = [], slip = null) => {
    const slipCheck = {
        status,
        reasons,
        checkedAt: new Date(),
        transRef: slip?.transRef || undefined,
        slipAmount: Number.isFinite(Number(slip?.amount)) ? Number(slip.amount) : undefined,
        receiverName: slip?.receiver?.displayName || slip?.receiver?.name || undefined,
        senderName: slip?.sender?.displayName || slip?.sender?.name || undefined,
    };
    await Payment.updateOne({ _id: payment._id }, { $set: { slipCheck } });
    return slipCheck;
};

/** บันทึกสลิปลงระบบ (กันใช้ซ้ำด้วย transRef unique) — คืน false ถ้ามีอยู่แล้ว */
const saveSlipOnce = async (slip, apartmentId, tenantId, billId) => {
    try {
        const doc = await SlipUpload.create({
            ...slip,
            success: slip.success ?? true,
            apartment: apartmentId,
            tenant: tenantId,
        });
        await Bill.updateOne({ _id: billId }, { $set: { slip: doc._id } });
        return true;
    } catch (e) {
        if (e?.code === 11000) return false; // ส่งพร้อมกันสองคน → คนที่สองถือว่าซ้ำ
        throw e;
    }
};

/**
 * @returns {Promise<{status: 'off'|'passed'|'review', reasons: string[], result?: object, amount?: number}>}
 */
async function autoVerifyPayment(payment) {
    const bill = await Bill.findById(payment.bill).lean();
    if (!bill) return { status: 'off', reasons: [] };

    const apt = await ApartmentSchemaModel.findById(bill.apartment).select('isSlipCheckEnabled owner').lean();
    if (!apt?.isSlipCheckEnabled) return { status: 'off', reasons: [] };

    const review = async (reasons, slip) => ({ ...(await record(payment, 'review', reasons, slip)), status: 'review' });

    if (!payment.attachments) return review(['ไม่มีรูปสลิปแนบมา']);

    const bankList = await banks.find({ apartmentId: apt._id }).lean();
    const keyed = bankList.find((b) => b.API_KEY && b.BRANCH_ID);
    if (!keyed) return review(['ยังไม่ได้ใส่ API Key ของ SlipOK ในบัญชีธนาคาร ระบบจึงตรวจอัตโนมัติไม่ได้']);

    let slip;
    try {
        const res = await checkSlipOK(keyed.API_KEY, keyed.BRANCH_ID, payment.attachments);
        slip = res?.data;
        if (!slip) return review(['ระบบตรวจสลิปไม่ส่งข้อมูลกลับมา']);
    } catch (e) {
        return review([`ตรวจสลิปอัตโนมัติไม่สำเร็จ: ${e.message}`]);
    }

    const outstanding = (Number(bill.totalAmount) || 0) + (Number(bill.penaltyAmount) || 0) - (Number(bill.paidAmount) || 0);
    let duplicate = slip.transRef ? !!(await SlipUpload.exists({ transRef: slip.transRef })) : false;
    const ev = evaluateSlip({ slip, expectedAmount: outstanding, banks: bankList, billDate: bill.billDate, duplicate });

    // เก็บสลิปไว้ (ครั้งแรกเท่านั้น) เพื่อกันการใช้ซ้ำครั้งต่อไป
    if (!duplicate && slip.transRef) {
        const saved = await saveSlipOnce(slip, apt._id, payment.tenant, bill._id);
        if (!saved) {
            duplicate = true;
            ev.ok = false;
            ev.reasons.unshift(`สลิปนี้เคยถูกส่งเข้าระบบแล้ว (เลขอ้างอิง ${slip.transRef})`);
        }
    }
    if (!slip.transRef) { ev.ok = false; ev.reasons.push('ไม่พบเลขอ้างอิงรายการบนสลิป'); }

    if (!ev.ok) return review(ev.reasons, slip);

    const amount = Number(slip.amount);
    const result = await confirmBillAndPayment(
        String(apt.owner), 0, (Number(bill.paidAmount) || 0) + amount, true,
        payment.tenant, payment.paymentId, bill.billNumber, bill._id,
        'ยืนยันอัตโนมัติ: ตรวจสลิปผ่าน', slip.transRef, 'transfer', amount
    );
    if (!result?.success) return review([`ยืนยันอัตโนมัติไม่สำเร็จ: ${result?.error || 'ไม่ทราบสาเหตุ'}`], slip);

    const slipCheck = await record(payment, 'passed', [], slip);
    return { ...slipCheck, status: 'passed', result, amount };
}

module.exports = { autoVerifyPayment };
