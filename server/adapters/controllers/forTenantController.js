const { NotificationService } = require("../../frameworks/database/mongoDB/models/apartments/notifications")
const { handleRequestError } = require("../../frameworks/webserver/utils/HOCHandelRequest")
const { sendResponseHono } = require("../../frameworks/webserver/utils/responseMessage")
const { SubmitLogs } = require("../repositories/logactions/logactionsRepository")
const { findOwner } = require("../repositories/register")
const { informationForTenantAccount, ListBillingTenant, SavePayments } = require("../repositories/tenant/tanantReposit")
const Tenant = require("../../frameworks/database/mongoDB/models/tenant")
const { Bill } = require("../../frameworks/database/mongoDB/models/bill/bill")
const mongoose = require("mongoose")
const { autoVerifyPayment } = require("../services/slipAutoCheck")
const { lateFeeForBill } = require("../services/lateFee")



exports.informationApartmentForTenant = handleRequestError(async (c) => {

    const { accountId } = await c.req.param()


    // เดิมดึงอพาร์ทเมนท์ทั้งหมดของ owner เป็น array แต่หน้าเว็บอ่านเป็น object เดียว → หน้าพัง
    // ตอนนี้คืนเฉพาะอพาร์ทเมนท์ที่ผู้เช่าคนนี้พักอยู่ { apartment, bank, room }
    const informations = await informationForTenantAccount(accountId)
    if (!informations) {
        return sendResponseHono(c, 404, 'ไม่พบข้อมูลผู้เช่า')
    }

    return c.json({ message: 'get informations successfully', informations })


})

exports.BillingTenant = handleRequestError(async (c) => {

    const { accountId } = await c.req.param()


    const billings = await ListBillingTenant(accountId)

    // บิลที่เจ้าของดึงกลับไปแก้ไข: ห้ามให้ผู้เช่าเห็นรายการ/ยอดที่กำลังแก้อยู่ (ยังไม่ใช่ฉบับจริง)
    // และไม่ส่งประวัติฉบับเก่า (revisions) ออกไปฝั่งผู้เช่า
    const safe = Array.isArray(billings)
        ? billings.map((b) => {
            const bill = typeof b?.toObject === 'function' ? b.toObject() : { ...b }
            delete bill.revisions
            // ค่าปรับคิดที่ server ที่เดียว หน้าเว็บแสดงตามนี้ (ไม่คำนวณเอง)
            const fee = lateFeeForBill(bill, bill.apartment?.billingSettings, new Date())
            bill.lateFee = { amount: fee.amount, daysLate: fee.daysLate, perDay: fee.perDay, cap: fee.cap, capped: fee.capped, frozen: fee.frozen, overridden: fee.overridden, overrideReason: fee.overrideReason, original: fee.original }
            if (String(bill.status || '').trim() === 'recalled') {
                bill.items = []
                bill.totalAmount = 0
                bill.remainingAmount = 0
                bill.penaltyAmount = 0
                bill.notes = undefined
            }
            return bill
        })
        : billings

    return sendResponseHono(c, 200, 'get billing successfully', safe)


})
exports.PayMentsTenant = handleRequestError(async (c) => {

    const body = await c.req.json()
    const me = c.get('user')

    // ---- ตรวจว่าบิลนี้เป็นของผู้เช่าที่ล็อกอินอยู่จริง ----
    const billId = body?.bill?._id || body?.bill
    if (!mongoose.isValidObjectId(billId)) {
        return sendResponseHono(c, 400, 'bill ไม่ถูกต้อง')
    }
    const bill = await Bill.findById(billId).select('tenant status').lean()
    if (!bill) return sendResponseHono(c, 404, 'Bill not found')
    // บิลที่เจ้าของดึงกลับไปแก้ไข จ่ายไม่ได้จนกว่าจะส่งฉบับใหม่
    if (String(bill.status || '').trim() === 'recalled') {
        return sendResponseHono(c, 409, 'บิลนี้อยู่ระหว่างแก้ไขโดยเจ้าของหอ กรุณารอบิลฉบับใหม่')
    }
    if (String(bill.status || '').trim() === 'cancelled') {
        return sendResponseHono(c, 409, 'บิลนี้ถูกยกเลิกแล้ว ไม่ต้องชำระ')
    }
    if (String(bill.status || '').trim() === 'paid') {
        return sendResponseHono(c, 409, 'บิลนี้ชำระครบแล้ว')
    }
    const bodyTenantId = String(body?.tenant?._id || body?.tenant || '')
    if (bodyTenantId && bodyTenantId !== String(bill.tenant)) {
        return sendResponseHono(c, 403, 'Forbidden: tenant mismatch')
    }
    const roleName = String(me?.role || '').trim()
    if (roleName === 'User') {
        const myTenant = await Tenant.exists({ _id: bill.tenant, accountId: me.id })
        if (!myTenant) return sendResponseHono(c, 403, 'Forbidden: not your bill')
    }
    // ผู้สร้างรายการ = คนที่ล็อกอินอยู่
    body.createdBy = me?.id


    const billings = await SavePayments(body)

    // ตรวจสลิปอัตโนมัติ (ถ้าหอเปิดใช้) — ผิดพลาดอย่างไรก็ไม่ทำให้การส่งชำระล้ม แค่ส่งให้เจ้าของหอตรวจเอง
    let slipCheck = { status: 'off', reasons: [] }
    try {
        slipCheck = await autoVerifyPayment(billings.payment)
    } catch (e) {
        console.error('autoVerifyPayment error:', e)
        slipCheck = { status: 'review', reasons: ['ตรวจสลิปอัตโนมัติผิดพลาด ส่งให้เจ้าของหอตรวจแทน'] }
    }

    if (slipCheck.status === 'passed') {
        await NotificationService.paymentConfirmed(slipCheck.result, slipCheck.amount)
        await NotificationService.paymentAutoConfirmed(billings.payment, billings.check, slipCheck.amount)
    } else if (slipCheck.status === 'rejected') {
        // ระบบปฏิเสธให้แล้ว → แจ้งผู้เช่าให้ส่งใหม่ และแจ้งเจ้าของหอให้รู้ (ไม่ต้องตรวจเอง)
        const why = (slipCheck.reasons || []).join(' / ')
        await NotificationService.paymentRejected(slipCheck.result, `(ระบบตรวจสลิปอัตโนมัติ: ${why})`).catch((e) => console.error('notify reject:', e.message))
        const chk = billings.check?.[0]
        await NotificationService.create({
            type: 'payment_rejected',
            recipient: { userId: chk?.apartmentInfo?.owner, tenantId: billings.payment.tenant, userType: 'Owner' },
            relatedData: { paymentId: billings.payment._id, apartmentId: billings.payment.apartment, amount: billings.payment.amount },
            message: {
                title: 'ระบบปฏิเสธสลิปให้แล้ว (ไม่ต้องตรวจ)',
                body: `คุณ ${chk?.tenant?.firstName || ''} ห้อง ${chk?.tenant?.roomInfo?.roomNumber || '-'} — ${why} แจ้งผู้เช่าให้ส่งใหม่แล้ว`,
                actionUrl: `/apartment/payment/${billings.payment.paymentId}`,
            },
            channels: ['inapp'],
            priority: 'low',
        }).catch(() => {})
    } else {
        await NotificationService.paymentWaiting(billings.payment, billings.check, slipCheck.reasons || [])
    }

    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "PayMentsTenant",
            actor: body.tenant,
            details: billings
        }
    )


    return c.json({
        status: 201,
        message: 'payment submit successfully',
        billings,
        slipCheck: { status: slipCheck.status, reasons: slipCheck.reasons || [] },
    })


})