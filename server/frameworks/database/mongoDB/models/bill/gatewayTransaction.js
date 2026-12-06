const mongoose = require('mongoose')

// รายการชำระผ่าน Payment Gateway (เตรียมไว้ — ใช้เมื่อเปิดบริการ)
const gatewayTransactionSchema = new mongoose.Schema({
    apartmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment', required: true, index: true },
    billId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', required: true, index: true },
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
    provider: { type: String, required: true },
    method: { type: String },                         // promptpay / card / mobile_banking
    amount: { type: Number, required: true, min: 0 },
    fee: { type: Number, default: 0 },
    currency: { type: String, default: 'THB' },
    status: { type: String, enum: ['pending', 'paid', 'failed', 'expired', 'refunded'], default: 'pending', index: true },
    providerRef: { type: String, index: true },       // charge/transaction id ของผู้ให้บริการ
    reference: { type: String, unique: true, sparse: true }, // เลขอ้างอิงของเราเอง
    redirectUrl: String,
    expiresAt: Date,
    paidAt: Date,
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' }, // การชำระที่บันทึกเข้าบิลแล้ว
    raw: { type: mongoose.Schema.Types.Mixed },       // ข้อมูลจากผู้ให้บริการ (ไว้ตรวจย้อนหลัง)
}, { timestamps: true })

module.exports = mongoose.models.GatewayTransaction || mongoose.model('GatewayTransaction', gatewayTransactionSchema)
