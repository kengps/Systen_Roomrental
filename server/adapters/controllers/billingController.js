const {NotificationService} = require("../../frameworks/database/mongoDB/models/apartments/notifications")
const {handleRequestError} = require("../../frameworks/webserver/utils/HOCHandelRequest")
const {
    getDataBillingRepo,
    BillingCategory,
    BillSave,
    updateMeter,
    updateMeterHistory
} = require("../repositories/billing/billingRepo")
const {
    ListBill,
    getListPayments,
    confirmBillAndPayment,
    cancelPayment,
    reversePayment
} = require("../repositories/billing/billingRepoII")
const billIntegrity = require("../services/billIntegrity")
const {loadAccount} = require("../../frameworks/webserver/middleware/scope")
const {SubmitLogs} = require("../repositories/logactions/logactionsRepository")
const {NotificationsRepository} = require("../repositories/noti")
const {findOwner} = require("../repositories/register")
const {Bill, Payment} = require("../../frameworks/database/mongoDB/models/bill/bill")
const mongoose = require("mongoose")
require("../../frameworks/database/mongoDB/models/apartments/banks")
const {ApartmentSchemaModel} = require("../../frameworks/database/mongoDB/models/apartments/apartment")
const {computeDueDate, normalizePolicy, lateFeeForBill} = require("../services/lateFee")
const {periodKey, currentPeriodKey, periodLabel, resolveMeter, resolveServicePrice} = require("../services/ratePeriods")
const Meter = require("../../frameworks/database/mongoDB/models/apartments/meter")
const {readingsByRoom} = require("../services/meterReadings")


exports.getDataBilling = handleRequestError(async (c) => {
    const {accountId} = await c.req.param()
    const {apartmentId, month, year} = await c.req.query()

    let ownerId = await findOwner(accountId)

    if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) {
        ownerId = accountId
    }


    const resultBill = await getDataBillingRepo(ownerId, apartmentId)


    // อัตราค่าน้ำ/ไฟ และราคาค่าบริการ "ของรอบบิลที่เลือก" (เปลี่ยนอัตราไว้ให้มีผลรอบหน้า → รอบนี้ยังเป็นอัตราเดิม)
    const key = periodKey({month, year}) ?? currentPeriodKey()

    if (resultBill?.apartment) {

        const apt = resultBill.apartment

        // กรอง null ออกก่อนใช้งาน
        apt.meters = (apt.meters || []).filter(Boolean).map((m) => resolveMeter(m, key))
        apt.services = (apt.services || []).filter((s) => s && s._id)

        const svc = new Map(apt.services.map((s) => [String(s._id), s]))
        const forAll = apt.services.filter((s) => s.applyToAll && s.enabled !== false)

        resultBill.tenants = (resultBill.tenants || []).filter(Boolean).map((t) => {
            const own = (t.serviceUsage || []).filter((u) => u && u._id).map((u) => ({
                ...u,
                price: resolveServicePrice(svc.get(String(u._id)) || u, key)
            }))
            const have = new Set(own.map((u) => String(u._id)))
            const extra = forAll.filter((s) => !have.has(String(s._id))).map((s) => ({
                _id: s._id, name: s.name, unit: s.unit, description: s.description, applyToAll: true,
                price: resolveServicePrice(s, key),
            }))
            return {...t, serviceUsage: [...own, ...extra]}
        })

        resultBill.period = {key, label: periodLabel(key)}

        // เลขมิเตอร์ที่นำเข้าไว้แล้วของรอบนี้ → หน้าออกบิลเติมให้เอง

        if (month && year) {
            const readings = await readingsByRoom(resultBill.apartment._id, {month, year})
            resultBill.tenants = resultBill.tenants.map((t) => {
                const r = readings.get(String(t.room?._id))
                return r ? {...t, meterReading: {water: r.water, electric: r.electric, source: r.source}} : t
            })
        }

        // ค่าซ่อมที่เจ้าของหอเลือกเก็บจากผู้เช่าและยังไม่เข้าบิล → หน้าออกบิลเติมเป็นรายการอื่นๆ ให้
        const {pendingRepairCharges} = require('./repairController')
        const repairs = await pendingRepairCharges(resultBill.apartment._id).catch(() => new Map())
        resultBill.tenants = resultBill.tenants.map((t) => {
            const list = repairs.get(String(t._id))
            return list?.length ? {...t, repairCharges: list} : t
        })
    }

    return c.json(resultBill)
})


exports.addBilling = handleRequestError(async (c) => {
    const {
        accountId,
        tenantId,
        roomNumber,
        apartmentId,
        billingPeriod,
        issueDate,
        dueDate,
        roomCharge,
        utilityCharges,
        otherCharges,
        discounts,
        subTotal,
        totalDiscount,
        totalAmount,
        status,
        repairIds,
    } = await c.req.json();

    // หา ownerId
    let ownerId = await findOwner(accountId);
    if (!ownerId || (Array.isArray(ownerId) && ownerId.length === 0)) {
        ownerId = accountId;
    }

    // วันครบกำหนด + เงื่อนไขค่าปรับ: server คิดเองจากการตั้งค่าของหอ ณ ตอนออกบิล แล้วล็อกไว้ในบิล
    // (ไม่เชื่อ issueDate/dueDate จากหน้าเว็บ; แก้ตั้งค่าทีหลังไม่กระทบบิลที่ออกไปแล้ว)
    const apt = await ApartmentSchemaModel.findById(apartmentId).select('billingSettings meters').lean();

    // อัตราค่าน้ำ/ไฟในบิลต้องตรงกับอัตราของรอบบิลนั้น (กันหน้าเว็บค้างอัตราเก่า/ใหม่ผิดรอบ)
    const key = periodKey(billingPeriod)
    if (key != null && Array.isArray(apt?.meters) && apt.meters.length) {
        const meters = await Meter.find({_id: {$in: apt.meters}}).lean()
        for (const [type, charge, name] of [['electric', utilityCharges?.electricity, 'ค่าไฟ'], ['water', utilityCharges?.water, 'ค่าน้ำ']]) {
            const m = meters.find((x) => x.meterType === type)
            if (!m || !charge) continue
            const r = resolveMeter(m, key)
            const ok = r.billingType === 'perUnit' ? Number(charge.rate) === Number(r.rate)
                : r.billingType === 'flatRate' ? Number(charge.flatRate) === Number(r.flatRate) : true
            if (!ok) {
                return c.json({
                    status: 409,
                    message: `${name}ในบิลไม่ตรงกับอัตราของรอบ ${periodLabel(key)} กรุณาโหลดหน้าออกบิลใหม่`
                })
            }
        }
    }
    const lateFeePolicy = normalizePolicy(apt?.billingSettings);
    const issuedAt = new Date();
    const serverDueDate = computeDueDate(billingPeriod, lateFeePolicy.paymentDueDate, issuedAt);

    try {
        // 1. บันทึก/อัปเดต Categories
        const saveBillCategory = await BillingCategory(ownerId, tenantId, roomCharge, otherCharges);


        if (!saveBillCategory.success) {
            return c.json({
                success: false,
                message: 'เกิดข้อผิดพลาดในการสร้าง Category',
                error: saveBillCategory.error
            });
        }

        // 2. บันทึก Bill
        const saveBill = await BillSave(
            accountId,
            ownerId,
            tenantId,
            roomNumber,
            apartmentId,
            billingPeriod,
            issuedAt,
            serverDueDate,
            roomCharge,
            utilityCharges,
            otherCharges,
            discounts,
            subTotal,
            totalDiscount,
            totalAmount,
            status,
            lateFeePolicy
        );

        // 3. อัปเดตมิเตอร์
        await updateMeter(accountId, tenantId, billingPeriod, utilityCharges);

        // 4. ค่าซ่อมที่รวมในบิลนี้ → ทำเครื่องหมายว่าเข้าบิลแล้ว (ไม่เติมซ้ำในบิลหน้า)
        if (Array.isArray(repairIds) && repairIds.length) {
            const {markRepairsBilled} = require('./repairController')
            await markRepairsBilled(repairIds, tenantId, saveBill._id).catch((e) => console.error('markRepairsBilled:', e.message))
        }

        //await updateMeterHistory(ownerId,accountId, tenantId, billingPeriod,utilityCharges);

        // เซ็นบิลทันทีหลังออก (กันการแก้ยอดในฐานข้อมูลโดยตรง)
        await billIntegrity.signBill(saveBill._id).catch((e) => console.error('signBill:', e.message))

        const populatedBill = await saveBill.populate(['apartment', 'tenant'])


        await NotificationService.billingWaiting(populatedBill)

        await SubmitLogs(
            {
                ipAddress: 0 || '',
                action: "addBilling",
                actor: accountId,
                details: saveBill
            }
        )


        return c.json({
            success: true,
            message: 'สร้างบิลสำเร็จ',
            data: saveBill,
            categories: saveBillCategory.allCategories
        });

    } catch (error) {
        console.error('Error in addBilling:', error);
        return c.json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการสร้างบิล',
            error: error.message
        });
    }
});

exports.Billing = handleRequestError(async (c) => {
    const {accountId} = await c.req.param()
    const {month, year, apartmentId} = await c.req.query()


    let ownerId = await findOwner(accountId);

    if (!ownerId || (Array.isArray(ownerId) && ownerId.length === 0)) {
        ownerId = accountId;
    }

    const data = await ListBill(ownerId, month, year, apartmentId)

    // แนบค่าปรับ ณ ตอนนี้ (คิดที่ server ที่เดียว) ให้หน้าเจ้าของเห็นและแก้ได้
    if (Array.isArray(data) && data.length) {
        const ids = [...new Set(data.map((b) => String(b.apartment)))]
        const apts = await ApartmentSchemaModel.find({_id: {$in: ids}}).select('billingSettings').lean()
        const settings = new Map(apts.map((a) => [String(a._id), a.billingSettings]))
        const now = new Date()
        for (const b of data) {
            const fee = lateFeeForBill(b, settings.get(String(b.apartment)), now)
            b.lateFee = {
                amount: fee.amount,
                daysLate: fee.daysLate,
                perDay: fee.perDay,
                cap: fee.cap,
                capped: fee.capped,
                frozen: fee.frozen,
                overridden: fee.overridden,
                overrideReason: fee.overrideReason
            }
        }
    }

    return c.json({data})

});
exports.ListPayments = handleRequestError(async (c) => {
    const {accountId} = await c.req.param()
    const {page, limit, from, apartmentId, by, status} = await c.req.query()


    let ownerId = await findOwner(accountId);

    if (!ownerId || (Array.isArray(ownerId) && ownerId.length === 0)) {
        ownerId = accountId;
    }

    const data = await getListPayments(ownerId, Number(page) || 1, Number(limit) || 10, from, apartmentId, {by, status})

    return c.json({status: 200, message: 'get payment successfully', data})

});
exports.confirmPayments = handleRequestError(async (c) => {
    const {tenant, paymentId, billNumber, billId, description, reference, paymentMethod} = await c.req.json()
    // ผู้ยืนยัน = คนที่ล็อกอินอยู่ (ไม่เชื่อ accountId จาก body)
    const accountId = c.get('user')?.id

    // ---- คำนวณยอดที่ฝั่ง server เอง ไม่เชื่อ newRemainingAmount / isFullPayment จากหน้าเว็บ ----
    const paymentAmount = Number((await c.req.json()).paymentAmount)
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
        return c.json({status: 400, message: 'ยอดชำระไม่ถูกต้อง'}, 400)
    }
    const bill = await Bill.findById(billId).lean()
    if (!bill) {
        return c.json({status: 404, message: 'Bill not found'}, 404)
    }
    if (bill.status === 'paid') {
        return c.json({status: 400, message: 'บิลนี้ชำระครบแล้ว'}, 400)
    }
    if (String(bill.status || '').trim() === 'recalled') {
        return c.json({status: 409, message: 'บิลนี้อยู่ระหว่างแก้ไข ส่งบิลฉบับใหม่ก่อนจึงจะยืนยันการชำระได้'}, 409)
    }
    if (String(bill.status || '').trim() === 'cancelled') {
        return c.json({status: 409, message: 'บิลนี้ถูกยกเลิกแล้ว'}, 409)
    }
    // บิลถูกแก้นอกระบบ (ลายเซ็นไม่ตรง) → ห้ามยืนยัน + แจ้งเจ้าของหอ
    if (billIntegrity.verify(bill) === 'mismatch') {
        await billIntegrity.alertTamper(bill, 'ยืนยันการชำระ')
        return c.json({status: 409, message: billIntegrity.TAMPER_MESSAGE}, 409)
    }
    const outstanding = (Number(bill.totalAmount) || 0) + (Number(bill.penaltyAmount) || 0) - (Number(bill.paidAmount) || 0)
    const remainingAfter = outstanding - paymentAmount
    const isFullPayment = remainingAfter <= 0
    const newRemainingAmount = Math.max(0, remainingAfter)
    const newPaidAmount = (Number(bill.paidAmount) || 0) + paymentAmount


    // ตรวจสอบ transRef ก่อน ว่ามี slipUpload แล้วหรือยัง ถ้ามีค่อย update

    // กรณีจ่ายครบ repo เก็บค่านี้เป็น `excess` (ยอดที่จ่ายเกิน)
    const remainingOrExcess = isFullPayment ? Math.max(0, -remainingAfter) : newRemainingAmount
    const result = await confirmBillAndPayment(accountId, remainingOrExcess, newPaidAmount, isFullPayment, tenant, paymentId, billNumber, billId, description, reference, paymentMethod, paymentAmount)

    // บัญชีที่รับเงิน (เจ้าของเลือกตอนตรวจสลิป) — ใช้ทำรายงานรายรับแยกบัญชี
    try {
        const {bankId} = await c.req.json()
        if (bankId && mongoose.isValidObjectId(bankId)) {
            const bank = await mongoose.model('bank').findOne({
                _id: bankId,
                apartmentId: bill.apartment
            }).select('bankKey accountNumber accountName').lean()
            if (bank) await Payment.updateOne({paymentId}, {
                $set: {
                    receivedTo: {
                        bankId: bank._id,
                        bankKey: bank.bankKey,
                        accountNumber: bank.accountNumber,
                        accountName: bank.accountName,
                        source: 'manual'
                    }
                }
            })
        }
    } catch (e) {
        console.warn('receivedTo:', e.message)
    }


    await NotificationService.paymentConfirmed(result, paymentAmount)

    // staff ยืนยัน (ไม่ใช่เจ้าของหอเอง) → แจ้งเจ้าของหอให้รู้ทุกครั้ง
    try {
        const apt = await ApartmentSchemaModel.findById(bill.apartment).select('owner').lean()
        if (result?.success && apt?.owner && String(apt.owner) !== String(accountId)) {
            const who = await loadAccount(c)
            await NotificationService.create({
                type: 'payment_confirmed',
                recipient: {userId: apt.owner, tenantId: bill.tenant, userType: 'Owner'},
                relatedData: {bill: bill._id, billId: bill.billId, apartmentId: bill.apartment, amount: paymentAmount},
                message: {
                    title: 'มีการยืนยันการชำระโดยผู้ช่วย',
                    body: `${who?.username || 'ผู้ใช้'} ยืนยันการชำระ ห้อง ${bill.roomNumber || '-'} ยอด ${paymentAmount.toLocaleString('th-TH')} บาท`,
                    actionUrl: `/apartment/payment/${paymentId}`,
                },
                channels: ['inapp'],
                priority: 'low',
            })
        }
    } catch (e) {
        console.error('notify owner confirm:', e.message)
    }

    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "confirmPayments",
            actor: accountId,
            details: result
        }
    )


    return c.json(result)

});


exports.canclePayments = handleRequestError(async (c) => {
    const {tenant, billNumber, billId, description, reason, customNote, timestamp} = await c.req.json()
    const accountId = c.get('user')?.id
    const {paymentId} = await c.req.param()


    // ตรวจสอบ transRef ก่อน ว่ามี slipUpload แล้วหรือยัง ถ้ามีค่อย update

    const result = await cancelPayment(accountId, tenant, billNumber, billId, description, reason, customNote, timestamp, paymentId)


    await NotificationService.paymentRejected(result, description)

    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "canclePayments",
            actor: accountId,
            details: result
        }
    )


    return c.json(result)

});

// POST /payments/:paymentId/reverse  { reason } — ยกเลิกการยืนยันการชำระ (เฉพาะเจ้าของหอ)
exports.reversePayments = handleRequestError(async (c) => {
    const account = await loadAccount(c)
    const role = String(account?.role?.name || '').trim()
    if (!['Owner', 'Developer'].includes(role)) {
        return c.json({status: 403, message: 'เฉพาะเจ้าของหอเท่านั้นที่ยกเลิกการยืนยันการชำระได้'}, 403)
    }
    const {paymentId} = c.req.param()
    const body = await c.req.json().catch(() => ({}))
    const reason = String(body.reason || '').trim().slice(0, 300)
    if (reason.length < 3) return c.json({status: 400, message: 'กรุณาระบุเหตุผลที่ยกเลิก'}, 400)

    const result = await reversePayment(paymentId, String(account._id), reason)
    if (!result.success) return c.json({status: result.status || 500, message: result.error}, result.status || 500)

    // แจ้งผู้เช่า
    const bill = result.updatedBill
    const tenantAcc = result.updatedPayment?.tenant?.accountId
    if (tenantAcc) {
        await NotificationService.create({
            type: 'payment_reversed',
            recipient: {userId: tenantAcc, tenantId: result.updatedPayment.tenant._id, userType: 'User'},
            relatedData: {bill: bill._id, billId: bill.billId, apartmentId: bill.apartment, amount: result.amount},
            message: {
                title: 'ยกเลิกการยืนยันการชำระ',
                body: `การชำระ ${result.amount.toLocaleString('th-TH')} บาท ถูกยกเลิกโดยเจ้าของหอ (${reason}) บิลกลับเป็นค้างชำระ กรุณาติดต่อเจ้าของหอ`,
                actionUrl: `/member/listbills/bills/${bill.billId}`,
            },
            channels: ['inapp'],
            priority: 'high',
        }).catch((e) => console.error('notify reverse:', e.message))
    }
    await SubmitLogs({
        ipAddress: '',
        action: 'reversePayment',
        actor: String(account._id),
        details: {paymentId, reason, amount: result.amount, billId: bill.billId}
    }).catch(() => {
    })
    return c.json({status: 200, success: true, message: 'ยกเลิกการยืนยันแล้ว', amount: result.amount})
})

// GET /bill-integrity?apartmentId=  — ตรวจลายเซ็นบิล (ไม่ระบุหอ = ทั้งระบบ เฉพาะ Developer)
exports.billIntegrityScan = handleRequestError(async (c) => {
    const {apartmentId} = c.req.query()
    const account = await loadAccount(c)
    const isDev = String(account?.role?.name || '').trim() === 'Developer'
    if (!apartmentId && !isDev) return c.json({status: 400, message: 'apartmentId is required'}, 400)
    const data = await billIntegrity.scanAll({apartmentId: apartmentId || undefined})
    return c.json({status: 200, data})
})
