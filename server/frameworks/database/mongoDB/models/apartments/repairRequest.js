const mongoose = require('mongoose')

// แจ้งซ่อม: ผู้เช่าแจ้ง → เจ้าของหอรับเรื่อง/นัด/ซ่อม → ผู้เช่ายืนยันว่าเรียบร้อย
const imageSchema = new mongoose.Schema({ key: String, url: String }, { _id: false })

const repairRequestSchema = new mongoose.Schema({
    apartmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment', required: true, index: true },
    number: { type: Number },                       // เลขเรื่องในหอ (#1, #2, ...)
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
    tenantName: String,
    roomNumber: String,

    category: {
        type: String,
        enum: ['electric', 'plumbing', 'aircon', 'door', 'furniture', 'internet', 'other'],
        default: 'other',
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    detail: { type: String, trim: true, maxlength: 2000, default: '' },
    urgency: { type: String, enum: ['normal', 'urgent'], default: 'normal' },
    availableTime: { type: String, trim: true, maxlength: 200, default: '' },
    images: { type: [imageSchema], default: [] },

    // open=รอรับเรื่อง, accepted=รับเรื่องแล้ว, in_progress=กำลังซ่อม, done=ซ่อมเสร็จ(รอผู้เช่ายืนยัน),
    // closed=เรียบร้อย, rejected=ไม่รับเรื่อง, cancelled=ผู้เช่ายกเลิก
    status: {
        type: String,
        enum: ['open', 'accepted', 'in_progress', 'done', 'closed', 'rejected', 'cancelled'],
        default: 'open',
        index: true,
    },
    scheduledAt: Date,
    technician: { type: String, trim: true, maxlength: 120, default: '' },
    rejectReason: { type: String, trim: true, maxlength: 500, default: '' },
    doneAt: Date,
    closedAt: Date,
    reopenCount: { type: Number, default: 0 },

    // ค่าใช้จ่าย: เจ้าของหอเลือกเองว่าเรียกเก็บจากผู้เช่าหรือไม่ (ถ้าเก็บ → เติมในบิลรอบถัดไปให้)
    cost: {
        amount: { type: Number, default: 0, min: 0 },
        chargeTenant: { type: Boolean, default: false },
        note: { type: String, trim: true, maxlength: 300, default: '' },
        billId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill' },
        billedAt: Date,
    },

    messages: [{
        by: { type: String, enum: ['tenant', 'staff'], required: true },
        accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
        name: String,
        text: { type: String, trim: true, maxlength: 1000, default: '' },
        images: { type: [imageSchema], default: [] },
        at: { type: Date, default: Date.now },
    }],
    timeline: [{
        _id: false,
        status: String,
        note: String,
        by: { type: String, enum: ['tenant', 'staff', 'system'] },
        at: { type: Date, default: Date.now },
    }],
}, { timestamps: true })

repairRequestSchema.index({ apartmentId: 1, status: 1, createdAt: -1 })
repairRequestSchema.index({ apartmentId: 1, number: 1 })

module.exports = mongoose.models.RepairRequest || mongoose.model('RepairRequest', repairRequestSchema)
