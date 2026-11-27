const { NotificationService } = require("../../frameworks/database/mongoDB/models/apartments/notifications")
const { handleRequestError } = require("../../frameworks/webserver/utils/HOCHandelRequest")
const { sendResponseHono } = require("../../frameworks/webserver/utils/responseMessage")
const { SubmitLogs } = require("../repositories/logactions/logactionsRepository")
const { findOwner } = require("../repositories/register")
const { informationForTenantAccount, ListBillingTenant, SavePayments } = require("../repositories/tenant/tanantReposit")
const Tenant = require("../../frameworks/database/mongoDB/models/tenant")
const { Bill } = require("../../frameworks/database/mongoDB/models/bill/bill")
const mongoose = require("mongoose")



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


    return sendResponseHono(c, 200, 'get billing successfully', billings)


})
exports.PayMentsTenant = handleRequestError(async (c) => {

    const body = await c.req.json()
    const me = c.get('user')

    // ---- ตรวจว่าบิลนี้เป็นของผู้เช่าที่ล็อกอินอยู่จริง ----
    const billId = body?.bill?._id || body?.bill
    if (!mongoose.isValidObjectId(billId)) {
        return sendResponseHono(c, 400, 'bill ไม่ถูกต้อง')
    }
    const bill = await Bill.findById(billId).select('tenant').lean()
    if (!bill) return sendResponseHono(c, 404, 'Bill not found')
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

    await NotificationService.paymentWaiting(billings.payment, billings.check)

    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "PayMentsTenant",
            actor: body.tenant,
            details: billings
        }
    )


    return c.json({ status: 201, message: 'payment submit successfully', billings })


})