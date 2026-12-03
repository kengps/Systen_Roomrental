const mongoose = require('mongoose');

/**
 * เลขมิเตอร์น้ำ/ไฟของแต่ละห้อง "ต่อรอบบิล" (นำเข้าจาก Excel / อ่านจากรูป / กรอกเอง)
 * หน้าออกบิลดึงไปเติมให้อัตโนมัติ — ไม่เขียนทับเลขล่าสุดของห้องจนกว่าจะออกบิล
 * periodKey = ปี(พ.ศ.)×12 + (เดือน−1)  (ดู adapters/services/ratePeriods.js)
 */
const readingPair = { previous: { type: Number, min: 0 }, current: { type: Number, min: 0 } };

const meterReadingSchema = new mongoose.Schema({
    apartmentId: { type: mongoose.Schema.ObjectId, ref: 'Apartment', required: true },
    room: { type: mongoose.Schema.ObjectId, ref: 'Room', required: true },
    roomNumber: { type: String, trim: true },
    periodKey: { type: Number, required: true },
    month: Number,
    year: Number,
    water: readingPair,
    electric: readingPair,
    source: { type: String, enum: ['excel', 'image', 'manual'], default: 'manual' },
    createdBy: String,
    updatedBy: String,
}, { timestamps: true });

meterReadingSchema.index({ room: 1, periodKey: 1 }, { unique: true });
meterReadingSchema.index({ apartmentId: 1, periodKey: 1 });

module.exports = mongoose.model('MeterReading', meterReadingSchema);
