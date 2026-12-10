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
const { confirmBillAndPayment, cancelPayment } = require('../repositories/billing/billingRepoII');
const { checkManualSlip } = require('./slipVerify');

const record = async (payment, status, reasons = [], slip = null) => {
    const slipCheck = {
        status,
        reasons,
        checkedAt: new Date(),
        transRef: slip?.transRef || undefined,
        slipAmount: Number.isFinite(Number(slip?.amount)) ? Number(slip.amount) : undefined,
        receiverName: slip?.receiver?.displayName || slip?.receiver?.name || undefined,
        senderName: slip?.sender?.displayName || slip?.sender?.name || undefined,
        receiverAccount: slip?.receiver?.account?.value || slip?.receiver?.proxy?.value || undefined,
        senderAccount: slip?.sender?.account?.value || undefined,
        transDate: slip?.transDate || undefined,
        transTime: slip?.transTime || undefined,
        sendingBank: slip?.sendingBank || undefined,
        receivingBank: slip?.receivingBank || undefined,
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
    // แพ็กเกจไม่มีตรวจสลิปอัตโนมัติ → ส่งให้เจ้าของตรวจเอง
    if (!(await require('./subscription').apartmentHasFeature(bill.apartment, 'slipAutoCheck').catch(() => true))) return { status: 'off', reasons: [] };

    const review = async (reasons, slip) => ({ ...(await record(payment, 'review', reasons, slip)), status: 'review' });
    // ปฏิเสธอัตโนมัติ: บิลกลับเป็น "ถูกปฏิเสธ" ผู้เช่าส่งสลิปใหม่ได้ (ค่าปรับเดินต่อ)
    const reject = async (reasons, slip, extra = []) => {
        const result = await cancelPayment(
            String(apt.owner), payment.tenant, bill.billNumber, bill._id,
            `ระบบตรวจสลิปอัตโนมัติ: ${reasons.join(' / ')}`, 'auto_reject', '', new Date(), payment.paymentId,
        );
        if (!result?.success) return review([...reasons, ...extra], slip);
        const slipCheck = await record(payment, 'rejected', [...reasons, ...extra], slip);
        return { ...slipCheck, status: 'rejected', result, reasons };
    };

    if (!payment.attachments) return review(['ไม่มีรูปสลิปแนบมา']);

    // บิลถูกแก้นอกระบบ (ลายเซ็นไม่ตรง) → ห้ามยืนยันอัตโนมัติ ให้เจ้าของหอตรวจ + แจ้งเตือน
    const integrity = require('./billIntegrity');
    if (integrity.verify(bill) === 'mismatch') {
        await integrity.alertTamper(bill, 'ผู้เช่าส่งสลิป');
        const sc = await record(payment, 'review', [integrity.TAMPER_MESSAGE]);
        await Payment.updateOne({ _id: payment._id }, { $set: { 'slipCheck.tampered': true } });
        return { ...sc, tampered: true, status: 'review' };
    }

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
    const existing = slip.transRef ? await SlipUpload.findOne({ transRef: slip.transRef }).select('_id').lean() : null;
    const usedByOtherBill = existing ? !!(await Bill.exists({ slip: existing._id, _id: { $ne: bill._id } })) : false;
    const v = checkManualSlip({ slip, selectedBank: null, banks: bankList, expectedAmount: outstanding, billDate: bill.billDate, billingPeriod: bill.billingPeriod, usedByOtherBill });
    if (!slip.transRef) v.warnings.push('ไม่พบเลขอ้างอิงรายการบนสลิป');

    // ใช้ไม่ได้แน่นอน (ไม่ใช่บัญชีของหอ / สลิปซ้ำ / จ่ายบิลให้บริษัทอื่น) → ปฏิเสธให้เลย ผู้เช่าส่งใหม่ได้ทันที
    if (v.blocking.length) return reject(v.blocking, slip, v.warnings);

    // เก็บสลิปไว้ (ครั้งแรกเท่านั้น) เพื่อกันการใช้ซ้ำครั้งต่อไป
    if (slip.transRef && !existing) {
        const saved = await saveSlipOnce(slip, apt._id, payment.tenant, bill._id);
        if (!saved) return reject([`สลิปนี้เคยถูกส่งเข้าระบบแล้ว (เลขอ้างอิง ${slip.transRef})`], slip, v.warnings);
    } else if (existing) {
        await Bill.updateOne({ _id: bill._id }, { $set: { slip: existing._id } });
    }

    // มีจุดที่ต้องดู (ยอดไม่ตรง ตรวจบัญชีผู้รับไม่ได้ ฯลฯ) → ให้เจ้าของหอตัดสินจากผลที่ตรวจไว้แล้ว
    if (v.warnings.length) return review(v.warnings, slip);

    const amount = Number(slip.amount);
    const result = await confirmBillAndPayment(
        String(apt.owner), 0, (Number(bill.paidAmount) || 0) + amount, true,
        payment.tenant, payment.paymentId, bill.billNumber, bill._id,
        'ยืนยันอัตโนมัติ: ตรวจสลิปผ่าน', slip.transRef, 'transfer', amount
    );
    if (!result?.success) return review([`ยืนยันอัตโนมัติไม่สำเร็จ: ${result?.error || 'ไม่ทราบสาเหตุ'}`], slip);

    // บัญชีของหอที่รับเงิน (เทียบเลขบัญชีผู้รับบนสลิป) — ใช้ทำรายงานรายรับแยกบัญชี
    try {
        const { accountMatches } = require('./slipVerify');
        const to = bankList.find((b) => accountMatches(slip?.receiver?.account?.value, b.accountNumber) === true);
        if (to) await Payment.updateOne({ _id: payment._id }, { $set: { receivedTo: { bankId: to._id, bankKey: to.bankKey, accountNumber: to.accountNumber, accountName: to.accountName, source: 'auto' } } });
    } catch (e) { /* ไม่สำคัญพอจะทำให้การยืนยันล้ม */ }

    const slipCheck = await record(payment, 'passed', [], slip);
    return { ...slipCheck, status: 'passed', result, amount };
}

module.exports = { autoVerifyPayment };
