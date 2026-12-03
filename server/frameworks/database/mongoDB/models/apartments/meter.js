const mongoose = require('mongoose');

const meterConfigSchema = new mongoose.Schema({
    apartmentId: {
        type: mongoose.Schema.ObjectId,
        ref: 'Apartment',
        required: true,
    },
    meterType: {
        type: String,
        enum: ['water', 'electric'],
        required: true,
    },
    flatRate: {
        type: Number,
        default: 0,
    },
    rate: {
        type: Number,
        default: 0,
    },
    otherMethodName: String,
    otherMethodDetail: String,

    billingType: {
        type: String,
        enum: ['flatRate', 'perUnit', 'other'],
        required: true,
        default: 'perUnit',
    },
    // การเปลี่ยนวิธีคิด/อัตรา ตามรอบบิล (ค่าบนสุดของเอกสาร = อัตราตั้งต้นก่อนมีการเปลี่ยน)
    // effectiveFrom = ปี(พ.ศ.)×12 + (เดือน−1) ของรอบบิลแรกที่ใช้ (ดู adapters/services/ratePeriods.js)
    schedule: [{
        _id: false,
        effectiveFrom: { type: Number, required: true },
        billingType: { type: String, enum: ['flatRate', 'perUnit', 'other'], required: true },
        rate: Number,
        flatRate: Number,
        otherMethodName: String,
        otherMethodDetail: String,
        changedAt: Date,
        changedBy: String,
    }],
}, {
    timestamps: true,
});

module.exports = mongoose.model('Meter', meterConfigSchema);
