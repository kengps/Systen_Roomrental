const mongoose = require('mongoose')


const Profile = mongoose.Schema({

    username: {
        type: String,
        required: true, // ห้ามใส่ค่าว่าง ต้องกรอกข้อมูลเสมอ
        unique: true
    },
    password: {
        type: String,
    },
    role: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Role',
    },
    enabled: {
        type: Boolean,
        default: true,
    },
    ipAddress: String,
    picture: String,
    parent: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Account',
    },
    apartmentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Apartment',
        index: true,
    },
    lineage: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Account',
    }],
    lastLogin: {
        type: Date,
        default: Date.now,
    },
    // ทดลองใช้ (เฉพาะบัญชีเจ้าของที่สมัครเอง): plan 'trial' + วันหมดอายุ
    // ไม่มี plan = บัญชีเดิม/ลูกค้าจริง ใช้งานได้ปกติ
    plan: {
        type: String,
        enum: ['trial', 'paid'],
    },
    trialEndsAt: Date,
    signupInfo: {
        name: String,
        phone: String,
        email: String,
    },
}, { timestamps: true })

module.exports = mongoose.model('Account', Profile)


// Profile.index({ _id: 1 })