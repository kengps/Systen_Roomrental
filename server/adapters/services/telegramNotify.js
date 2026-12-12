/**
 * telegramNotify.js — ส่งแจ้งเตือนทาง Telegram (ฝั่ง server ที่เดียว)
 *
 * - fromNotification(n): ทุกครั้งที่ NotificationService.create() สร้างแจ้งเตือนในแอป
 *   จะส่งต่อทาง Telegram ให้ด้วย ตามการตั้งค่าของหอ (apartment.notifySettings)
 *     ผู้เช่า: บิลใหม่, ผลการชำระ, ดึงบิลกลับ/ยกเลิก/แก้ค่าปรับ, เตือนครบกำหนด/เลยกำหนด
 *     เจ้าของหอ/staff ที่ผูก Telegram: มีสลิปรอตรวจ, ระบบยืนยันสลิปให้อัตโนมัติ
 * - sendToTenant / sendToStaff: ใช้ส่งประกาศ ฯลฯ
 * - ส่งผ่านคิวเดียว (~25 ข้อความ/วินาที ไม่เกินลิมิตของ Telegram) และเก็บประวัติใน NotifyLog
 */
const mongoose = require('mongoose')
const botModel = require('../../frameworks/database/mongoDB/models/botModel')
const SocialAccount = require('../../frameworks/database/mongoDB/models/socailAccountModel')
const Tenant = require('../../frameworks/database/mongoDB/models/tenant')
const { NotifyLog, NotifyMark } = require('../../frameworks/database/mongoDB/models/notifyModels')
const { lateFeeForBill } = require('./lateFee')

// ---------------- การตั้งค่า ----------------
const DEFAULT_SETTINGS = {
    billIssued: true,          // แจ้งบิลใหม่ / บิลฉบับแก้ไข
    paymentResult: true,       // ยืนยันชำระ / ชำระบางส่วน / ปฏิเสธสลิป
    billChanges: true,         // ดึงบิลกลับ / ยกเลิกบิล / แก้ค่าปรับ
    remindBeforeDays: [3, 1],  // เตือนก่อนครบกำหนดกี่วัน
    remindOnDueDate: true,     // เตือนวันครบกำหนด
    overdueEnabled: true,      // เตือนหลังเลยกำหนด
    overdueEveryDays: 3,       // เตือนซ้ำทุกกี่วัน
    overdueMaxTimes: 5,        // เตือนเลยกำหนดสูงสุดกี่ครั้ง
    sendHour: 9,               // เวลาส่งเตือน (ชั่วโมง เวลาไทย)
    ownerNewSlip: true,        // แจ้งเจ้าของหอเมื่อมีสลิปรอตรวจ
    ownerAutoConfirmed: true,  // แจ้งเจ้าของหอเมื่อระบบยืนยันสลิปให้อัตโนมัติ
    ownerRepair: true,         // แจ้งเจ้าของหอเมื่อมีแจ้งซ่อมใหม่ / ผู้เช่าตอบ
    repairUpdates: true,       // แจ้งผู้เช่าเมื่อเรื่องแจ้งซ่อมคืบหน้า / เจ้าของหอตอบ
    announcements: true,       // แจ้งประกาศ (ทุกช่องทางที่เปิดใช้)
    channels: { line: true, telegram: true }, // ช่องทางที่หอเปิดใช้ (อย่างน้อย 1 ช่องทาง)
}

const clampInt = (v, min, max, d) => {
    const n = Math.round(Number(v))
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d
}

function normalizeSettings(s = {}) {
    const o = { ...DEFAULT_SETTINGS, ...(s || {}) }
    const bool = (k) => (typeof o[k] === 'boolean' ? o[k] : DEFAULT_SETTINGS[k])
    const days = Array.isArray(o.remindBeforeDays) ? o.remindBeforeDays : DEFAULT_SETTINGS.remindBeforeDays
    const channels = (o.channels && typeof o.channels === 'object')
        ? { line: o.channels.line !== false, telegram: o.channels.telegram !== false }
        : { line: true, telegram: true }
    if (!channels.line && !channels.telegram) channels.telegram = true // อย่างน้อย 1 ช่องทาง
    return {
        billIssued: bool('billIssued'),
        paymentResult: bool('paymentResult'),
        billChanges: bool('billChanges'),
        remindBeforeDays: [...new Set(days.map((d) => clampInt(d, 1, 30, null)).filter(Boolean))].sort((a, b) => b - a).slice(0, 5),
        remindOnDueDate: bool('remindOnDueDate'),
        overdueEnabled: bool('overdueEnabled'),
        overdueEveryDays: clampInt(o.overdueEveryDays, 1, 30, 3),
        overdueMaxTimes: clampInt(o.overdueMaxTimes, 1, 30, 5),
        sendHour: clampInt(o.sendHour, 0, 23, 9),
        ownerNewSlip: bool('ownerNewSlip'),
        ownerAutoConfirmed: bool('ownerAutoConfirmed'),
        ownerRepair: bool('ownerRepair'),
        repairUpdates: bool('repairUpdates'),
        announcements: bool('announcements'),
        channels,
    }
}

// ---------------- ข้อความ ----------------
const THAI_MONTHS = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]))
const baht = (n) => (Number(n) || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 })
const thDate = (d) => {
    if (!d) return ''
    const x = new Date(new Date(d).getTime() + 7 * 3600 * 1000)
    return `${x.getUTCDate()} ${THAI_MONTHS[x.getUTCMonth() + 1]} ${x.getUTCFullYear() + 543}`
}
const periodText = (bill) => bill?.billingPeriod
    ? `${THAI_MONTHS[bill.billingPeriod.month] || ''} ${bill.billingPeriod.year || ''}`.trim() : ''

/** ลิงก์เว็บใส่ในปุ่มได้เฉพาะโดเมนจริง (Telegram ไม่รับ localhost) */
function publicUrl(path) {
    const base = require('../../utils/frontOrigins').primaryFront()
    if (!/^https?:\/\//.test(base) || /\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(base)) return null
    if (!path) return base
    return `${base}${path.startsWith('/') ? '' : '/'}${path}`
}

const ICON = {
    bill_generated: '🧾', bill_revised: '🧾', payment_confirmed: '✅', payment_outstanding: '💸', partial_payment: '💸',
    payment_rejected: '❌', bill_recalled: '↩️', bill_cancelled: '🚫', late_fee_adjusted: '💡',
    bill_due_reminder: '⏰', bill_overdue: '🚨', payment_waiting: '📥', announcement: '📢',
    repair_new: '🛠️', repair_updated: '🛠️', repair_message: '💬', payment_reversed: '↩️', security_alert: '⚠️',
}

// ---------------- ส่งข้อความ (คิว) ----------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const queue = []
let pumping = false
let lastSent = 0

async function rawSend(token, chatId, text, button) {
    const payload = { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }
    if (button?.url) payload.reply_markup = { inline_keyboard: [[{ text: button.text || 'เปิดดู', url: button.url }]] }
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
            })
            const j = await res.json()
            if (j.ok) return { ok: true }
            if (j.error_code === 429 && attempt === 0) {
                await sleep(((j.parameters?.retry_after || 1) + 0.5) * 1000)
                continue
            }
            return { ok: false, code: j.error_code, error: j.description || 'ส่งไม่สำเร็จ' }
        } catch (e) {
            if (attempt === 0) { await sleep(1000); continue }
            return { ok: false, error: e.message }
        }
    }
    return { ok: false, error: 'ส่งไม่สำเร็จ' }
}

function enqueue(token, chatId, text, button) {
    return new Promise((resolve) => {
        queue.push({ args: [token, chatId, text, button], resolve })
        pump()
    })
}

async function pump() {
    if (pumping) return
    pumping = true
    try {
        while (queue.length) {
            const { args, resolve } = queue.shift()
            const wait = lastSent + 40 - Date.now()
            if (wait > 0) await sleep(wait)
            lastSent = Date.now()
            resolve(await rawSend(...args).catch((e) => ({ ok: false, error: e.message })))
        }
    } finally {
        pumping = false
    }
}

// ---------------- ข้อมูลประกอบ ----------------
const botCache = new Map() // apartmentId -> { bot, at }
async function botFor(apartmentId) {
    if (!apartmentId) return null
    const key = String(apartmentId)
    const hit = botCache.get(key)
    if (hit && Date.now() - hit.at < 60_000) return hit.bot
    const bot = await botModel.findOne({ apartmantId: apartmentId }).lean()
    botCache.set(key, { bot, at: Date.now() })
    return bot
}

async function settingsFor(apartmentId) {
    const Apartment = mongoose.model('Apartment')
    const apt = await Apartment.findById(apartmentId).select('notifySettings billingSettings apartmentName').lean()
    return { settings: normalizeSettings(apt?.notifySettings), apartment: apt }
}

async function tenantApartmentId(tenant) {
    if (tenant?.apartmentId) return tenant.apartmentId
    if (tenant?.room) {
        const Room = mongoose.model('Room')
        const room = await Room.findById(tenant.room?._id || tenant.room).select('apartmentId').lean()
        return room?.apartmentId || null
    }
    return null
}

async function record(entry) {
    try { await NotifyLog.create(entry) } catch (e) { console.warn('NotifyLog:', e.message) }
}

/** ส่งผ่านช่องทางของ social นั้น (telegram: bot / line: LINE OA) */
async function deliver(conn, social, text, button, logBase) {
    const channel = social.socialName === 'line' ? 'line' : 'telegram'
    const r = channel === 'line'
        ? await require('./lineService').push(conn, social.socialId, text, button)
        : await enqueue(conn.token, social.socialId, text, button)
    if (!r.ok && channel === 'telegram' && r.code === 403) {
        // ผู้ใช้บล็อกบอท / ลบแชท
        await SocialAccount.updateOne({ _id: social._id }, { $set: { active: false } }).catch(() => {})
    }
    await record({ ...logBase, channel, socialId: social.socialId, text, status: r.ok ? 'sent' : 'failed', error: r.ok ? undefined : r.error })
    return r.ok ? 'sent' : 'failed'
}

/**
 * เลือกช่องทางที่จะส่งของผู้รับหนึ่งคน จาก socials ที่ผูกไว้ → [{ conn, social }]
 * ส่งเฉพาะช่องทางที่หอเปิดไว้ (settings.channels) และผู้รับเชื่อมไว้จริง (social active)
 */
async function pickRoutes(apartmentId, socials) {
    const { settings } = await settingsFor(apartmentId)
    const channels = settings.channels || { line: true, telegram: true }
    const tg = socials.find((x) => x.socialName === 'telegram')
    const ln = socials.find((x) => x.socialName === 'line')
    const bot = tg && channels.telegram !== false ? await botFor(apartmentId) : null
    const lc = ln && channels.line !== false ? await require('./lineService').channelFor(apartmentId) : null
    const routes = []
    if (bot && tg) routes.push({ conn: bot, social: tg })
    if (lc && ln) routes.push({ conn: lc, social: ln })
    return routes
}

async function deliverAll(routes, text, button, logBase) {
    if (!routes.length) return 'skipped'
    let sent = 0
    for (const { conn, social } of routes) {
        if ((await deliver(conn, social, text, button, logBase)) === 'sent') sent++
    }
    return sent ? 'sent' : 'failed'
}

/**
 * ส่งหาผู้เช่าหนึ่งคน → 'sent' | 'failed' | 'skipped' (ยังไม่เชื่อม/ย้ายออก/หอไม่มีบอท)
 * opts: { kind, text, button, billId, announcementId, apartmentId }
 */
async function sendToTenant(tenantOrId, opts) {
    const tenant = tenantOrId && tenantOrId._id && tenantOrId.firstName !== undefined
        ? tenantOrId
        : await Tenant.findById(tenantOrId?._id || tenantOrId).select('firstName lastName tenancyStatus apartmentId room').populate('room', 'roomNumber apartmentId').lean()
    if (!tenant) return 'skipped'
    if (tenant.tenancyStatus === 'moved') return 'skipped'
    const apartmentId = opts.apartmentId || await tenantApartmentId(tenant)
    if (!apartmentId) return 'skipped'
    const socials = await SocialAccount.find({ tenantId: tenant._id, socialName: { $in: ['telegram', 'line'] }, active: { $ne: false } }).lean()
    if (!socials.length) return 'skipped'
    const routes = await pickRoutes(apartmentId, socials)
    return deliverAll(routes, opts.text, opts.button, {
        apartmentId, kind: opts.kind, recipientType: 'tenant', tenantId: tenant._id,
        recipientName: [tenant.firstName, tenant.lastName].filter(Boolean).join(' '),
        roomNumber: tenant.room?.roomNumber || undefined,
        billId: opts.billId, announcementId: opts.announcementId,
    })
}

/** ส่งหาเจ้าของหอ/staff ที่ผูก Telegram/LINE ของหอนี้ (คนละช่องทางตามการตั้งค่า) */
async function sendToStaff(apartmentId, opts) {
    const socials = await SocialAccount.find({ role: 'staff', apartmentId, socialName: { $in: ['telegram', 'line'] }, active: { $ne: false } }).lean()
    const byAccount = new Map()
    for (const s of socials) {
        const k = String(s.accountId)
        if (!byAccount.has(k)) byAccount.set(k, [])
        byAccount.get(k).push(s)
    }
    let sent = 0, failed = 0
    for (const list of byAccount.values()) {
        const routes = await pickRoutes(apartmentId, list)
        if (!routes.length) continue
        const s = list[0]
        const r = await deliverAll(routes, opts.text, opts.button, {
            apartmentId, kind: opts.kind, recipientType: 'staff', accountId: s.accountId,
            recipientName: s.socialDisplayName || s.socialUsername || '', billId: opts.billId,
        })
        r === 'sent' ? sent++ : failed++
    }
    return { sent, failed }
}

/** จองสิทธิ์ส่งครั้งเดียว (true = ยังไม่เคยส่ง) */
async function claimOnce(key) {
    try {
        await NotifyMark.create({ key })
        return true
    } catch (e) {
        if (e?.code === 11000) return false
        throw e
    }
}

// ---------------- จากแจ้งเตือนในแอป ----------------
const TENANT_SETTING = {
    bill_generated: 'billIssued', bill_revised: 'billIssued',
    payment_confirmed: 'paymentResult', payment_outstanding: 'paymentResult', partial_payment: 'paymentResult', payment_rejected: 'paymentResult',
    bill_recalled: 'billChanges', bill_cancelled: 'billChanges', late_fee_adjusted: 'billChanges',
    bill_due_reminder: null, bill_overdue: null, // ตัวตั้งเวลาเช็คการตั้งค่าเองแล้ว
    repair_updated: 'repairUpdates', repair_message: 'repairUpdates',
    payment_reversed: 'paymentResult',
}
const STAFF_SETTING = {
    payment_waiting: 'ownerNewSlip', payment_confirmed: 'ownerAutoConfirmed',
    repair_new: 'ownerRepair', repair_message: 'ownerRepair',
    security_alert: null, // แจ้งเสมอ (ปิดไม่ได้)
}

async function loadBill(rel) {
    const { Bill } = require('../../frameworks/database/mongoDB/models/bill/bill')
    if (rel?.bill && mongoose.isValidObjectId(rel.bill)) return Bill.findById(rel.bill).lean()
    if (rel?.billId && mongoose.isValidObjectId(rel.billId)) {
        const b = await Bill.findById(rel.billId).lean()
        if (b) return b
    }
    if (rel?.billId) return Bill.findOne({ billId: String(rel.billId) }).lean()
    return null
}

async function fromNotification(n) {
    try {
        if (!n?.type) return
        const type = n.type
        const userType = n.recipient?.userType
        const rel = n.relatedData || {}
        const bill = await loadBill(rel).catch(() => null)

        let apartmentId = rel.apartmentId || bill?.apartment || null
        if (!apartmentId && rel.paymentId) {
            const { Payment } = require('../../frameworks/database/mongoDB/models/bill/bill')
            const p = await Payment.findById(rel.paymentId).select('apartment').lean().catch(() => null)
            apartmentId = p?.apartment || null
        }

        if (userType === 'Owner' || userType === 'Admin') {
            if (!(type in STAFF_SETTING) || !apartmentId) return
            const key = STAFF_SETTING[type]
            const { settings } = await settingsFor(apartmentId)
            if (key && !settings[key]) return
            const text = `${ICON[type] || '🔔'} <b>${esc(n.message?.title)}</b>\n${esc(n.message?.body)}`
            const url = publicUrl(n.message?.actionUrl)
            await sendToStaff(apartmentId, { kind: `staff_${type}`, text, billId: bill?._id, button: url ? { url, text: type.startsWith('repair_') ? 'เปิดเรื่องแจ้งซ่อม' : 'เปิดดูรายการ' } : null })
            return
        }

        if (!(type in TENANT_SETTING)) return
        let tenantId = n.recipient?.tenantId || bill?.tenant
        if (!tenantId && n.recipient?.userId) {
            const t = await Tenant.findOne({ accountId: n.recipient.userId }).select('_id').lean()
            tenantId = t?._id
        }
        if (!tenantId) return

        const tenant = await Tenant.findById(tenantId).select('firstName lastName tenancyStatus apartmentId room').populate('room', 'roomNumber apartmentId').lean()
        if (!tenant) return
        apartmentId = apartmentId || await tenantApartmentId(tenant)
        if (!apartmentId) return
        const { settings, apartment } = await settingsFor(apartmentId)
        const key = TENANT_SETTING[type]
        if (key && !settings[key]) return

        const lines = [`${ICON[type] || '🔔'} <b>${esc(n.message?.title)}</b>`]
        if (apartment?.apartmentName) lines.push(`🏠 ${esc(apartment.apartmentName)}${tenant.room?.roomNumber ? ` · ห้อง ${esc(tenant.room.roomNumber)}` : ''}`)
        lines.push(esc(n.message?.body))
        if (bill && ['bill_generated', 'bill_revised'].includes(type)) {
            const fee = lateFeeForBill(bill, apartment?.billingSettings)
            const due = (Number(bill.totalAmount) || 0) + (Number(fee.amount) || 0) - (Number(bill.paidAmount) || 0)
            lines.push('')
            if (periodText(bill)) lines.push(`📅 รอบบิล: ${periodText(bill)}`)
            lines.push(`💰 ยอดที่ต้องชำระ: <b>${baht(due)} บาท</b>`)
            if (bill.dueDate) lines.push(`⏳ ครบกำหนด: ${thDate(bill.dueDate)}`)
        }
        const url = publicUrl(n.message?.actionUrl)
        const payKinds = ['bill_generated', 'bill_revised', 'payment_rejected', 'payment_outstanding', 'bill_due_reminder', 'bill_overdue', 'late_fee_adjusted']
        await sendToTenant(tenant, {
            kind: type, apartmentId, billId: bill?._id,
            text: lines.join('\n'),
            button: url ? { url, text: type.startsWith('repair_') ? 'เปิดเรื่องแจ้งซ่อม' : payKinds.includes(type) ? 'ดูบิล / ชำระเงิน' : 'เปิดดูบิล' } : null,
        })
    } catch (e) {
        console.error('telegramNotify.fromNotification:', e.message)
    }
}

module.exports = {
    DEFAULT_SETTINGS, normalizeSettings, fromNotification, sendToTenant, sendToStaff, claimOnce,
    publicUrl, esc, baht, thDate, periodText, THAI_MONTHS, ICON, tenantApartmentId, botFor,
}
