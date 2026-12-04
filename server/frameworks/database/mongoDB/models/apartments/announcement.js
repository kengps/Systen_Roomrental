const mongoose = require('mongoose')

// ประกาศของหอ: ผู้เช่าดูย้อนหลังได้, เลือกให้เป็น "ข้อความวิ่ง" ช่วงเวลาที่กำหนด, ส่ง Telegram ได้
const announcementSchema = new mongoose.Schema({
    apartmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    body: { type: String, trim: true, maxlength: 3000, default: '' },
    level: { type: String, enum: ['info', 'important', 'urgent'], default: 'info' },
    // ข้อความวิ่ง
    marquee: { type: Boolean, default: false },
    marqueeStart: Date,
    marqueeEnd: Date,
    // Telegram
    sendTelegram: { type: Boolean, default: false },
    telegramSentAt: Date,
    telegramResult: { sent: Number, failed: Number, skipped: Number },
    pinned: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
}, { timestamps: true })
announcementSchema.index({ apartmentId: 1, createdAt: -1 })

module.exports = mongoose.models.Announcement || mongoose.model('Announcement', announcementSchema)
