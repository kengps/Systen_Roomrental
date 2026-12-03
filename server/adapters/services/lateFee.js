/**
 * lateFee.js — วันครบกำหนดและค่าปรับล่าช้า (ฟังก์ชันล้วน ทดสอบได้)
 *
 * แทนของเดิม (frameworks/webserver/utils/calculateFine) ที่คิดจาก "วันนี้" กับรอบตัดของเดือนปัจจุบัน
 * โดยไม่ดูบิลเลย → บิลเก่าข้ามเดือน/ข้ามปีไม่โดนปรับในช่วงต้นเดือน และค่าปรับรีเซ็ตทุกรอบ
 *
 * กติกาใหม่
 *  - วันครบกำหนด = วันที่ `paymentDueDate` ของเดือนถัดจากเดือนของบิล (เวลาไทย สิ้นวัน)
 *    ถ้าวันนั้นผ่านไปแล้วตอนออกบิล (ออกบิลย้อนหลัง) → ใช้วันครบกำหนดรอบถัดไปนับจากวันออกบิล
 *  - ค่าปรับ = จำนวนวันที่เลยวันครบกำหนด (นับตามวันที่ไทย) × ค่าปรับต่อวัน, ไม่เกินเพดาน (0 = ไม่จำกัด)
 *  - เงื่อนไขค่าปรับ "ล็อก" ไว้ในบิลตอนออก (bill.lateFeePolicy) → เจ้าของแก้ตั้งค่าทีหลัง
 *    มีผลกับบิลที่ออกหลังจากนั้นเท่านั้น บิลที่ส่งไปแล้วไม่เปลี่ยน
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const BKK_MS = 7 * 60 * 60 * 1000; // ไทยไม่มี DST

/** เลขวันตามปฏิทินไทย (ใช้ลบกันหาจำนวนวัน) */
const bkkDay = (d) => Math.floor((new Date(d).getTime() + BKK_MS) / DAY_MS);

const daysInMonth = (y, m /* 1-12 */) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** สิ้นวัน (23:59:59.999 เวลาไทย) ของวันที่ day ในเดือน y/m (day เกินจำนวนวันของเดือน → วันสุดท้าย) */
const endOfBkkDay = (y, m, day) => {
    const d = Math.min(Math.max(1, day), daysInMonth(y, m));
    return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - BKK_MS);
};

const bkkParts = (date) => {
    const t = new Date(new Date(date).getTime() + BKK_MS);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};

const toNum = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
};

/** ตัดค่าที่ตั้งไว้ให้อยู่ในช่วงที่ใช้ได้ */
function normalizePolicy(settings = {}) {
    return {
        paymentDueDate: Math.min(31, Math.max(1, Math.round(toNum(settings.paymentDueDate, 5)))),
        lateFeePerDay: Math.max(0, toNum(settings.lateFeePerDay, 0)),
        maxLateFee: Math.max(0, toNum(settings.maxLateFee, 0)),
    };
}

/**
 * วันครบกำหนดของบิล
 * @param {{month:number, year:number}} period  year เป็น พ.ศ. (ถ้าน้อยกว่า 2400 ถือเป็น ค.ศ.)
 */
function computeDueDate(period, dueDay, issueDate = new Date()) {
    const m = Number(period?.month);
    let y = Number(period?.year);
    if (y > 2400) y -= 543;
    let due;
    if (m >= 1 && m <= 12 && y > 1900) {
        const ny = m === 12 ? y + 1 : y;
        const nm = m === 12 ? 1 : m + 1;
        due = endOfBkkDay(ny, nm, dueDay);
    }
    const issue = new Date(issueDate);
    if (!due || due.getTime() <= issue.getTime()) {
        // ออกบิลย้อนหลัง/ข้อมูลรอบบิลผิด → ครบกำหนดรอบถัดไปนับจากวันออกบิล
        const p = bkkParts(issue);
        due = endOfBkkDay(p.y, p.m, dueDay);
        if (due.getTime() <= issue.getTime()) {
            const ny = p.m === 12 ? p.y + 1 : p.y;
            const nm = p.m === 12 ? 1 : p.m + 1;
            due = endOfBkkDay(ny, nm, dueDay);
        }
    }
    return due;
}

/**
 * ค่าปรับ ณ เวลา at
 * @returns {{amount:number, daysLate:number, perDay:number, cap:number, capped:boolean, dueDate:Date|null}}
 */
function computeLateFee({ dueDate, lateFeePerDay, maxLateFee }, at = new Date()) {
    const perDay = Math.max(0, toNum(lateFeePerDay, 0));
    const cap = Math.max(0, toNum(maxLateFee, 0));
    const due = dueDate ? new Date(dueDate) : null;
    if (!due || Number.isNaN(due.getTime())) return { amount: 0, daysLate: 0, perDay, cap, capped: false, dueDate: null };
    const daysLate = Math.max(0, bkkDay(at) - bkkDay(due));
    const raw = Math.round(daysLate * perDay * 100) / 100;
    const capped = cap > 0 && raw > cap;
    return { amount: capped ? cap : raw, daysLate, perDay, cap, capped, dueDate: due };
}

// บิลที่ค่าปรับยังเดินอยู่ (ยังไม่จ่าย/ไม่มีสลิปรอตรวจ)
const LIVE_STATUSES = ['pending', 'overdue', 'unpaid', 'rejected'];

/**
 * ค่าปรับของบิลหนึ่งใบ
 *  - ใช้เงื่อนไขที่ล็อกไว้ในบิล (บิลเก่าที่ยังไม่มี → ใช้ค่าตั้งของหอ ณ ปัจจุบัน)
 *  - บิลที่ยังค้าง: คิดสด ณ เวลา at
 *  - บิลที่มีสลิปรอตรวจ/จ่ายบางส่วน/จ่ายแล้ว: ใช้ค่าปรับที่บันทึกไว้ตอนส่งชำระ (หยุดเดิน)
 *  - บิลที่ยกเลิก/ถูกดึงกลับ: 0
 */
function lateFeeForBill(bill, apartmentSettings = {}, at = new Date()) {
    const status = String(bill?.status || '').trim();
    const policy = bill?.lateFeePolicy?.lateFeePerDay != null
        ? normalizePolicy(bill.lateFeePolicy)
        : normalizePolicy(apartmentSettings);
    const base = computeLateFee({ dueDate: bill?.dueDate, lateFeePerDay: policy.lateFeePerDay, maxLateFee: policy.maxLateFee }, at);
    const ov = bill?.lateFeeOverride;
    const overridden = ov && ov.amount != null;
    const extra = overridden ? { overridden: true, overrideReason: ov.reason || '', original: toNum(ov.original, base.amount) } : { overridden: false };
    if (['cancelled', 'recalled'].includes(status)) return { ...base, ...extra, amount: 0, frozen: true };
    if (!LIVE_STATUSES.includes(status)) return { ...base, ...extra, amount: Math.max(0, toNum(bill?.penaltyAmount, 0)), frozen: true };
    // เจ้าของแก้ค่าปรับไว้ → ใช้ค่าที่แก้ และหยุดนับเพิ่ม
    if (overridden) return { ...base, ...extra, amount: Math.max(0, toNum(ov.amount, 0)), frozen: true };
    return { ...base, ...extra, frozen: false };
}

/**
 * ค่าปรับ "ตามสูตร" ณ ตอนนี้ (ไม่สนค่าที่เจ้าของแก้) — ใช้เป็นเพดานของการแก้ค่าปรับ
 * บิลที่หยุดนับแล้ว (มีสลิปรอตรวจ/จ่ายบางส่วน) ใช้ยอดที่บันทึกไว้ หรือยอดเดิมก่อนแก้
 */
function naturalLateFee(bill, apartmentSettings = {}, at = new Date()) {
    const status = String(bill?.status || '').trim();
    if (!LIVE_STATUSES.includes(status)) {
        return Math.max(toNum(bill?.penaltyAmount, 0), toNum(bill?.lateFeeOverride?.original, 0));
    }
    const { lateFeeOverride, ...rest } = bill || {};
    return Math.max(lateFeeForBill(rest, apartmentSettings, at).amount, toNum(lateFeeOverride?.original, 0));
}

/** ตรวจคำขอแก้ค่าปรับ → {ok, amount, max, reason?} */
function validateLateFeeAdjust(bill, newAmount, reason, max) {
    const status = String(bill?.status || '').trim();
    if (!bill) return { ok: false, reason: 'ไม่พบบิล' };
    if (['paid', 'cancelled', 'recalled'].includes(status)) return { ok: false, reason: 'บิลสถานะนี้แก้ค่าปรับไม่ได้' };
    const amount = Math.round(toNum(newAmount, NaN) * 100) / 100;
    if (!Number.isFinite(amount) || amount < 0) return { ok: false, reason: 'ค่าปรับต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป' };
    if (amount > max) return { ok: false, reason: `ลดหรือยกเว้นได้เท่านั้น (ไม่เกินค่าปรับตามเงื่อนไข ${max} บาท)` };
    if (String(reason || '').trim().length < 3) return { ok: false, reason: 'กรุณาระบุเหตุผล' };
    return { ok: true, amount, max };
}

module.exports = { computeDueDate, computeLateFee, lateFeeForBill, naturalLateFee, validateLateFeeAdjust, normalizePolicy, bkkDay, LIVE_STATUSES };
