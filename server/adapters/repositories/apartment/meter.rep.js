const { ApartmentSchemaModel } = require("../../../frameworks/database/mongoDB/models/apartments/apartment");
const meter = require("../../../frameworks/database/mongoDB/models/apartments/meter");
const mongoose = require('mongoose');
const { addToSchedule, currentPeriodKey, effectiveKeyFrom, periodLabel, resolveMeter, upcoming } = require("../../services/ratePeriods");

const httpError = (status, message) => Object.assign(new Error(message), { status });

/** ตรวจค่าที่ส่งมา แล้วคืนเฉพาะฟิลด์ของวิธีคิดนั้น */
function meterValues(meterType, info) {
    const { billingType, rate, flatRate, otherMethodName, otherMethodDetail } = info || {};
    const name = meterType === 'electric' ? 'ค่าไฟ' : 'ค่าน้ำ';
    if (billingType === 'perUnit') {
        if (typeof rate !== 'number' || !(rate >= 0)) throw httpError(400, `${name}: ราคาต่อหน่วยต้องเป็นตัวเลขตั้งแต่ 0`);
        return { billingType, rate };
    }
    if (billingType === 'flatRate') {
        if (typeof flatRate !== 'number' || !(flatRate >= 0)) throw httpError(400, `${name}: ค่าเหมาจ่ายต้องเป็นตัวเลขตั้งแต่ 0`);
        return { billingType, flatRate };
    }
    if (billingType === 'other') {
        if (!otherMethodName || !otherMethodDetail) throw httpError(400, `${name}: กรุณาระบุชื่อและรายละเอียดวิธีคิด`);
        return { billingType, otherMethodName, otherMethodDetail };
    }
    throw httpError(400, `${name}: วิธีคิดไม่ถูกต้อง`);
}

/**
 * บันทึกอัตราค่าน้ำ/ไฟ
 *  - มิเตอร์ใหม่: ตั้งค่าตั้งต้น (ใช้กับทุกรอบ)
 *  - มิเตอร์เดิม: ไม่เขียนทับ — เพิ่มลง schedule ให้มีผลตั้งแต่รอบบิลที่เลือก (ค่าเริ่มต้น = บิลเดือนหน้า)
 *    บิลที่ออกไปแล้ว และบิลของรอบก่อนหน้า (รวมออกย้อนหลัง) ยังใช้อัตราเดิม
 */
exports.addMeters = async (accountId, metersData, apartmentId = null, effective = 'next', changedBy = '') => {
    if (!accountId) throw httpError(400, 'accountId is required');
    if (!metersData || Object.keys(metersData).length === 0) throw httpError(400, 'At least one meter data is required');

    const apartment = apartmentId
        ? await ApartmentSchemaModel.findOne({ _id: new mongoose.Types.ObjectId(apartmentId), owner: new mongoose.Types.ObjectId(accountId) })
        : await ApartmentSchemaModel.findOne({ owner: new mongoose.Types.ObjectId(accountId) }).sort({ createdAt: 1 });
    if (!apartment) throw httpError(404, 'ไม่พบอพาร์ทเมนท์');

    const effectiveFrom = effectiveKeyFrom(effective);
    const updatedMeters = [];
    for (const meterType of ['electric', 'water']) {
        if (!metersData[meterType] || typeof metersData[meterType] !== 'object') continue;
        const values = meterValues(meterType, metersData[meterType]);

        const existing = await meter.findOne({ apartmentId: apartment._id, meterType });
        if (existing) {
            const plain = (existing.schedule || []).map((e) => (typeof e.toObject === 'function' ? e.toObject() : e));
            existing.schedule = addToSchedule(plain, { ...values, effectiveFrom, changedAt: new Date(), changedBy: String(changedBy || '') });
            await existing.save();
            updatedMeters.push(existing);
        } else {
            const created = await new meter({ apartmentId: apartment._id, meterType, ...values }).save();
            if (!apartment.meters.some((id) => String(id) === String(created._id))) apartment.meters.push(created._id);
            updatedMeters.push(created);
        }
    }
    await apartment.save();
    return { meters: updatedMeters, effectiveFrom, effectiveLabel: periodLabel(effectiveFrom) };
};

/** มิเตอร์ของหอ: อัตราที่ใช้กับบิลเดือนนี้ + การเปลี่ยนแปลงที่รอมีผล */
exports.getMeters = async (accountId, apartmentId = null) => {
    const apartment = await (apartmentId
        ? ApartmentSchemaModel.findOne({ _id: new mongoose.Types.ObjectId(apartmentId), owner: new mongoose.Types.ObjectId(accountId) })
        : ApartmentSchemaModel.findOne({ owner: new mongoose.Types.ObjectId(accountId) }).sort({ createdAt: 1 })
    ).populate('meters').select('meters -_id').lean();
    if (!apartment) return apartment;
    const nowKey = currentPeriodKey();
    return {
        ...apartment,
        currentPeriodLabel: periodLabel(nowKey),
        meters: (apartment.meters || []).map((m) => ({
            ...resolveMeter(m, nowKey),
            upcoming: upcoming(m.schedule, nowKey).map((e) => ({ ...e, effectiveLabel: periodLabel(e.effectiveFrom) })),
        })),
    };
};
