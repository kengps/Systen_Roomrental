const mongoose = require('mongoose');
const { Schema } = mongoose;

/**
 * สัญญาเช่า — แยกจากตัวผู้เช่า ผู้เช่า 1 คนมีได้หลายฉบับ (ต่อสัญญา)
 *  active    : ใช้งานอยู่
 *  renewed   : ถูกแทนด้วยฉบับต่อสัญญา (renewedTo)
 *  ended     : สิ้นสุดแล้ว (ย้ายออก / ยุติก่อนกำหนด / หมดอายุแล้วไม่ต่อ)
 *  cancelled : ยกเลิก (สร้างผิด)
 */
const contractSchema = new Schema({
    contractNumber: { type: String, trim: true, index: true },
    apartmentId: { type: Schema.Types.ObjectId, ref: 'Apartment', index: true },
    owner: { type: Schema.Types.ObjectId, ref: 'Account' },
    room: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    tenant: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },

    // ข้อมูล ณ วันทำสัญญา (ไม่เปลี่ยนตามข้อมูลผู้เช่า/ห้องภายหลัง)
    snapshot: {
        tenantName: String,
        phone: String,
        nationalId: String,
        address: String,
        roomNumber: String,
        floor: Number,
    },

    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    durationMonths: { type: Number, min: 0 },
    monthlyRent: { type: Number, min: 0, default: 0 },
    deposit: { type: Number, min: 0, default: 0 },
    terms: { type: String, trim: true },
    remarks: { type: String, trim: true },

    status: { type: String, enum: ['active', 'renewed', 'ended', 'cancelled'], default: 'active', index: true },
    renewedFrom: { type: Schema.Types.ObjectId, ref: 'Contract' },
    renewedTo: { type: Schema.Types.ObjectId, ref: 'Contract' },
    ended: { at: Date, reason: String, by: { type: Schema.Types.ObjectId, ref: 'Account' } },
    backfilled: { type: Boolean, default: false },
    autoRenewed: { type: Boolean, default: false }, // ฉบับนี้ระบบต่อให้อัตโนมัติ
    createdBy: { type: Schema.Types.ObjectId, ref: 'Account' },
}, { timestamps: true });

contractSchema.index({ apartmentId: 1, status: 1, endDate: 1 });

module.exports = mongoose.models.Contract || mongoose.model('Contract', contractSchema);
