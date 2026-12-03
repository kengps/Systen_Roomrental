/**
 * slipVerify.js — ตัดสินว่าสลิปที่ผู้เช่าส่งมา "ผ่าน" พอจะปิดบิลอัตโนมัติได้ไหม
 *
 * เป็นฟังก์ชันล้วน (ไม่แตะฐานข้อมูล/เน็ต) เพื่อทดสอบได้ง่าย
 * ข้อมูลสลิปคือ data ที่ SlipOK ตอบกลับ (ดึงจากธนาคารผ่าน QR บนสลิป ไม่ได้อ่านจากรูป)
 *
 * ผ่านเมื่อครบทุกข้อ:
 *   1. ธนาคารยืนยันว่ารายการนี้มีจริง
 *   2. ยอดโอน = ยอดค้างชำระของบิล (รวมค่าปรับ หักยอดที่จ่ายแล้ว)
 *   3. บัญชีผู้รับเป็นบัญชีของหอ
 *   4. สลิปไม่เคยถูกใช้มาก่อน (transRef)
 *   5. วันที่โอนไม่ก่อนวันออกบิล และไม่อยู่ในอนาคต
 * ไม่ผ่านข้อใด → ส่งให้เจ้าของหอตรวจ พร้อมเหตุผล
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const money = (n) => Number(n).toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const round2 = (n) => Math.round(Number(n) * 100) / 100;

/**
 * เทียบเลขบัญชีที่ธนาคารซ่อนบางหลัก (เช่น "xxx-x-x1234-x") กับเลขบัญชีจริง
 * @returns true = ตรง, false = ไม่ตรงแน่นอน, null = ตรวจไม่ได้ (ไม่มีเลขให้เทียบ)
 */
function accountMatches(masked, real) {
    const m = String(masked ?? '').toLowerCase().replace(/\*/g, 'x').replace(/[^0-9x]/g, '');
    const r = String(real ?? '').replace(/\D/g, '');
    if (!m || !r || !/[0-9]/.test(m)) return null;
    // ความยาวต่างกัน (บางธนาคารแสดงแค่ท้ายบัญชี) → เทียบชิดขวา
    const off = r.length - m.length;
    if (off < 0) return false;
    for (let i = 0; i < m.length; i++) {
        if (m[i] !== 'x' && m[i] !== r[i + off]) return false;
    }
    return true;
}

/** วันเวลาโอนจากสลิป: ใช้ transTimestamp ถ้ามี ไม่งั้นประกอบจาก transDate (yyyyMMdd) + transTime (เวลาไทย) */
function slipTime(slip) {
    if (slip?.transTimestamp) {
        const d = new Date(slip.transTimestamp);
        if (!Number.isNaN(d.getTime())) return d;
    }
    const ds = String(slip?.transDate || '');
    if (/^\d{8}$/.test(ds)) {
        const t = /^\d{2}:\d{2}(:\d{2})?$/.test(slip?.transTime || '') ? slip.transTime : '00:00:00';
        const d = new Date(`${ds.slice(0, 4)}-${ds.slice(4, 6)}-${ds.slice(6, 8)}T${t.length === 5 ? t + ':00' : t}+07:00`);
        if (!Number.isNaN(d.getTime())) return d;
    }
    return null;
}

const fmtDate = (d) => d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' });

/**
 * @param {object} p
 * @param {object} p.slip            data จาก SlipOK
 * @param {number} p.expectedAmount  ยอดที่ต้องชำระ
 * @param {Array}  p.banks           บัญชีธนาคารของหอ [{accountNumber, accountName, bankKey}]
 * @param {Date}   p.billDate        วันที่ออกบิล
 * @param {boolean} p.duplicate      มีสลิป transRef นี้ในระบบแล้ว
 * @param {Date}   [p.now]
 * @returns {{ok: boolean, reasons: string[], bank: object|null}}
 */
function evaluateSlip({ slip, expectedAmount, banks = [], billDate, duplicate = false, now = new Date() }) {
    const reasons = [];

    if (!slip || slip.success === false) {
        reasons.push('ธนาคารยืนยันรายการโอนของสลิปนี้ไม่ได้');
        return { ok: false, reasons, bank: null };
    }

    // 4. สลิปซ้ำ
    if (duplicate) reasons.push(`สลิปนี้เคยถูกส่งเข้าระบบแล้ว (เลขอ้างอิง ${slip.transRef || '-'})`);

    // 2. ยอด
    const amount = Number(slip.amount);
    const expected = round2(expectedAmount);
    if (!Number.isFinite(amount)) {
        reasons.push('อ่านยอดเงินจากสลิปไม่ได้');
    } else {
        const diff = round2(amount - expected);
        if (diff < 0) reasons.push(`ยอดโอนขาด ${money(-diff)} บาท (โอน ${money(amount)} / ต้องชำระ ${money(expected)})`);
        else if (diff > 0) reasons.push(`ยอดโอนเกิน ${money(diff)} บาท (โอน ${money(amount)} / ต้องชำระ ${money(expected)})`);
    }

    // 3. บัญชีผู้รับ
    const receiverAcc = slip.receiver?.account?.value ?? slip.receiver?.proxy?.value;
    const results = banks.map((b) => ({ b, r: accountMatches(receiverAcc, b.accountNumber) }));
    const matched = results.find((x) => x.r === true)?.b || null;
    if (!matched) {
        if (results.length && results.every((x) => x.r === false)) {
            reasons.push(`บัญชีผู้รับ (${receiverAcc || '-'}) ไม่ใช่บัญชีของหอ`);
        } else {
            reasons.push('ตรวจเลขบัญชีผู้รับจากสลิปไม่ได้ (เช่น โอนผ่านพร้อมเพย์)');
        }
    }

    // 5. วันที่
    const t = slipTime(slip);
    if (!t) {
        reasons.push('ไม่พบวันที่โอนบนสลิป');
    } else {
        const issued = billDate ? new Date(billDate) : null;
        if (issued && !Number.isNaN(issued.getTime()) && t.getTime() < issued.getTime() - DAY_MS) {
            reasons.push(`โอนวันที่ ${fmtDate(t)} ก่อนวันออกบิล (${fmtDate(issued)})`);
        }
        if (t.getTime() > now.getTime() + 10 * 60 * 1000) reasons.push('วันที่โอนบนสลิปอยู่ในอนาคต');
    }

    return { ok: reasons.length === 0, reasons, bank: matched };
}

module.exports = { evaluateSlip, accountMatches, slipTime };
