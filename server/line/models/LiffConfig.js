const mongoose = require('mongoose');

// การตั้งค่า LIFF ของหอ (LINE Login channel ใต้ provider เดียวกับ LINE OA ของหอ)
const schema = new mongoose.Schema({
    apartmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment', required: true, unique: true },
    loginChannelId: { type: String, trim: true },   // ตัวเลข Channel ID ของ LINE Login
    liffId: { type: String, trim: true },           // {channelId}-{xxxx}
    // ถ้าใส่ Channel secret ไว้ ระบบสร้าง/แก้ LIFF app ให้เอง (ขนาด, endpoint, scope) ผ่าน LIFF Server API
    loginChannelSecret: { type: String, trim: true },
    liffSize: { type: String, enum: ['full', 'tall', 'compact'], default: 'full' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
}, { timestamps: true });

module.exports = mongoose.models.LiffConfig || mongoose.model('LiffConfig', schema);
