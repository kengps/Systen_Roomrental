/**
 * ratePeriods.js — อัตราค่าน้ำ/ไฟ และราคาค่าบริการ "ตามรอบบิล"
 *
 * เจ้าของแก้อัตรา → ไม่เขียนทับค่าเดิม แต่เพิ่มรายการใน schedule พร้อมรอบบิลที่เริ่มใช้ (effectiveFrom)
 * ตอนออกบิลรอบไหน ก็ใช้อัตราล่าสุดที่ effectiveFrom ≤ รอบนั้น (ไม่มี → ใช้ค่าตั้งต้นของเอกสาร)
 * ผล: แก้วันนี้ให้มีผล "บิลเดือนหน้า" → บิลเดือนนี้ (รวมบิลย้อนหลัง) ยังใช้อัตราเดิม
 *
 * รอบบิลเก็บเป็นเลขเดียว key = ปี(พ.ศ.) × 12 + (เดือน − 1)  เทียบมาก/น้อยกันได้ตรงๆ
 */
const BKK_MS = 7 * 60 * 60 * 1000;
const THAI_MONTHS = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

/** {month: 1-12, year: พ.ศ. (หรือ ค.ศ.)} → key */
function periodKey(period) {
    const m = Number(period?.month);
    let y = Number(period?.year);
    if (!(m >= 1 && m <= 12) || !(y > 0)) return null;
    if (y < 2400) y += 543;
    return y * 12 + (m - 1);
}

function keyToPeriod(key) {
    return { year: Math.floor(key / 12), month: (key % 12) + 1 };
}

const periodLabel = (key) => { const p = keyToPeriod(key); return `${THAI_MONTHS[p.month]} ${p.year}`; };

/** รอบบิลของเดือนปัจจุบัน (เวลาไทย) */
function currentPeriodKey(now = new Date()) {
    const t = new Date(new Date(now).getTime() + BKK_MS);
    return periodKey({ month: t.getUTCMonth() + 1, year: t.getUTCFullYear() + 543 });
}

/** รายการใน schedule ที่มีผลกับรอบ key (ล่าสุดที่ effectiveFrom ≤ key) */
function entryFor(schedule, key) {
    if (!Array.isArray(schedule) || key == null) return null;
    let best = null;
    for (const e of schedule) {
        const k = Number(e?.effectiveFrom);
        if (!Number.isFinite(k) || k > key) continue;
        if (!best || k > Number(best.effectiveFrom) || (k === Number(best.effectiveFrom) && new Date(e.changedAt || 0) >= new Date(best.changedAt || 0))) best = e;
    }
    return best;
}

const METER_FIELDS = ['billingType', 'rate', 'flatRate', 'otherMethodName', 'otherMethodDetail'];

/** มิเตอร์ (water/electric) ที่ใช้กับรอบ key */
function resolveMeter(meter, key) {
    if (!meter) return meter;
    const base = typeof meter.toObject === 'function' ? meter.toObject() : { ...meter };
    const e = entryFor(base.schedule, key);
    const out = { ...base };
    if (e) for (const f of METER_FIELDS) out[f] = e[f];
    out.effectiveKey = e ? Number(e.effectiveFrom) : null;
    return out;
}

/** ราคาค่าบริการที่ใช้กับรอบ key */
function resolveServicePrice(service, key) {
    const e = entryFor(service?.priceSchedule, key);
    return e ? Number(e.price) || 0 : Number(service?.price) || 0;
}

/** การเปลี่ยนแปลงที่รอมีผล (effectiveFrom > key ปัจจุบัน) เรียงจากใกล้สุด */
function upcoming(schedule, nowKey) {
    return (Array.isArray(schedule) ? schedule : [])
        .filter((e) => Number(e?.effectiveFrom) > nowKey)
        .sort((a, b) => Number(a.effectiveFrom) - Number(b.effectiveFrom));
}

/**
 * เพิ่มการเปลี่ยนแปลงลง schedule: ทับรายการที่เริ่มรอบเดียวกันหรือหลังจากนั้น
 * (ตั้งใหม่แล้ว แผนเดิมที่ยังไม่ถึงไม่ควรมาทับทีหลัง)
 */
function addToSchedule(schedule, entry) {
    const k = Number(entry.effectiveFrom);
    return [...(Array.isArray(schedule) ? schedule : []).filter((e) => Number(e?.effectiveFrom) < k), entry];
}

/**
 * แปลงตัวเลือกจากหน้าเว็บเป็น key: 'next' (ค่าเริ่มต้น) = บิลเดือนหน้า, 'current' = บิลเดือนนี้
 * หรือ {month, year} ระบุเอง (ต้องไม่ย้อนหลังกว่าเดือนนี้)
 */
function effectiveKeyFrom(input, now = new Date()) {
    const cur = currentPeriodKey(now);
    if (input === 'current') return cur;
    if (input && typeof input === 'object') {
        const k = periodKey(input);
        if (k != null) return Math.max(k, cur);
    }
    return cur + 1;
}

module.exports = {
    periodKey, keyToPeriod, periodLabel, currentPeriodKey, entryFor,
    resolveMeter, resolveServicePrice, upcoming, addToSchedule, effectiveKeyFrom, METER_FIELDS,
};
