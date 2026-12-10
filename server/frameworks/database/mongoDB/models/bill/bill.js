const mongoose = require('mongoose');
const { boolean } = require('zod');
const { Schema } = mongoose;


// ========== BILL CATEGORY SCHEMA ==========
const BillCategorySchema = new Schema({


    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Profile',
        required: true,
    },
    tenantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant',
        required: true,
    },
    categoryName: {
        type: String,
        required: true,
        trim: true
    },
    categoryGroup: {
        type: String, // parking, cleaning, garbage, internet, etc.
        default: 'other'
    },
    categoryCode: {
        type: String,

        trim: true
    },
    description: {
        type: String,
        trim: true
    },
    isActive: {
        type: Boolean,
        default: true
    },
    sortOrder: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
});

// ========== BILL SCHEMA ==========
const BillSchema = new Schema({
    apartment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Apartment',
        required: true,
    },
    slip: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'SlipUpload',
        // required: true,
    },
    billId: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    billNumber: {
        type: String,
        trim: true
    },
    tenant: {
        type: mongoose.Schema.ObjectId,
        ref: 'Tenant',
        required: true
    },
    roomNumber: String,
    fiscalYear: {
        type: Number,
        // required: true,
        min: 2500,
        max: 3000
    },
    billingPeriod: {
        month: {
            type: Number,
            required: true,
            min: 1,
            max: 12
        },
        year: {
            type: Number,
            required: true
        }
    },
    billDate: {
        type: Date,
        required: true,
        default: Date.now
    },
    dueDate: {
        type: Date,
        required: true
    },

    // รายการค่าใช้จ่าย
    items: [{
        itemId: {
            type: String,
            required: true
        },
        category: {
            type: mongoose.Schema.ObjectId,
            ref: 'BillCategory',
            required: true
        },
        categoryName: {
            type: String,
            required: true
        },
        description: {
            type: String,
            trim: true
        },
        quantity: {
            type: Number,
            default: 1,
            // min: 0
        },
        unitPrice: {
            type: Number,
            required: true,
            // min: 0
        },
        amount: {
            type: Number,
            required: true,
            // min: 0
        },
        unit: {
            type: String,
            default: 'รายการ'
        },
        previousUnit: {
            type: String,
            // required: true,
        },
        currentUnit: {
            type: String,
            // required: true,
        },
        // สำหรับติดตามการชำระแต่ละรายการ
        paidAmount: {
            type: Number,
            default: 0,
            // min: 0
        },
        remainingAmount: {
            type: Number,
            default: function () {
                return this.amount - this.paidAmount;
            }
        }
    }],

    paymentHistory: [{
        updatedAt: Date,
        updatedBy: String, // ผู้ให้เช่า
        paymentDate: Date,
        amount: Number,
        paymentId: String,
        paymentMethod: String,
        reference: String,
        paidBy: String, // ผู้ชำระ
        confirmedBy: String, // ผู้ confirm
        note: String,
        remainingAmount: Number
        // ข้อมูลหลักที่ต้องใช้บ่อย
    }],
    // จำนวนเงิน
    totalAmount: {
        type: Number,
        required: true,
        // min: 0
    },
    paidAmount: {
        type: Number,
        default: 0,
        // min: 0
    },
    penaltyAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    remainingAmount: {
        type: Number,
        default: function () {
            return (this.totalAmount + this.penaltyAmount) - this.paidAmount;
        }
    },
    excess: {
        type: Number,
        default: 0,

    },
    // สถานะ
    status: {
        type: String,
        // recalled = เจ้าของดึงบิลกลับเพื่อแก้ไข (ผู้เช่าจ่ายไม่ได้จนกว่าจะส่งใหม่)
        enum: ['pending', 'waiting', 'outstanding ', 'partial', 'paid', 'overdue', 'cancelled', 'unpaid', 'rejected', 'recalled'],
        default: 'pending'
    },
    // ---- การดึงกลับ / แก้ไข / ส่งใหม่ ----
    revision: {
        type: Number,
        default: 1,
    },
    recall: {
        at: Date,
        by: String,
        reason: { type: String, trim: true },
    },
    // ฉบับที่เคยส่งให้ผู้เช่า (เก็บตอนดึงกลับ)
    revisions: [{
        revision: Number,
        items: { type: Array, default: [] },
        totalAmount: Number,
        dueDate: Date,
        notes: String,
        sentAt: Date,
        recalledAt: Date,
        recalledBy: String,
        reason: String,
    }],
    resentAt: Date,
    // เงื่อนไขค่าปรับที่ล็อกไว้ตอนออกบิล (เจ้าของแก้ตั้งค่าทีหลัง ไม่กระทบบิลนี้)
    lateFeePolicy: {
        paymentDueDate: Number,
        lateFeePerDay: Number,
        maxLateFee: Number,
    },
    // เจ้าของลด/ยกเว้นค่าปรับของบิลนี้ (ล็อกค่าปรับไว้ที่ amount ไม่นับเพิ่มอีก)
    lateFeeOverride: {
        amount: Number,
        original: Number,   // ค่าปรับตามสูตร ณ ตอนแก้
        reason: { type: String, trim: true },
        by: String,
        at: Date,
    },
    // ยกเลิกบิล (เช่น ผู้เช่าย้ายออกโดยไม่ชำระ) — ยอดที่ค้างถูกตัดเป็นหนี้สูญ
    cancel: {
        at: Date,
        by: String,
        reason: { type: String, trim: true },
        writtenOff: Number,
    },
    isCheckPayment: {
        type: String,
        enum: ['noting', 'waiting'],
        default: 'noting'
    },
    // ลายเซ็นข้อมูลสำคัญของบิล (adapters/services/billIntegrity.js) — กันการแก้ยอดในฐานข้อมูลโดยตรง
    integrity: {
        sig: String,
        v: Number,
        signedAt: Date,
        backfilled: Boolean,
    },

    // ข้อมูลเพิ่มเติม
    notes: {
        type: String,
        trim: true
    },
    attachments: {
        type: String // URLs ของไฟล์แนบ
    },

    // Audit fields
    createdBy: {
        type: String,
        required: true
    },
    updatedBy: {
        type: String
    }
}, {
    timestamps: true
});

// ========== PAYMENT SCHEMA ==========
const PaymentSchema = new Schema({
    paymentId: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    receiptCode: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    apartment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Apartment',
        required: true,
    },
    bill: {
        type: mongoose.Schema.ObjectId,
        ref: 'Bill',
        required: true
    },
    tenant: {
        type: mongoose.Schema.ObjectId,
        ref: 'Tenant',
        required: true
    },

    // ข้อมูลการชำระ
    paymentDate: {
        type: Date,
        required: true,
        default: Date.now
    },
    amount: {
        type: Number,
        required: true,
        min: 0
    },
    penaltyAmount: {
        type: Number,
        required: true,
        min: 0
    },
    totalAmount: {
        type: Number,
        required: true,
        min: 0
    },
    // ข้อมูลเพิ่มเติม
    paidAmount: {
        type: Number,
        default: 0,
        // min: 0
    },
    paymentMethod: {
        type: String,
        enum: ['cash', 'transfer', 'card', 'cheque'],
        required: true
    },
    paymentStatus: {
        type: String,
        // reversed = เจ้าของหอยกเลิกการยืนยันการชำระ (ย้อนยอดออกจากบิลแล้ว)
        enum: ['pending', 'waiting', 'outstanding ', 'outstanding', 'rejected', 'cancelled', 'completed', 'failed', 'refunded', 'reversed'],
        default: 'completed'
    },
    // ใครยืนยันการชำระ (บัญชีผู้ใช้ / ระบบตรวจสลิปอัตโนมัติ)
    confirmedBy: String,
    confirmedAt: Date,
    confirmedAuto: Boolean,
    // บัญชีของหอที่รับเงินรายการนี้ (ใช้ทำรายงานรายรับแยกบัญชี)
    receivedTo: {
        bankId: { type: Schema.Types.ObjectId, ref: 'bank' },
        bankKey: String,
        accountNumber: String,
        accountName: String,
        source: { type: String, enum: ['manual', 'auto'] },
    },
    // ยกเลิกการยืนยัน (ย้อนบิล)
    reversal: {
        at: Date,
        by: String,
        reason: String,
        amount: Number,
    },

    // รายละเอียดการชำระ
    description: {
        type: String,
        trim: true
    },
    reference: {
        type: String,
        trim: true // เลขที่อ้างอิง สำหรับ transfer
    },
    // ประวัติการชำระเพิ่มเติม (สำหรับแบ่งจ่าย)

    // การชำระแต่ละรายการ
    paidItems: [{
        itemId: {
            type: String,
            required: true
        },
        categoryName: {
            type: String,
            required: true
        },
        paidAmount: {
            type: Number,
            required: true,
            // min: 0
        }
    }],

    notes: {
        type: String,
        trim: true
    },
    attachments: {
        type: String // ใบเสร็จ, slip การโอน
    },
    isConfirm: {
        type: Boolean,
        default: false
    },

    // ผลการตรวจสลิปอัตโนมัติ (ถ้าหอเปิดใช้) — passed = ระบบยืนยันให้แล้ว, review = ส่งให้เจ้าของหอตรวจ,
    // rejected = ระบบปฏิเสธให้แล้ว (ไม่ใช่บัญชีของหอ / สลิปซ้ำ ฯลฯ)
    slipCheck: {
        status: { type: String, enum: ['passed', 'review', 'rejected'] },
        reasons: [String],
        checkedAt: Date,
        transRef: String,
        slipAmount: Number,
        receiverName: String,
        senderName: String,
        receiverAccount: String,
        senderAccount: String,
        transDate: String,
        transTime: String,
        sendingBank: String,
        receivingBank: String,
        tampered: Boolean, // บิลถูกแก้นอกระบบ (ลายเซ็นไม่ตรง) → ห้ามอนุมัติ
    },

    // Audit fields
    createdBy: {
        type: String,
        required: true
    },
    updatedBy: {
        type: String
    }
}, {
    timestamps: true
});

// ========== PAYMENT INSTALLMENT SCHEMA ==========
const PaymentInstallmentSchema = new Schema({
    installmentId: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    bill: {
        type: mongoose.Schema.ObjectId,
        ref: 'Bill',
        required: true
    },
    tenant: {
        type: mongoose.Schema.ObjectId,
        ref: 'Tenant',
        required: true
    },

    // ข้อมูลงวด
    installmentNumber: {
        type: Number,
        required: true,
        min: 1
    },
    totalInstallments: {
        type: Number,
        required: true,
        min: 1
    },
    dueDate: {
        type: Date,
        required: true
    },
    amount: {
        type: Number,
        required: true,
        min: 0
    },

    // สถานะและการชำระ
    status: {
        type: String,
        enum: ['pending', 'paid', 'overdue'],
        default: 'pending'
    },
    payment: {
        type: mongoose.Schema.ObjectId,
        ref: 'Payment'
    },
    paidDate: {
        type: Date
    }
}, {
    timestamps: true
});

// ========== SYSTEM SETTING SCHEMA ==========
const SystemSettingSchema = new Schema({
    settingKey: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    settingValue: {
        type: String,
        required: true
    },
    dataType: {
        type: String,
        enum: ['string', 'number', 'boolean', 'date'],
        default: 'string'
    },
    description: {
        type: String,
        trim: true
    },
    isActive: {
        type: Boolean,
        default: true
    },
    updatedBy: {
        type: String,
        required: true
    }
}, {
    timestamps: { createdAt: false, updatedAt: true }
});

// ========== SEQUENCE SCHEMA ==========
const SequenceSchema = new Schema({
    sequenceType: {
        type: String,
        required: true,
        enum: ['bill', 'payment', 'receipt', 'installment']
    },
    currentValue: {
        type: Number,
        required: true,
        default: 1
    },
    prefix: {
        type: String,
        default: ''
    },
    suffix: {
        type: String,
        default: ''
    },
    year: {
        type: Number,
        required: true
    }
}, {
    timestamps: { createdAt: false, updatedAt: true }
});

// ========== INDEXES ==========

// User indexes
// UserSchema.index({ userId: 1 });
// UserSchema.index({ phone: 1 });
// UserSchema.index({ email: 1 });
// UserSchema.index({ isActive: 1 });

// Bill Category indexes

BillCategorySchema.index({ isActive: 1, sortOrder: 1 });
BillCategorySchema.index({ owner: 1, categoryName: 1 }, { unique: true });

// Bill indexes
BillSchema.index({ billId: 1 });
BillSchema.index({ user: 1, fiscalYear: 1 });
BillSchema.index({ billDate: 1 });
BillSchema.index({ dueDate: 1 });
BillSchema.index({ status: 1 });
BillSchema.index({ fiscalYear: 1, status: 1 });
BillSchema.index({ apartment: 1, 'billingPeriod.year': 1, 'billingPeriod.month': 1 });

// Payment indexes
PaymentSchema.index({ paymentId: 1 });
PaymentSchema.index({ receiptCode: 1 });
PaymentSchema.index({ bill: 1 });
PaymentSchema.index({ user: 1, paymentDate: 1 });
PaymentSchema.index({ paymentDate: 1 });
PaymentSchema.index({ paymentStatus: 1 });

// Payment Installment indexes
PaymentInstallmentSchema.index({ installmentId: 1 });
PaymentInstallmentSchema.index({ bill: 1, installmentNumber: 1 });
PaymentInstallmentSchema.index({ user: 1, dueDate: 1 });
PaymentInstallmentSchema.index({ status: 1, dueDate: 1 });

// System Setting indexes
SystemSettingSchema.index({ settingKey: 1 });
SystemSettingSchema.index({ isActive: 1 });

// Sequence indexes
SequenceSchema.index({ sequenceType: 1, year: 1 });

// ========== MIDDLEWARE ==========

// Pre-save middleware สำหรับ Bill
BillSchema.pre('save', function (next) {
    // คำนวณ remainingAmount
    this.remainingAmount = (this.totalAmount + this.penaltyAmount) - this.paidAmount;

    // อัพเดท status ตามยอดเงิน
    const totalDue = this.totalAmount + this.penaltyAmount;

    if (this.paidAmount === 0) {
        this.status = 'pending';
    } else if (this.paidAmount < totalDue) {
        this.status = 'partial';
    } else if (this.paidAmount >= totalDue) {
        this.status = 'paid';
    }

    // ตรวจสอบ overdue
    if (this.status !== 'paid' && new Date() > this.dueDate) {
        this.status = 'overdue';
    }

    next();
});
// BillSchema.pre(['findOneAndUpdate', 'updateOne', 'updateMany'], function (next) {
//     const update = this.getUpdate();

//     // ถ้าไม่ใช่ pipeline (ยังเป็น {} อยู่)
//     if (!Array.isArray(update)) {
//         const $set = update.$set || {};

//         const needsCalc =
//             $set.penaltyAmount !== undefined ||
//             $set.paidAmount !== undefined ||
//             $set.totalAmount !== undefined;

//         if (needsCalc) {
//             this.setUpdate([
//                 {
//                     $set: {
//                         ...$set,
//                         remainingAmount: {
//                             $subtract: [
//                                 { $add: ['$totalAmount', '$penaltyAmount'] },
//                                 '$paidAmount'
//                             ]
//                         }
//                     }
//                 }
//             ]);
//         }
//     }

//     next();
// });

BillSchema.pre(['findOneAndUpdate', 'updateOne', 'updateMany'], async function (next) {
    const update = this.getUpdate();
    if (Array.isArray(update)) return next(); // pipeline → ข้าม

    const $set = update.$set || {};
    const query = this.getQuery();
    const bill = await this.model.findOne(query);

    const totalAmount = $set.totalAmount ?? bill.totalAmount ?? 0;
    const penaltyAmount = $set.penaltyAmount ?? bill.penaltyAmount ?? 0;
    const paidAmount = $set.paidAmount ?? bill.paidAmount ?? 0;

    const remainingAmount = totalAmount + penaltyAmount - paidAmount;

    this.setUpdate({
        ...update,
        $set: {
            ...$set,
            remainingAmount
        }
    });

    next();
});

// Pre-save middleware สำหรับ Payment
PaymentSchema.pre('save', function (next) {
    // สร้าง paymentId อัตโนมัติถ้าไม่มี
    if (!this.paymentId) {
        this.paymentId = `PAY - ${new Date().getFullYear()} -${Date.now()}`;
    }

    // สร้าง receiptCode อัตโนมัติถ้าไม่มี
    if (!this.receiptCode) {
        this.receiptCode = `REC - ${Date.now()}`;
    }

    next();
});

// ========== VIRTUAL FIELDS ==========

// Virtual สำหรับ Bill
BillSchema.virtual('isOverdue').get(function () {
    return this.status !== 'paid' && new Date() > this.dueDate;
});

BillSchema.virtual('paymentPercentage').get(function () {
    return this.totalAmount > 0 ? (this.paidAmount / this.totalAmount) * 100 : 0;
});


// Virtual สำหรับ Payment
PaymentSchema.virtual('isPending').get(function () {
    return this.paymentStatus === 'pending';
});

// ========== METHODS ==========

// Instance methods สำหรับ Bill
BillSchema.methods.addPayment = function (paymentData) {
    this.paidAmount += paymentData.amount;
    this.save();
};

BillSchema.methods.getUnpaidAmount = function () {
    return this.totalAmount - this.paidAmount;
};

// Static methods สำหรับ Bill
BillSchema.statics.findOverdue = function () {
    return this.find({
        status: { $in: ['pending', 'partial'] },
        dueDate: { $lt: new Date() }
    });
};

BillSchema.statics.findByFiscalYear = function (year) {
    return this.find({ fiscalYear: year });
};

// ========== MODELS ==========

const BillCategory = mongoose.model('BillCategory', BillCategorySchema);
const Bill = mongoose.model('Bill', BillSchema);
const Payment = mongoose.model('Payment', PaymentSchema);
const PaymentInstallment = mongoose.model('PaymentInstallment', PaymentInstallmentSchema);
const SystemSetting = mongoose.model('SystemSetting', SystemSettingSchema);
const Sequence = mongoose.model('Sequence', SequenceSchema);

module.exports = {
    // User,
    BillCategory,
    Bill,
    Payment,
    PaymentInstallment,
    SystemSetting,
    Sequence
};

// ========== HELPER FUNCTIONS ==========

// ฟังก์ชันสำหรับสร้าง sequence number
async function getNextSequence(sequenceType, year = new Date().getFullYear()) {
    const sequence = await Sequence.findOneAndUpdate(
        { sequenceType, year },
        { $inc: { currentValue: 1 } },
        { new: true, upsert: true }
    );

    return `${sequence.prefix}${year} -${sequence.currentValue.toString().padStart(3, '0')}${sequence.suffix}`;
}

// ฟังก์ชันสำหรับสร้าง billId
async function generateBillId(fiscalYear) {
    return await getNextSequence('bill', fiscalYear);
}

// ฟังก์ชันสำหรับสร้าง paymentId
async function generatePaymentId(year = new Date().getFullYear()) {
    return await getNextSequence('payment', year);
}

module.exports.helpers = {
    getNextSequence,
    generateBillId,
    generatePaymentId
};
