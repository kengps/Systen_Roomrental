import mongoose, { Schema, model } from 'mongoose';

const ApartmentSchema = new Schema(
    {
        owner: {
            type: mongoose.Schema.ObjectId,
            ref: 'Account',
            required: true
        },
        apartmentName: {
            type: String,
            required: true,
        },
        apartmentType: {
            type: String,
        },

        // ไม่บังคับตอนสร้าง (หอที่สมัครทดลองใช้ยังไม่มีที่อยู่) ให้ไปกรอกในหน้าข้อมูลหอพัก
        addressLine: {
            type: String,
        },
        province: {
            type: String,
        },
        amphure: {
            type: String,
        },
        tambon: {
            type: String,
        },
        zipCode: {
            type: Number,
        },

        phones: [
            {
                type: {
                    type: String,
                    enum: ['office', 'mobile', 'home', 'fax'],
                    default: 'office',
                },
                number: {
                    type: String,

                },
            }
        ],

        billingSettings: {
            cutoffDate: {
                type: Number,
                default: 27,
                min: 1,
                max: 31,
                comment: 'วันที่ตัดรอบเดือน'
            },
            paymentDueDate: {
                type: Number,
                default: 5,
                min: 1,
                max: 31,
                comment: 'วันที่กำหนดชำระ'
            },
            lateFeePerDay: {
                type: Number,
                default: 100,
                comment: 'ค่าปรับล่าช้าต่อวัน'
            },
            maxLateFee: {
                type: Number,
                default: 0,
                min: 0,
                comment: 'เพดานค่าปรับต่อบิล (0 = ไม่จำกัด)'
            },
        },
        // ชำระออนไลน์ (Payment Gateway) — ใช้เมื่อระบบเปิดบริการ ดู adapters/services/paymentGateway.js
        paymentGateway: {
            enabled: { type: Boolean, default: false },
            feePolicy: { type: String, enum: ['owner', 'tenant'], default: 'owner' }, // ใครจ่ายค่าธรรมเนียม
        },
        // สัญญาเช่า: ครบระยะแล้ว continue = สัญญาเดิมมีผลต่อเนื่อง ย้ายออกได้ทุกเมื่อ (ค่าเริ่มต้น)
        //                         renew    = ต้องต่อสัญญาฉบับใหม่
        contractSettings: {
            afterEnd: { type: String, enum: ['continue', 'renew'], default: 'continue' },
        },
        // แจ้งเตือนทาง Telegram (ค่าเริ่มต้นดู adapters/services/telegramNotify.js DEFAULT_SETTINGS)
        notifySettings: {
            billIssued: Boolean,
            paymentResult: Boolean,
            billChanges: Boolean,
            remindBeforeDays: { type: [Number], default: undefined },
            remindOnDueDate: Boolean,
            overdueEnabled: Boolean,
            overdueEveryDays: Number,
            overdueMaxTimes: Number,
            sendHour: Number,
            ownerNewSlip: Boolean,
            ownerAutoConfirmed: Boolean,
            ownerRepair: Boolean,
            repairUpdates: Boolean,
            announcements: Boolean,
            channels: {
                line: { type: Boolean, default: true },
                telegram: { type: Boolean, default: true },
            },
        },
        meters: [
            {
                type: mongoose.Schema.ObjectId,
                ref: 'Meter',
            }
        ],
        services: [
            {
                name: {
                    type: String,
                    required: true,
                },
                enabled: {
                    type: Boolean,
                    default: true,
                },
                // ใช้กับทุกห้อง: ทุกผู้เช่าที่กำลังเช่าได้บริการนี้ในบิลอัตโนมัติ (ไม่ต้องเพิ่มทีละห้อง)
                applyToAll: {
                    type: Boolean,
                    default: false,
                },
                price: {
                    type: Number,
                    default: 0,
                },
                unit: {
                    type: String,
                    enum: ['monthly', 'daily', 'onetime'],
                    default: 'monthly',
                },
                description: {
                    type: String,
                },
                // เปลี่ยนราคาตามรอบบิล (price = ราคาตั้งต้นก่อนมีการเปลี่ยน) ดู adapters/services/ratePeriods.js
                priceSchedule: [{
                    _id: false,
                    effectiveFrom: { type: Number, required: true },
                    price: { type: Number, required: true, min: 0 },
                    changedAt: Date,
                    changedBy: String,
                }],
            }
        ],
        isSlipCheckEnabled: {
            type: Boolean,
            default: false
        },
        img: {
            type: String,
            default: ""
        },
        domain: {
            type: String,
            default: ""
        },
        // ชื่อลิงก์ของหอ (ใช้แทน domain): /auth/login?h=<slug> → หน้า login แสดงรูปของหอนี้
        slug: {
            type: String,
            trim: true,
            lowercase: true,
            unique: true,
            sparse: true,
        },

        createdAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        timestamps: true,
    }
);


ApartmentSchema.index({ owner: 1 });
ApartmentSchema.index({ _id: 1, owner: 1 });
ApartmentSchema.index({ apartmentName: 1, owner: 1 });
ApartmentSchema.index({ "addressLine": "text", "apartmentName": "text" });



// Virtual fields
ApartmentSchema.virtual('fullAddress').get(function () {
    return `${this.addressLine}, ${this.tambon}, ${this.amphure}, ${this.province} ${this.zipCode}`;
});
export const ApartmentSchemaModel = model('Apartment', ApartmentSchema);


