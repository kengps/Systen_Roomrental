const mongoose = require('mongoose');
const { Schema } = mongoose;

/** คำสั่งซื้อ/ต่ออายุแพ็กเกจ: เจ้าของหอโอนเงิน + แนบสลิป → Developer ตรวจแล้วอนุมัติ */
const subscriptionOrderSchema = new Schema({
    owner: { type: Schema.Types.ObjectId, ref: 'Account', required: true, index: true },
    plan: { type: String, enum: ['basic', 'standard', 'pro'], required: true },
    cycle: { type: String, enum: ['monthly', 'yearly'], required: true },
    amount: { type: Number, required: true },
    slip: { key: String, url: String },
    note: { type: String, trim: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'cancelled'], default: 'pending', index: true },
    review: {
        by: { type: Schema.Types.ObjectId, ref: 'Account' },
        at: Date,
        note: String,
        periodStart: Date,
        periodEnd: Date,
    },
}, { timestamps: true });

module.exports = mongoose.models.SubscriptionOrder || mongoose.model('SubscriptionOrder', subscriptionOrderSchema);
