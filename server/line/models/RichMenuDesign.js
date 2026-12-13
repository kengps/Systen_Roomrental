const mongoose = require('mongoose');

/**
 * แบบ Rich Menu ของหอ แยกตามกลุ่มผู้ใช้ (audience)
 *  - guest  = คนทั่วไป / ยังไม่ผูกบัญชี → ตั้งเป็นเมนูหลักของ OA
 *  - tenant = ผู้เช่าที่ผูก LINE แล้ว     → ผูกเมนูให้รายคน
 *  - staff  = เจ้าของหอ/พนักงานที่ผูกแล้ว → ผูกเมนูให้รายคน
 * (เอกสารเก่าที่ไม่มี audience = guest)
 */
const AUDIENCES = ['guest', 'tenant', 'staff'];

const schema = new mongoose.Schema({
    apartmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Apartment', required: true },
    audience: { type: String, enum: AUDIENCES, default: 'guest' },
    design: { type: mongoose.Schema.Types.Mixed },   // ดู layout.normalizeDesign
    published: {
        richMenuId: String,
        at: Date,
        design: mongoose.Schema.Types.Mixed,
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
}, { timestamps: true });
schema.index({ apartmentId: 1, audience: 1 }, { unique: true });

const Model = mongoose.models.RichMenuDesign || mongoose.model('RichMenuDesign', schema);

// ครั้งแรกที่ใช้: เอกสารเก่า → guest และเปลี่ยน index (เดิม apartmentId unique ตัวเดียว)
let ready = null;
Model.ready = () => {
    if (!ready) {
        ready = (async () => {
            await Model.updateMany({ audience: { $exists: false } }, { $set: { audience: 'guest' } }).catch(() => {});
            await Model.syncIndexes().catch((e) => console.error('RichMenuDesign.syncIndexes:', e.message));
        })();
    }
    return ready;
};
Model.AUDIENCES = AUDIENCES;

module.exports = Model;
