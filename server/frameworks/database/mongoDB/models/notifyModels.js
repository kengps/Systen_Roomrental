const mongoose = require('mongoose')

// ประวัติการส่งแจ้งเตือน (Telegram) — แสดงในหน้า "ประวัติการแจ้งเตือน" ของเจ้าของหอ
const notifyLogSchema = new mongoose.Schema({
    apartmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment', index: true },
    channel: { type: String, default: 'telegram' },
    kind: { type: String, index: true },          // bill_generated, bill_due_reminder, announcement, ...
    recipientType: { type: String, enum: ['tenant', 'staff'], default: 'tenant' },
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant' },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
    recipientName: String,
    roomNumber: String,
    socialId: String,
    billId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill' },
    announcementId: { type: mongoose.Schema.Types.ObjectId, ref: 'Announcement' },
    text: String,
    status: { type: String, enum: ['sent', 'failed', 'skipped'], index: true },
    error: String,
}, { timestamps: true })
notifyLogSchema.index({ apartmentId: 1, createdAt: -1 })
// เก็บย้อนหลัง 180 วัน
notifyLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 })

// กันส่งซ้ำ: เตือนบิลหนึ่งใบแต่ละแบบได้ครั้งเดียว (key เช่น "<billId>:before:3")
const notifyMarkSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
}, { timestamps: true })
notifyMarkSchema.index({ createdAt: 1 }, { expireAfterSeconds: 400 * 24 * 60 * 60 })

const NotifyLog = mongoose.models.NotifyLog || mongoose.model('NotifyLog', notifyLogSchema)
const NotifyMark = mongoose.models.NotifyMark || mongoose.model('NotifyMark', notifyMarkSchema)

module.exports = { NotifyLog, NotifyMark }
