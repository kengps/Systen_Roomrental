const mongoose = require('mongoose')
const Tenant = require('../../frameworks/database/mongoDB/models/tenant')
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage')
const gateway = require('../services/paymentGateway')
const { tenantApartmentId } = require('../services/telegramNotify')
// โหลด model ไว้ให้ mongoose รู้จัก (ใช้เมื่อเปิดบริการ)
require('../../frameworks/database/mongoDB/models/bill/gatewayTransaction')

const ok = (c, data) => c.json({ success: true, data })

// GET /payment-gateway?apartmentId=  (เจ้าของหอ)
exports.getGatewaySettings = async (c) => {
    const apartmentId = c.req.query('apartmentId')
    if (!apartmentId || !mongoose.isValidObjectId(apartmentId)) return sendResponseHono(c, 400, 'apartmentId is required')
    const apt = await mongoose.model('Apartment').findById(apartmentId).select('paymentGateway').lean()
    return ok(c, { ...gateway.apartmentStatus(apt), providers: gateway.PROVIDERS })
}

// PUT /payment-gateway  { apartmentId, enabled, feePolicy } — ยังไม่เปิดบริการ จึงเปิดใช้ไม่ได้
exports.updateGatewaySettings = async (c) => {
    const body = await c.req.json().catch(() => ({}))
    if (!gateway.systemStatus().available) return sendResponseHono(c, 503, gateway.NOT_OPEN_MESSAGE)
    const apartmentId = body.apartmentId
    if (!apartmentId || !mongoose.isValidObjectId(apartmentId)) return sendResponseHono(c, 400, 'apartmentId is required')
    const set = {
        'paymentGateway.enabled': !!body.enabled,
        'paymentGateway.feePolicy': ['owner', 'tenant'].includes(body.feePolicy) ? body.feePolicy : 'owner',
    }
    const apt = await mongoose.model('Apartment').findByIdAndUpdate(apartmentId, { $set: set }, { new: true }).select('paymentGateway').lean()
    return ok(c, { ...gateway.apartmentStatus(apt), providers: gateway.PROVIDERS })
}

// GET /my-payment-gateway  (ผู้เช่า) → แสดงปุ่ม "ชำระออนไลน์" ได้ไหม
exports.myGatewayStatus = async (c) => {
    const tenant = await Tenant.findOne({ accountId: c.get('user')?.id }).select('apartmentId room').lean()
    const apartmentId = tenant ? await tenantApartmentId(tenant) : null
    const apt = apartmentId ? await mongoose.model('Apartment').findById(apartmentId).select('paymentGateway').lean() : null
    const s = gateway.apartmentStatus(apt)
    return ok(c, { enabled: s.enabled, methods: s.enabled ? s.methods : [], message: s.message })
}

// POST /bills/:billId/checkout  (ผู้เช่า) — สร้างลิงก์ชำระ
exports.createCheckout = async (c) => {
    try {
        const data = await gateway.createCheckout({ billId: c.req.param('billId') })
        return ok(c, data)
    } catch (e) {
        return sendResponseHono(c, e.status || 500, e.message || 'สร้างรายการชำระไม่สำเร็จ')
    }
}

// POST /webhooks/payment/:provider  (ผู้ให้บริการเรียก)
exports.gatewayWebhook = async (c) => {
    try {
        await gateway.handleWebhook(c, c.req.param('provider'))
        return c.json({ ok: true })
    } catch (e) {
        return c.json({ ok: false, message: e.message }, e.status || 500)
    }
}

// ---------- วิธีรับชำระเงินของหอ (ตรวจสลิป + ชำระออนไลน์ ที่เดียว) ----------
const methodsView = async (apartmentId) => {
    const apt = await mongoose.model('Apartment').findById(apartmentId).select('isSlipCheckEnabled paymentGateway').lean()
    if (!apt) return null
    const banks = await mongoose.model('bank').find({ apartmentId }).select('API_KEY BRANCH_ID').lean()
    return {
        slipCheckMode: apt.isSlipCheckEnabled ? 'auto' : 'manual',
        banks: {
            count: banks.length,
            readyForAuto: banks.filter((b) => b.API_KEY && b.BRANCH_ID).length,
        },
        gateway: { ...gateway.apartmentStatus(apt), providers: gateway.PROVIDERS },
    }
}

// GET /payment-methods?apartmentId=
exports.getPaymentMethods = async (c) => {
    const apartmentId = c.req.query('apartmentId')
    if (!apartmentId || !mongoose.isValidObjectId(apartmentId)) return sendResponseHono(c, 400, 'apartmentId is required')
    const data = await methodsView(apartmentId)
    if (!data) return sendResponseHono(c, 404, 'ไม่พบหอพัก')
    return ok(c, data)
}

// PUT /payment-methods  { apartmentId, slipCheckMode: 'auto' | 'manual' }
exports.updatePaymentMethods = async (c) => {
    const body = await c.req.json().catch(() => ({}))
    const apartmentId = body.apartmentId
    if (!apartmentId || !mongoose.isValidObjectId(apartmentId)) return sendResponseHono(c, 400, 'apartmentId is required')
    if (body.slipCheckMode === 'gateway') return sendResponseHono(c, 503, gateway.NOT_OPEN_MESSAGE)
    if (!['auto', 'manual'].includes(body.slipCheckMode)) return sendResponseHono(c, 400, 'วิธีตรวจสลิปไม่ถูกต้อง')
    if (body.slipCheckMode === 'auto') {
        const sub = require('../services/subscription')
        const owner = await sub.ownerForApartment(apartmentId)
        if (!sub.hasFeature(owner, 'slipAutoCheck')) return sendResponseHono(c, 403, sub.featureMessage(owner, 'slipAutoCheck'))
    }
    await mongoose.model('Apartment').updateOne({ _id: apartmentId }, { $set: { isSlipCheckEnabled: body.slipCheckMode === 'auto' } })
    return ok(c, await methodsView(apartmentId))
}
