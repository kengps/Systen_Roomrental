/**
 * เทียบค่ากับเดือนก่อน
 * changeOf(12, 10) → { diff: 2, pct: 20, dir: 'up' }   (pct = null ถ้าเดือนก่อนเป็น 0/ไม่มี)
 */
export function changeOf(cur, prev) {
    const c = Number(cur);
    const p = Number(prev);
    if (!Number.isFinite(c) || prev === null || prev === undefined || !Number.isFinite(p)) return null;
    const diff = Math.round((c - p) * 100) / 100;
    const pct = p === 0 ? null : Math.round(((c - p) / Math.abs(p)) * 1000) / 10;
    const dir = Math.abs(diff) < 1e-9 || (pct !== null && Math.abs(pct) < 1) ? 'same' : diff > 0 ? 'up' : 'down';
    return { diff, pct, dir };
}

/** ค่าเดือน (พ.ศ./ค.ศ. ปนกันได้) → ตัวเลขเรียงลำดับได้ */
export const periodKey = (bp) => {
    if (!bp?.month || !bp?.year) return null;
    const y = Number(bp.year) > 2400 ? Number(bp.year) - 543 : Number(bp.year);
    return y * 12 + (Number(bp.month) - 1);
};

/** บิลของเดือนก่อนหน้า (จากรายการบิลทั้งหมด ไม่นับบิลที่ยกเลิก) */
export function previousBill(bill, bills = []) {
    const k = periodKey(bill?.billingPeriod);
    if (k === null) return null;
    return bills.find((b) => b !== bill && b._id !== bill._id && periodKey(b.billingPeriod) === k - 1
        && String(b.status || '').trim() !== 'cancelled') || null;
}

/** หน่วยที่ใช้ของรายการค่าน้ำ/ค่าไฟในบิล (null ถ้าไม่มีเลขมิเตอร์) */
export function itemUsage(item) {
    if (!item || item.previousUnit === undefined || item.previousUnit === null || item.currentUnit === undefined || item.currentUnit === null) return null;
    return Number(item.currentUnit) - Number(item.previousUnit);
}
