const mongoose = require('mongoose')

// LINE Official Account ของหอ (หอละ 1 OA) — ใช้ส่งแจ้งเตือนผ่าน Messaging API
const lineChannelSchema = new mongoose.Schema({
    apartmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment', required: true, unique: true },
    channelSecret: { type: String, required: true },
    accessToken: { type: String, required: true },
    basicId: String,        // @xxxx (ใช้ทำลิงก์เพิ่มเพื่อน/ส่งข้อความ)
    displayName: String,
    pictureUrl: String,
    botUserId: String,
    webhookUrl: String,
    webhookSetAt: Date,
    enabled: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
}, { timestamps: true })

module.exports = mongoose.models.LineChannel || mongoose.model('LineChannel', lineChannelSchema)
