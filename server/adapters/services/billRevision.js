/**
 * กฎการ "ดึงบิลกลับ → แก้ไข → ส่งใหม่" (pure functions ทดสอบได้โดยไม่ต้องมี DB)
 */

// สถานะที่ดึงกลับได้: ยังไม่มีการจ่ายเงินเข้าบิลนี้
const RECALLABLE_STATUSES = ['pending', 'overdue', 'unpaid', 'rejected'];

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/**
 * ตรวจว่าดึงบิลกลับได้ไหม
 * @param {object} bill
 * @param {boolean} hasWaitingSlip  มีสลิปที่ผู้เช่าส่งมาแล้วและรอตรวจอยู่หรือไม่
 * @returns {{ok: boolean, reason?: string}}
 */
function canRecall(bill, hasWaitingSlip) {
    if (!bill) return { ok: false, reason: 'ไม่พบบิล' };
    const status = String(bill.status || '').trim();
    if (status === 'recalled') return { ok: false, reason: 'บิลนี้ถูกดึงกลับอยู่แล้ว' };
    if (Number(bill.paidAmount) > 0) {
        return { ok: false, reason: 'บิลนี้มีการชำระเงินแล้ว ไม่สามารถดึงกลับได้' };
    }
    if (hasWaitingSlip) {
        return { ok: false, reason: 'ผู้เช่าส่งสลิปแล้ว กรุณาปฏิเสธสลิปในหน้าตรวจการชำระเงินก่อน' };
    }
    if (!RECALLABLE_STATUSES.includes(status)) {
        return { ok: false, reason: `บิลสถานะ "${status}" ดึงกลับไม่ได้` };
    }
    return { ok: true };
}

/**
 * ตรวจและจัดรูปแบบรายการค่าใช้จ่ายที่แก้มา
 * - amount คำนวณใหม่ที่ server เสมอ = quantity × unitPrice (ไม่เชื่อค่าจากหน้าเว็บ)
 * - รายการเดิม (มี itemId ตรงกับของเดิม) ใช้ category เดิม
 * - รายการใหม่ไม่มี category → controller จะหา/สร้าง BillCategory ให้
 * @returns {{items: object[], errors: string[]}}
 */
function normalizeItems(input, existingItems = []) {
    const errors = [];
    if (!Array.isArray(input) || input.length === 0) {
        return { items: [], errors: ['ต้องมีรายการค่าใช้จ่ายอย่างน้อย 1 รายการ'] };
    }
    if (input.length > 100) return { items: [], errors: ['รายการมากเกินไป'] };

    const byId = new Map(existingItems.map((it) => [String(it.itemId), it]));
    const items = input.map((raw, i) => {
        const n = i + 1;
        const name = String(raw?.categoryName ?? '').trim();
        const quantity = raw?.quantity === undefined || raw?.quantity === '' ? 1 : Number(raw.quantity);
        const unitPrice = Number(raw?.unitPrice);
        if (!name) errors.push(`รายการที่ ${n}: กรุณาระบุชื่อรายการ`);
        if (name.length > 100) errors.push(`รายการที่ ${n}: ชื่อยาวเกินไป`);
        if (!Number.isFinite(quantity) || quantity <= 0) errors.push(`รายการที่ ${n}: จำนวนต้องมากกว่า 0`);
        if (!Number.isFinite(unitPrice)) errors.push(`รายการที่ ${n}: ราคาไม่ถูกต้อง`);

        const old = raw?.itemId ? byId.get(String(raw.itemId)) : null;
        const amount = round2(quantity * unitPrice);
        return {
            itemId: old ? String(old.itemId) : null,
            category: old ? old.category : null,
            categoryName: name,
            description: String(raw?.description ?? '').trim().slice(0, 200),
            quantity,
            unitPrice: round2(unitPrice),
            amount,
            unit: String(raw?.unit ?? old?.unit ?? 'รายการ').trim() || 'รายการ',
            previousUnit: raw?.previousUnit ?? old?.previousUnit,
            currentUnit: raw?.currentUnit ?? old?.currentUnit,
            paidAmount: 0,
            remainingAmount: amount,
        };
    });
    return { items, errors };
}

const computeTotal = (items) => round2((items || []).reduce((s, it) => s + (Number(it.amount) || 0), 0));

/** สร้าง snapshot ของฉบับที่ส่งไปแล้ว (เก็บไว้ใน revisions ตอนดึงกลับ) */
function snapshotOf(bill, { recalledBy, reason, at = new Date() } = {}) {
    return {
        revision: Number(bill.revision) || 1,
        items: (bill.items || []).map((it) => ({
            categoryName: it.categoryName, description: it.description, quantity: it.quantity,
            unitPrice: it.unitPrice, amount: it.amount, unit: it.unit,
        })),
        totalAmount: bill.totalAmount,
        dueDate: bill.dueDate,
        notes: bill.notes,
        sentAt: bill.resentAt || bill.billDate || bill.createdAt,
        recalledAt: at,
        recalledBy,
        reason,
    };
}

module.exports = { RECALLABLE_STATUSES, canRecall, normalizeItems, computeTotal, snapshotOf, round2 };
