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

// ---------------- ใช้ตอนเจ้าของหอกด "ตรวจสอบสลิป" เอง ----------------
const TITLE_RE = /^(นาย|นางสาว|นาง|น\.ส\.?|ด\.ช\.?|ด\.ญ\.?|mr\.?|mrs\.?|ms\.?|miss)\s*/i;
const normName = (s) => String(s ?? '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(TITLE_RE, '').replace(/[^0-9a-z\u0E00-\u0E7F\s]/g, ' ').replace(/\s+/g, ' ').trim();
const scriptOf = (s) => (/[\u0E00-\u0E7F]/.test(s) ? 'th' : /[a-z]/.test(s) ? 'en' : null);

/** เทียบชื่อผู้รับบนสลิป (อาจถูกตัด เช่น "ประเสริฐ ร") กับชื่อบัญชีของหอ: true / false / null(เทียบไม่ได้) */
function nameMatches(slipName, accountName) {
    const a = normName(slipName), b = normName(accountName);
    if (!a || !b) return null;
    if (scriptOf(a) !== scriptOf(b)) return null; // ไทยกับอังกฤษ เทียบตรง ๆ ไม่ได้
    const first = a.split(' ')[0];
    if (first.length < 2) return null;
    return b.includes(first) || a.includes(b.split(' ')[0]);
}

/**
 * ตรวจผลจาก SlipOK เทียบกับบัญชีที่เจ้าของหอเลือก + บัญชีทั้งหมดของหอ
 * @returns {{ ok:boolean, blocking:string[], warnings:string[], receiverStatus:'match'|'other'|'mismatch'|'unknown' }}
 *  blocking = ห้ามอนุมัติ (ให้ปฏิเสธ) / warnings = อนุมัติได้แต่ควรดูให้แน่ใจ
 */
/** วันแรกของรอบบิล (เวลาไทย) จาก billingPeriod { month, year(พ.ศ./ค.ศ.) } */
function periodStartOf(bp) {
    const m = Number(bp?.month), y0 = Number(bp?.year);
    if (!m || !y0) return null;
    const y = y0 > 2400 ? y0 - 543 : y0;
    return new Date(Date.UTC(y, m - 1, 1) - 7 * 3600 * 1000);
}
const TH_MONTHS = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

/**
 * วันโอนต้องไม่ก่อน "วันแรกของรอบบิล" (เผื่อ 1 วัน) — จ่ายก่อนออกบิล/ออกบิลย้อนหลังได้ตามจริง
 * แต่สลิปเก่าข้ามเดือนจะถูกเตือน (ไม่มีรอบบิล → เทียบกับวันออกบิลแบบเดิม)
 */
function checkManualSlip({ slip, selectedBank, banks = [], expectedAmount, billDate, billingPeriod, usedByOtherBill = false, now = new Date() }) {
    const blocking = [];
    const warnings = [];
    if (!slip || slip.success === false) {
        return { ok: false, blocking: ['ธนาคารยืนยันรายการโอนของสลิปนี้ไม่ได้'], warnings, receiverStatus: 'unknown' };
    }
    if (usedByOtherBill) blocking.push(`สลิปนี้ถูกใช้ชำระบิลอื่นไปแล้ว (เลขอ้างอิง ${slip.transRef || '-'})`);

    // บัญชีผู้รับ
    const receiverAcc = slip.receiver?.account?.value ?? slip.receiver?.proxy?.value ?? '';
    const receiverName = slip.receiver?.displayName || slip.receiver?.name || '';
    let receiverStatus = 'unknown';
    // ไม่ได้เลือกบัญชี (ตรวจอัตโนมัติตอนผู้เช่าส่ง) → ตรงบัญชีไหนของหอก็ได้
    const anyMatch = banks.find((b) => accountMatches(receiverAcc, b.accountNumber) === true);
    const accSel = selectedBank
        ? accountMatches(receiverAcc, selectedBank.accountNumber)
        : (anyMatch ? true : (banks.length && banks.every((b) => accountMatches(receiverAcc, b.accountNumber) === false) ? false : null));
    const otherMatch = selectedBank ? banks.find((b) => String(b._id) !== String(selectedBank?._id) && accountMatches(receiverAcc, b.accountNumber) === true) : null;
    if (accSel === true) receiverStatus = 'match';
    else if (otherMatch) {
        receiverStatus = 'other';
        warnings.push(`เงินเข้าบัญชีอื่นของหอ (${otherMatch.accountName || otherMatch.accountNumber}) ไม่ใช่บัญชีที่เลือก`);
    } else if (accSel === false) {
        receiverStatus = 'mismatch';
        blocking.push(`บัญชีผู้รับบนสลิป (${receiverName || '-'} ${receiverAcc}) ไม่ใช่บัญชีของหอ`);
    } else {
        // ไม่มีเลขบัญชีให้เทียบ (เช่น จ่ายบิล/พร้อมเพย์) → เทียบชื่อผู้รับแทน
        const nm = [selectedBank, ...banks].filter(Boolean).map((b) => nameMatches(receiverName, b.accountName));
        const merchant = !!(slip.toMerchantId || slip.ref1 || slip.ref2);
        if (nm.includes(true)) {
            receiverStatus = 'match';
        } else if (nm.length && nm.every((x) => x === false)) {
            receiverStatus = 'mismatch';
            blocking.push(`ชื่อผู้รับบนสลิป (${receiverName}) ไม่ตรงกับชื่อบัญชีของหอ${merchant ? ' — เป็นการจ่ายบิลให้บริษัท/ร้านค้า ไม่ใช่การโอนเข้าบัญชีหอ' : ''}`);
        } else if (merchant) {
            receiverStatus = 'mismatch';
            blocking.push(`สลิปนี้เป็นการจ่ายบิลให้บริษัท/ร้านค้า (${receiverName || '-'}) ไม่ใช่การโอนเข้าบัญชีหอ`);
        } else {
            warnings.push(`ตรวจบัญชีผู้รับจากสลิปไม่ได้ (${receiverName || 'ไม่มีชื่อ'}) กรุณาดูสลิปให้แน่ใจ`);
        }
    }

    // ยอด
    const amount = Number(slip.amount);
    const expected = round2(expectedAmount);
    if (Number.isFinite(amount) && Number.isFinite(expected) && expected > 0) {
        const diff = round2(amount - expected);
        if (diff < 0) warnings.push(`ยอดโอนขาด ${money(-diff)} บาท (โอน ${money(amount)} / ต้องชำระ ${money(expected)})`);
        else if (diff > 0) warnings.push(`ยอดโอนเกิน ${money(diff)} บาท (โอน ${money(amount)} / ต้องชำระ ${money(expected)})`);
    }

    // วันที่
    const t = slipTime(slip);
    if (t) {
        const pStart = periodStartOf(billingPeriod);
        if (pStart) {
            if (t.getTime() < pStart.getTime() - DAY_MS) {
                warnings.push(`โอนวันที่ ${fmtDate(t)} ก่อนรอบบิล${TH_MONTHS[Number(billingPeriod.month)] ? `เดือน${TH_MONTHS[Number(billingPeriod.month)]}` : ''} (อาจเป็นสลิปเก่า)`);
            }
        } else {
            const issued = billDate ? new Date(billDate) : null;
            if (issued && !Number.isNaN(issued.getTime()) && t.getTime() < issued.getTime() - DAY_MS) {
                warnings.push(`โอนวันที่ ${fmtDate(t)} ก่อนวันออกบิล (${fmtDate(issued)})`);
            }
        }
        if (t.getTime() > now.getTime() + 10 * 60 * 1000) blocking.push('วันที่โอนบนสลิปอยู่ในอนาคต');
    }

    return { ok: blocking.length === 0, blocking, warnings, receiverStatus };
}

module.exports = { evaluateSlip, accountMatches, slipTime, checkManualSlip, nameMatches, periodStartOf };
