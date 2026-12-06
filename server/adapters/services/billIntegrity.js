/**
 * billIntegrity.js — ลายเซ็นของบิล กันการแก้ยอดในฐานข้อมูลโดยตรง
 *
 * ตอนออกบิล/แก้บิลผ่านระบบ server เซ็นข้อมูลสำคัญของบิลด้วยรหัสลับใน .env (ไม่ได้อยู่ในฐานข้อมูล)
 * ก่อนยืนยันการชำระทุกครั้ง ตรวจลายเซ็นซ้ำ → ไม่ตรง = บิลถูกแก้นอกระบบ: ห้ามอนุมัติ + แจ้งเจ้าของหอ
 *
 * ข้อมูลที่เซ็น: หอ ผู้เช่า รอบบิล วันครบกำหนด รายการค่าใช้จ่าย ยอดรวม เงื่อนไขค่าปรับ และค่าปรับที่เจ้าของหอแก้
 * (ไม่เซ็นยอดที่ชำระแล้ว/สถานะ เพราะเปลี่ยนตามการชำระปกติ)
 * รหัสลับ: BILL_SIGNING_SECRET (ถ้าไม่ตั้ง ใช้ JWT_SECRET) — เปลี่ยนรหัสแล้วต้องเซ็นบิลใหม่ทั้งหมด
 */
const crypto = require('crypto')

const VERSION = 1
const secret = () => String(process.env.BILL_SIGNING_SECRET || process.env.JWT_SECRET || '')

const num = (v) => (v == null || v === '' ? null : Math.round(Number(v) * 100) / 100)
const id = (v) => (v == null ? null : String(v?._id || v))
const date = (v) => (v ? new Date(v).toISOString() : null)

/** ข้อมูลที่เซ็น (เรียงลำดับคงที่) */
function canonical(bill) {
    const items = (bill.items || []).map((it) => [
        String(it.itemId ?? ''), String(it.categoryName ?? ''), String(it.description ?? ''),
        num(it.quantity), num(it.unitPrice), num(it.amount),
    ])
    const lp = bill.lateFeePolicy || {}
    return JSON.stringify([
        VERSION,
        id(bill._id), id(bill.apartment), id(bill.tenant),
        Number(bill.billingPeriod?.month) || null, Number(bill.billingPeriod?.year) || null,
        date(bill.dueDate),
        items,
        num(bill.totalAmount),
        [num(lp.paymentDueDate), num(lp.lateFeePerDay), num(lp.maxLateFee)],
        bill.lateFeeOverride?.amount != null ? num(bill.lateFeeOverride.amount) : null,
    ])
}

function signatureOf(bill) {
    const key = secret()
    if (!key) return null
    return crypto.createHmac('sha256', key).update(canonical(bill)).digest('base64url')
}

/** 'ok' | 'mismatch' | 'unsigned' | 'nokey' */
function verify(bill) {
    if (!bill) return 'unsigned'
    if (!secret()) return 'nokey'
    const sig = bill.integrity?.sig
    if (!sig) return 'unsigned'
    const expect = signatureOf(bill)
    const a = Buffer.from(String(sig)), b = Buffer.from(String(expect))
    return a.length === b.length && crypto.timingSafeEqual(a, b) ? 'ok' : 'mismatch'
}

function Bill() {
    return require('../../frameworks/database/mongoDB/models/bill/bill').Bill
}

/** เซ็นบิล (โหลดจากฐานข้อมูลล่าสุด) — เรียกหลังออกบิล/แก้บิล/แก้ค่าปรับผ่านระบบเท่านั้น */
async function signBill(billId) {
    const bill = await Bill().findById(billId).lean()
    if (!bill) return null
    const sig = signatureOf(bill)
    if (!sig) return null
    await Bill().updateOne({ _id: bill._id }, { $set: { integrity: { sig, v: VERSION, signedAt: new Date() } } })
    return sig
}

/** ตรวจบิลตาม id → { status, bill } */
async function checkBill(billId) {
    const bill = await Bill().findById(billId).lean()
    return { status: verify(bill), bill }
}

const TAMPER_MESSAGE = 'บิลนี้ถูกแก้ไขนอกระบบ (ยอด/รายการไม่ตรงกับตอนออกบิล) ห้ามอนุมัติ กรุณาตรวจสอบและแก้บิลผ่านระบบ'

/** แจ้งเจ้าของหอว่าบิลถูกแก้นอกระบบ (วันละครั้งต่อบิล) */
async function alertTamper(bill, where = '') {
    try {
        const { claimOnce } = require('./telegramNotify')
        const day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
        if (!(await claimOnce(`tamper:${bill._id}:${day}`))) return
        const mongoose = require('mongoose')
        const apt = await mongoose.model('Apartment').findById(bill.apartment).select('owner').lean()
        if (!apt?.owner) return
        const { NotificationService } = require('../../frameworks/database/mongoDB/models/apartments/notifications')
        await NotificationService.create({
            type: 'security_alert',
            recipient: { userId: apt.owner, tenantId: bill.tenant, userType: 'Owner' },
            relatedData: { bill: bill._id, billId: bill.billId, apartmentId: bill.apartment },
            message: {
                title: '⚠️ ตรวจพบบิลถูกแก้ไขนอกระบบ',
                body: `บิล ${bill.billNumber || bill.billId} ห้อง ${bill.roomNumber || '-'} ยอด/รายการไม่ตรงกับตอนออกบิล${where ? ` (พบตอน${where})` : ''} ระบบระงับการยืนยันการชำระของบิลนี้ไว้ กรุณาตรวจสอบ และเปลี่ยนรหัสผ่านฐานข้อมูล`,
                actionUrl: '/apartment/payment',
            },
            channels: ['inapp'],
            priority: 'urgent',
        })
    } catch (e) {
        console.error('alertTamper:', e.message)
    }
}

/** เซ็นบิลที่ยังไม่มีลายเซ็น (ครั้งแรกที่เปิดใช้) — ถือว่าข้อมูล ณ ตอนนั้นถูกต้อง */
async function backfillUnsigned({ limit = 5000 } = {}) {
    if (!secret()) return 0
    const list = await Bill().find({ 'integrity.sig': { $exists: false } }).limit(limit).lean()
    let n = 0
    for (const b of list) {
        const sig = signatureOf(b)
        if (!sig) continue
        await Bill().updateOne({ _id: b._id, 'integrity.sig': { $exists: false } }, { $set: { integrity: { sig, v: VERSION, signedAt: new Date(), backfilled: true } } })
        n++
    }
    return n
}

/** ตรวจทุกบิล (Developer) → { total, ok, mismatch, unsigned, items: [...mismatch] } */
async function scanAll({ apartmentId } = {}) {
    const q = apartmentId ? { apartment: apartmentId } : {}
    const cursor = Bill().find(q).select('billId billNumber roomNumber apartment tenant billingPeriod dueDate items totalAmount lateFeePolicy lateFeeOverride integrity status').lean().cursor()
    const out = { total: 0, ok: 0, mismatch: 0, unsigned: 0, items: [] }
    for await (const b of cursor) {
        out.total++
        const s = verify(b)
        if (s === 'ok') out.ok++
        else if (s === 'mismatch') { out.mismatch++; if (out.items.length < 300) out.items.push({ _id: b._id, billId: b.billId, billNumber: b.billNumber, roomNumber: b.roomNumber, apartment: b.apartment, billingPeriod: b.billingPeriod, totalAmount: b.totalAmount, status: b.status }) }
        else out.unsigned++
    }
    return out
}

module.exports = { verify, signBill, checkBill, alertTamper, backfillUnsigned, scanAll, TAMPER_MESSAGE, signatureOf, canonical }
