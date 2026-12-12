const mongoose = require('mongoose');

// แบบ Rich Menu ของหอ (ร่าง) + เมนูที่เผยแพร่ขึ้น LINE แล้ว
const schema = new mongoose.Schema({
    apartmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment', required: true, unique: true },
    design: { type: mongoose.Schema.Types.Mixed },   // ดู layout.normalizeDesign
    published: {
        richMenuId: String,
        at: Date,
        design: mongoose.Schema.Types.Mixed,
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
}, { timestamps: true });

module.exports = mongoose.models.RichMenuDesign || mongoose.model('RichMenuDesign', schema);
