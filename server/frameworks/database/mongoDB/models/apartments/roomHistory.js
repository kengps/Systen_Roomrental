const mongoose = require('mongoose');
const { Schema } = mongoose;

/**
 * ประวัติของห้อง (ผูกกับห้อง ไม่ผูกกับผู้เช่า) — บันทึกแบบเพิ่มอย่างเดียว ไม่เขียนทับของเดิม
 *  move_in / move_out / room_change  : ผู้เช่าเข้า-ออก-ย้ายห้อง
 *  rent_change                       : เปลี่ยนค่าเช่า (from → to)
 *  meter_reading                     : บันทึกเลขมิเตอร์ของรอบ (from = เลขเดิม, to = เลขใหม่)
 *  meter_correction / rent_correction: แก้ตัวเลขที่กรอกผิด (from = ค่าที่ผิด, to = ค่าที่แก้)
 *  meter_set                         : ตั้งเลขมิเตอร์ล่าสุดของห้องเอง
 *  manual                            : เจ้าของกรอกย้อนหลังเอง (เดือนก่อนเริ่มใช้ระบบประวัติ)
 */
const roomHistorySchema = new Schema({
    room: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    apartmentId: { type: Schema.Types.ObjectId, ref: 'Apartment', index: true },
    type: {
        type: String, required: true,
        enum: ['move_in', 'move_out', 'room_change', 'rent_change', 'rent_correction',
            'meter_reading', 'meter_correction', 'meter_set', 'manual'],
    },
    at: { type: Date, default: Date.now },
    // รอบบิล (ปี พ.ศ.) ถ้ามี — ไม่มีจะใช้เดือนของ at
    period: { month: Number, year: Number },
    tenant: { type: Schema.Types.ObjectId, ref: 'Tenant' },
    tenantName: { type: String, trim: true },
    field: { type: String, enum: ['water', 'electric', 'rent', null], default: null },
    from: { type: Schema.Types.Mixed },
    to: { type: Schema.Types.Mixed },
    // สำหรับ manual: { tenantName, rent, water:{previous,current}, electric:{previous,current} }
    data: { type: Schema.Types.Mixed },
    note: { type: String, trim: true },
    by: { type: Schema.Types.ObjectId, ref: 'Account' },
    source: { type: String, trim: true },
}, { timestamps: true });

roomHistorySchema.index({ room: 1, at: -1 });

module.exports = mongoose.models.RoomHistory || mongoose.model('RoomHistory', roomHistorySchema);
