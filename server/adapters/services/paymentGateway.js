/**
 * paymentGateway.js — โครงรับชำระออนไลน์ (Payment Gateway) แบบไม่ผูกกับผู้ให้บริการเจ้าใดเจ้าหนึ่ง
 *
 * สถานะตอนนี้: "ยังไม่เปิดใช้บริการ" — ทุกจุดตอบว่าไม่พร้อม จนกว่าจะ
 *   1) เลือกผู้ให้บริการ แล้วเขียน adapter ตามรูปแบบ PROVIDER_INTERFACE ด้านล่าง ใส่ใน ADAPTERS
 *   2) ตั้ง PAYMENT_GATEWAY_ENABLED=1 และ PAYMENT_GATEWAY_PROVIDER=<id> ใน .env
 *   3) เจ้าของหอเปิดใช้ในหน้า "ชำระออนไลน์" ของหอ (apartment.paymentGateway.enabled)
 *
 * ขั้นตอนเมื่อเปิดใช้ (ออกแบบไว้แล้ว):
 *   ผู้เช่ากด "ชำระออนไลน์" → createCheckout() สร้างรายการ GatewayTransaction (pending)
 *   → adapter.createCharge() คืนลิงก์จ่าย/QR → ผู้เช่าจ่าย
 *   → ผู้ให้บริการเรียก webhook → adapter.verifyWebhook() + parseEvent()
 *   → markPaid(): บันทึกการชำระเข้าบิล (ยืนยันอัตโนมัติ ไม่ต้องตรวจสลิป) + แจ้งเตือน
 */

/**
 * รูปแบบ adapter ของผู้ให้บริการแต่ละเจ้า
 * @typedef {Object} PROVIDER_INTERFACE
 * @property {string} id
 * @property {string} name
 * @property {string[]} methods                      เช่น ['promptpay', 'card', 'mobile_banking']
 * @property {(o: {amount:number, currency:'THB', method:string, reference:string, description:string,
 *   returnUrl:string, metadata:object}) => Promise<{providerRef:string, redirectUrl?:string, qrImage?:string, expiresAt?:Date}>} createCharge
 * @property {(c: import('hono').Context, rawBody:string) => Promise<boolean>} verifyWebhook
 * @property {(body:object) => {providerRef:string, status:'paid'|'failed'|'expired'|'pending', amount?:number, fee?:number}} parseEvent
 */

// รายชื่อผู้ให้บริการที่รองรับได้ (ยังไม่มี adapter = เลือกไม่ได้)
const PROVIDERS = [
    { id: 'opn', name: 'Opn Payments (Omise)', methods: ['promptpay', 'card', 'mobile_banking'] },
    { id: '2c2p', name: '2C2P', methods: ['promptpay', 'card', 'mobile_banking'] },
    { id: 'gbprimepay', name: 'GB Prime Pay', methods: ['promptpay', 'card'] },
    { id: 'ksher', name: 'Ksher', methods: ['promptpay', 'card'] },
    { id: 'stripe', name: 'Stripe', methods: ['promptpay', 'card'] },
]

/** adapter ที่เขียนแล้ว: { [providerId]: PROVIDER_INTERFACE } — ยังไม่มี */
const ADAPTERS = {}

const NOT_OPEN_MESSAGE = 'ระบบชำระเงินออนไลน์ยังไม่เปิดใช้บริการ'

function systemStatus() {
    const enabled = process.env.PAYMENT_GATEWAY_ENABLED === '1'
    const providerId = process.env.PAYMENT_GATEWAY_PROVIDER || null
    const adapter = providerId ? ADAPTERS[providerId] : null
    const available = enabled && !!adapter
    return {
        available,
        providerId: available ? providerId : null,
        providerName: available ? adapter.name : null,
        methods: available ? adapter.methods : [],
        message: available ? null : NOT_OPEN_MESSAGE,
    }
}

/** สถานะสำหรับหอหนึ่ง (ระบบพร้อม + หอเปิดใช้) */
function apartmentStatus(apartment) {
    const sys = systemStatus()
    const cfg = apartment?.paymentGateway || {}
    const enabled = sys.available && cfg.enabled === true
    return {
        ...sys,
        enabled,
        feePolicy: cfg.feePolicy || 'owner',
        message: !sys.available ? NOT_OPEN_MESSAGE : enabled ? null : 'หอพักยังไม่เปิดรับชำระออนไลน์',
    }
}

class GatewayNotAvailable extends Error {
    constructor(message = NOT_OPEN_MESSAGE) {
        super(message)
        this.status = 503
    }
}

/** สร้างรายการชำระออนไลน์ของบิล — ตอนนี้ยังไม่เปิดใช้ */
async function createCheckout(/* { apartment, bill, tenant, method, returnUrl } */) {
    throw new GatewayNotAvailable()
}

/** รับ webhook จากผู้ให้บริการ — ตอนนี้ยังไม่เปิดใช้ */
async function handleWebhook(/* c, providerId */) {
    throw new GatewayNotAvailable()
}

module.exports = { PROVIDERS, ADAPTERS, NOT_OPEN_MESSAGE, systemStatus, apartmentStatus, createCheckout, handleWebhook, GatewayNotAvailable }
