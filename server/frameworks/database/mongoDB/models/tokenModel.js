const mongoose = require('mongoose');

/**
 * Refresh token (1 record = 1 token)
 * - เก็บเฉพาะ hash (sha256) ของ token ไม่เก็บตัวจริง
 * - family = 1 การล็อกอิน; ทุกครั้งที่ /refresh จะออก token ใหม่ใน family เดิม แล้วติด revokedAt ให้ตัวเก่า
 * - ถ้ามีคนใช้ token ที่ถูก revoke แล้ว (นอกช่วง grace) = token หลุด → ยกเลิกทั้ง family
 */
const tokenSchema = new mongoose.Schema({
    userId: { type: String, required: true, index: true },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
    tokenHash: { type: String, index: true },
    token: { type: String },            // legacy: record เก่าก่อนเปลี่ยนมาเก็บ hash
    family: { type: String, index: true },
    role: { type: String },
    lastUsedAt: { type: Date, default: Date.now },
    revokedAt: { type: Date },
    replacedBy: { type: String },       // tokenHash ของตัวที่มาแทน
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
});

// ลบ record อัตโนมัติเมื่อหมดอายุ
tokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Token', tokenSchema);
