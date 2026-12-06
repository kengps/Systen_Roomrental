



const { default: mongoose } = require("mongoose");
const { default: NotificationModel } = require("../../frameworks/database/mongoDB/models/apartments/notifications");
const { Bill } = require("../../frameworks/database/mongoDB/models/bill/bill");
const slip = require("../../frameworks/database/mongoDB/models/bill/slip");
const { checkSlipOK } = require("../../frameworks/services/checkSlipOK");
const { generateKey } = require("../../frameworks/services/generateKey");
const { sendError } = require("../../frameworks/webserver/utils/responseMessage");
const { findBankNumber } = require("../repositories/apartment");
const Tenant = require("../../frameworks/database/mongoDB/models/tenant");
const { findOwner } = require("../repositories/register");
const { SubmitLogs } = require("../repositories/logactions/logactionsRepository");
const { checkManualSlip } = require("../services/slipVerify");



exports.saveSlip = async (data) => {
    try {
        // เช็ค slip ซ้ำ
        const slipIsExits = await slip.findOne({ transRef: data.data.transRef });





        if (slipIsExits) {
            return slipIsExits
            //  return sendError("ซ้ำ", "slip");
        }

        // ✅ ประกอบข้อมูลใหม่ให้ตรง schema
        const slipPayload = {
            apartment: data.apartment, // ส่งมาจาก request
            tenant: data.tenant,       // ส่งมาจาก request
            success: data.data.success,
            message: data.data.message,
            transRef: data.data.transRef,
            sendingBank: data.data.sendingBank,
            receivingBank: data.data.receivingBank,
            transDate: data.data.transDate,
            transTime: data.data.transTime,
            transTimestamp: data.data.transTimestamp,
            sender: data.data.sender,
            receiver: data.data.receiver,
            amount: data.data.amount,
            paidLocalAmount: data.data.paidLocalAmount,
            paidLocalCurrency: data.data.paidLocalCurrency,
            countryCode: data.data.countryCode,
            transFeeAmount: data.data.transFeeAmount,
            ref1: data.data.ref1,
            ref2: data.data.ref2,
            ref3: data.data.ref3,
            toMerchantId: data.data.toMerchantId,
            qrcodeData: data.data.qrcodeData,
        };

        // ✅ Save
        const slipOK = new slip(slipPayload);

        const result = await slipOK.save();

        return result


    } catch (error) {
        throw error;
    }
}

// exports.saveSlips = async (c) => {
//     try {
//         const data = await c.req.json()


//         const result = await exports.saveSlips(data);

//         return c.json(result)

//     } catch (error) {
//         throw error
//     }

// }



exports.checkSlip = async (c) => {
    try {
        const { accountId, accountNumber, bankId, attachments, billId, tenant } = await c.req.json();

        if (!attachments) return c.json({ status: 400, message: 'รายการนี้ไม่มีรูปสลิปแนบมา' }, 400);

        // ขั้นตอนแรก ตรวจสอบข้อมูล API_KEY BRANCH_ID จากข้อมูล bank
        // หาตาม id ของบัญชีที่เลือกก่อน (แม่นกว่าเลขบัญชีที่อาจเก็บคนละรูปแบบ) แล้วค่อยหาตามเลขบัญชี
        let bank = null;
        if (bankId && mongoose.isValidObjectId(bankId)) bank = await mongoose.model('bank').findById(bankId).lean();
        if (!bank) bank = await findBankNumber(accountNumber);
        if (!bank) return c.json({ status: 404, message: 'ไม่พบบัญชีธนาคารที่เลือก กรุณาเลือกบัญชีใหม่' }, 404);
        const billDoc = await Bill.findById(billId).lean();
        if (billDoc?.apartment && bank.apartmentId && String(billDoc.apartment) !== String(bank.apartmentId)) {
            return c.json({ status: 400, message: 'บัญชีที่เลือกไม่ใช่บัญชีของหอนี้' }, 400);
        }
        if (!bank.API_KEY || !bank.BRANCH_ID) {
            return c.json({ status: 400, message: 'บัญชีนี้ยังไม่ได้ตั้ง API Key และ Branch ID ของ SlipOK จึงตรวจสลิปอัตโนมัติไม่ได้ (ตั้งได้ที่หน้าบัญชีธนาคาร) ระหว่างนี้ตรวจสลิปด้วยตาแล้วกดยืนยันการชำระได้เลย' }, 400);
        }


        // ขั้นตอนที่ 2 checkslip
        const result = await checkSlipOK(bank.API_KEY, bank.BRANCH_ID, attachments);



        // ขั้นตอนที่ 3 ตรวจผลเทียบกับบัญชีที่เลือก/บัญชีของหอ ยอด วันที่ และสลิปซ้ำ
        const data = result?.data || {};
        const aptBanks = billDoc?.apartment ? await mongoose.model('bank').find({ apartmentId: billDoc.apartment }).lean() : [];
        const existing = data.transRef ? await slip.findOne({ transRef: data.transRef }).select('_id').lean() : null;
        const usedByOtherBill = existing ? !!(await Bill.exists({ slip: existing._id, _id: { $ne: billId } })) : false;
        const outstanding = (Number(billDoc?.totalAmount) || 0) + (Number(billDoc?.penaltyAmount) || 0) - (Number(billDoc?.paidAmount) || 0);
        const validation = checkManualSlip({
            slip: data, selectedBank: bank, banks: aptBanks, expectedAmount: outstanding,
            billDate: billDoc?.billDate, billingPeriod: billDoc?.billingPeriod, usedByOtherBill,
        });

        // บิลถูกแก้นอกระบบ → ห้ามอนุมัติ
        const integrity = require('../services/billIntegrity');
        if (billDoc && integrity.verify(billDoc) === 'mismatch') {
            validation.ok = false;
            validation.blocking.unshift(integrity.TAMPER_MESSAGE);
            await integrity.alertTamper(billDoc, 'ตรวจสลิป');
        }

        // ขั้นตอนที่ 4 เก็บสลิปผูกกับบิล — เฉพาะที่ผ่าน (สลิปที่ไม่ใช่ของหอไม่ต้องจองเลขอ้างอิงไว้)
        let saved = null;
        if (validation.ok) {
            result.apartment = bank.apartmentId;
            result.tenant = tenant;
            saved = await exports.saveSlip(result);
            await Bill.findByIdAndUpdate({ _id: billId }, { $set: { slip: saved._id } });
        }

        // บันทึกประวัติไม่สำเร็จไม่ควรทำให้ผลตรวจสลิปหาย
        await SubmitLogs({
            ipAddress: '',
            action: "checkSlip",
            actor: accountId,
            details: { billId, transRef: data.transRef, ok: validation.ok, blocking: validation.blocking, warnings: validation.warnings },
        }).catch(() => {});

        const slipView = saved ? (saved.toObject ? saved.toObject() : saved) : { ...data };
        return c.json({ status: 201, message: 'check slip completed', slip: { ...slipView, validation } });
    } catch (error) {
        console.error("🚨 Controller error:", error);

        const statusCode = error.status || 400;
        return c.json(
            {
                status: statusCode,
                message: error.message || 'Unknown error',
                type: error.type || 'GENERAL'
            },
            statusCode
        );
    }
};


exports.fullkey = async (c) => {
    const start = Date.now(); // ⏱ เริ่มจับเวลา

    const key = generateKey();

    const end = Date.now(); // ⏱ จบเวลา
    const duration = end - start;

    return c.json({
        status: 201,
        message: 'check slip completed',
        key,
        duration: `${duration} ms`
    });
}




exports.getNotifications = async (c) => {

    try {
        const user = c.get('user') // ได้จาก authMiddleware

        const userId = user.id
        const userType = user.role



        const limit = Number(c.req.query('limit') || '10')
        const page = Number(c.req.query('page') || '1')
        const skip = (page - 1) * limit

        const [notifications, total, unreadCount] = await Promise.all([


            NotificationModel.find({
                'recipient.userId': userId,
                // 'recipient.tenantId': userId,
                'recipient.userType': userType,
            })
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),

            NotificationModel.countDocuments({
                'recipient.userId': userId,
                // 'recipient.tenantId': userId,
                'recipient.userType': userType,
            }),

            NotificationModel.countDocuments({
                'recipient.userId': userId,
                // 'recipient.tenantId': userId,
                'recipient.userType': userType,
                isRead: false,
            }),
        ])



        return c.json({
            success: true,
            data: {
                notifications,
                total,
                unreadCount,
            },
        })
    } catch (err) {
        console.error('getNotifications error:', err)
        return c.json({ success: false, message: 'Server error' }, 500)
    }
}
