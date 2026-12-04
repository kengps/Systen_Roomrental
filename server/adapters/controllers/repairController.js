/**
 * แจ้งซ่อม
 *  ผู้เช่า: แจ้งเรื่อง (หมวด/รายละเอียด/รูป/ความด่วน/เวลาที่สะดวก), คุยในเรื่อง, ยกเลิก (ตอนยังไม่รับเรื่อง),
 *          ยืนยันว่าเรียบร้อย หรือแจ้งว่ายังไม่เรียบร้อย (เปิดเรื่องใหม่)
 *  เจ้าของหอ/staff: รับเรื่อง/นัดวัน/ช่าง/สถานะ/ไม่รับเรื่อง, ค่าใช้จ่าย (เลือกเองว่าเก็บจากผู้เช่าไหม
 *          ถ้าเก็บ → หน้าออกบิลรอบถัดไปเติมรายการให้), คุยในเรื่อง
 *  ทุกขั้นแจ้งเตือนในแอป + Telegram (ผ่าน NotificationService)
 */
const mongoose = require('mongoose')
const RepairRequest = require('../../frameworks/database/mongoDB/models/apartments/repairRequest')
const Tenant = require('../../frameworks/database/mongoDB/models/tenant')
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage')
const { NotificationService } = require('../../frameworks/database/mongoDB/models/apartments/notifications')
const { tenantApartmentId, baht, thDate } = require('../services/telegramNotify')
const { SubmitLogs } = require('../repositories/logactions/logactionsRepository')

const me = (c) => c.get('user')?.id
const log = (action, actor, details) => SubmitLogs({ ipAddress: '', action, actor, details }).catch(() => {})
const wrap = (name, fn) => async (c) => {
    try {
        return await fn(c)
    } catch (e) {
        console.error(`${name} error:`, e)
        return sendResponseHono(c, 500, e.message || 'ทำรายการไม่สำเร็จ')
    }
}
const ok = (c, data) => c.json({ success: true, data })
const readJson = async (c) => { try { return await c.req.json() } catch { return {} } }

const CATEGORY_TH = {
    electric: 'ไฟฟ้า', plumbing: 'ประปา', aircon: 'แอร์', door: 'ประตู/กุญแจ',
    furniture: 'เฟอร์นิเจอร์', internet: 'อินเทอร์เน็ต', other: 'อื่นๆ',
}
const STATUS_TH = {
    open: 'รอรับเรื่อง', accepted: 'รับเรื่องแล้ว', in_progress: 'กำลังซ่อม', done: 'ซ่อมเสร็จแล้ว',
    closed: 'เรียบร้อย', rejected: 'ไม่รับเรื่อง', cancelled: 'ยกเลิก',
}
const ACTIVE = ['open', 'accepted', 'in_progress', 'done']
const AUTO_CLOSE_DAYS = 7
const str = (v, max) => String(v ?? '').trim().slice(0, max)

/** รูปต้องเป็นไฟล์ที่อัปโหลดผ่านระบบ (apartments/uploads/...) ไม่เกิน 3 รูป */
function cleanImages(arr) {
    if (!Array.isArray(arr)) return []
    return arr
        .filter((x) => x && typeof x.key === 'string' && x.key.startsWith('apartments/uploads/') && !x.key.includes('..')
            && typeof x.url === 'string' && /^https?:\/\//.test(x.url))
        .slice(0, 3)
        .map((x) => ({ key: x.key, url: x.url }))
}

async function ownerOfApartment(apartmentId) {
    const apt = await mongoose.model('Apartment').findById(apartmentId).select('owner').lean()
    return apt?.owner || null
}

const label = (r) => `#${r.number || '-'} ${r.title}`

async function notifyOwner(r, type, title, body, priority = 'medium') {
    try {
        const owner = await ownerOfApartment(r.apartmentId)
        if (!owner) return
        await NotificationService.create({
            type,
            recipient: { userId: owner, tenantId: r.tenantId, userType: 'Owner' },
            relatedData: { apartmentId: r.apartmentId, repairId: r._id },
            message: { title, body, actionUrl: `/apartment/repairs?id=${r._id}` },
            channels: ['inapp'],
            priority,
        })
    } catch (e) {
        console.warn(`notify owner ${type}:`, e.message)
    }
}

async function notifyTenant(r, type, title, body) {
    try {
        if (!r.accountId) return
        await NotificationService.create({
            type,
            recipient: { userId: r.accountId, tenantId: r.tenantId, userType: 'User' },
            relatedData: { apartmentId: r.apartmentId, repairId: r._id },
            message: { title, body, actionUrl: `/member/repairs?id=${r._id}` },
            channels: ['inapp'],
            priority: 'medium',
        })
    } catch (e) {
        console.warn(`notify tenant ${type}:`, e.message)
    }
}

/** เรื่องที่ซ่อมเสร็จแล้วแต่ผู้เช่าไม่ตอบเกิน 7 วัน → ปิดเรื่องให้ */
async function autoClose(filter) {
    const before = new Date(Date.now() - AUTO_CLOSE_DAYS * 864e5)
    await RepairRequest.updateMany(
        { ...filter, status: 'done', doneAt: { $lt: before } },
        { $set: { status: 'closed', closedAt: new Date() }, $push: { timeline: { status: 'closed', by: 'system', note: `ปิดอัตโนมัติ (ไม่มีการตอบกลับ ${AUTO_CLOSE_DAYS} วัน)`, at: new Date() } } },
    ).catch(() => {})
}

// ======================= ผู้เช่า =======================
async function myTenant(c) {
    const tenant = await Tenant.findOne({ accountId: me(c) })
        .select('firstName lastName accountId apartmentId room tenancyStatus').populate('room', 'roomNumber apartmentId').lean()
    if (!tenant) return null
    const apartmentId = await tenantApartmentId(tenant)
    return apartmentId ? { tenant, apartmentId } : null
}

async function myRepair(c) {
    const mine = await myTenant(c)
    const id = c.req.param('id')
    if (!mine || !mongoose.isValidObjectId(id)) return { mine }
    const r = await RepairRequest.findOne({ _id: id, tenantId: mine.tenant._id })
    return { mine, r }
}

// GET /my-repairs
exports.myRepairs = wrap('myRepairs', async (c) => {
    const mine = await myTenant(c)
    if (!mine) return ok(c, [])
    await autoClose({ tenantId: mine.tenant._id })
    const items = await RepairRequest.find({ tenantId: mine.tenant._id }).sort({ createdAt: -1 }).limit(200).lean()
    return ok(c, items)
})

// POST /my-repairs  { category, title, detail, urgency, availableTime, images }
exports.createRepair = wrap('createRepair', async (c) => {
    const mine = await myTenant(c)
    if (!mine) return sendResponseHono(c, 404, 'ไม่พบข้อมูลผู้เช่า')
    if (mine.tenant.tenancyStatus === 'moved') return sendResponseHono(c, 403, 'ผู้เช่าที่ย้ายออกแล้วแจ้งซ่อมไม่ได้')
    const b = await readJson(c)
    const title = str(b.title, 120)
    if (!title) return sendResponseHono(c, 400, 'กรุณากรอกหัวข้อ')
    const openCount = await RepairRequest.countDocuments({ tenantId: mine.tenant._id, status: 'open' })
    if (openCount >= 10) return sendResponseHono(c, 429, 'มีเรื่องที่รอรับอยู่หลายเรื่องแล้ว กรุณารอเจ้าของหอรับเรื่องก่อน')

    const last = await RepairRequest.findOne({ apartmentId: mine.apartmentId }).sort({ number: -1 }).select('number').lean()
    const t = mine.tenant
    const r = await RepairRequest.create({
        apartmentId: mine.apartmentId,
        number: (last?.number || 0) + 1,
        tenantId: t._id,
        accountId: t.accountId,
        tenantName: [t.firstName, t.lastName].filter(Boolean).join(' '),
        roomNumber: t.room?.roomNumber || '',
        category: CATEGORY_TH[b.category] ? b.category : 'other',
        title,
        detail: str(b.detail, 2000),
        urgency: b.urgency === 'urgent' ? 'urgent' : 'normal',
        availableTime: str(b.availableTime, 200),
        images: cleanImages(b.images),
        timeline: [{ status: 'open', by: 'tenant', at: new Date() }],
    })
    const urgent = r.urgency === 'urgent'
    await notifyOwner(r, 'repair_new', `${urgent ? '🔴 ด่วน · ' : ''}แจ้งซ่อมใหม่ ห้อง ${r.roomNumber || '-'}`,
        `${label(r)} (${CATEGORY_TH[r.category]})${r.detail ? `\n${r.detail.slice(0, 200)}` : ''}${r.availableTime ? `\nเวลาที่สะดวก: ${r.availableTime}` : ''}`,
        urgent ? 'urgent' : 'high')
    log('repair:create', me(c), { id: r._id, number: r.number })
    return ok(c, r)
})

// POST /my-repairs/:id/messages  { text, images }
exports.myRepairMessage = wrap('myRepairMessage', async (c) => {
    const { mine, r } = await myRepair(c)
    if (!r) return sendResponseHono(c, 404, 'ไม่พบเรื่องแจ้งซ่อม')
    if (r.status === 'cancelled') return sendResponseHono(c, 409, 'เรื่องนี้ถูกยกเลิกแล้ว')
    const b = await readJson(c)
    const text = str(b.text, 1000)
    const images = cleanImages(b.images)
    if (!text && !images.length) return sendResponseHono(c, 400, 'กรุณาพิมพ์ข้อความหรือแนบรูป')
    r.messages.push({ by: 'tenant', accountId: me(c), name: r.tenantName, text, images })
    await r.save()
    await notifyOwner(r, 'repair_message', `ผู้เช่าตอบเรื่องแจ้งซ่อม ห้อง ${r.roomNumber || '-'}`,
        `${label(r)}\n${text || '(ส่งรูปภาพ)'}`)
    return ok(c, r)
})

// POST /my-repairs/:id/cancel
exports.myRepairCancel = wrap('myRepairCancel', async (c) => {
    const { r } = await myRepair(c)
    if (!r) return sendResponseHono(c, 404, 'ไม่พบเรื่องแจ้งซ่อม')
    if (r.status !== 'open') return sendResponseHono(c, 409, 'ยกเลิกได้เฉพาะเรื่องที่ยังไม่รับเรื่อง')
    r.status = 'cancelled'
    r.timeline.push({ status: 'cancelled', by: 'tenant' })
    await r.save()
    await notifyOwner(r, 'repair_message', `ผู้เช่ายกเลิกแจ้งซ่อม ห้อง ${r.roomNumber || '-'}`, label(r), 'low')
    return ok(c, r)
})

// POST /my-repairs/:id/confirm  { ok: true|false, note }
exports.myRepairConfirm = wrap('myRepairConfirm', async (c) => {
    const { r } = await myRepair(c)
    if (!r) return sendResponseHono(c, 404, 'ไม่พบเรื่องแจ้งซ่อม')
    if (r.status !== 'done') return sendResponseHono(c, 409, 'ยืนยันได้เมื่อเจ้าของหอแจ้งว่าซ่อมเสร็จแล้ว')
    const b = await readJson(c)
    const note = str(b.note, 500)
    if (b.ok) {
        r.status = 'closed'
        r.closedAt = new Date()
        r.timeline.push({ status: 'closed', by: 'tenant', note })
        if (note) r.messages.push({ by: 'tenant', accountId: me(c), name: r.tenantName, text: note })
        await r.save()
        await notifyOwner(r, 'repair_message', `ผู้เช่ายืนยันซ่อมเรียบร้อย ห้อง ${r.roomNumber || '-'}`, `${label(r)}${note ? `\n${note}` : ''}`, 'low')
    } else {
        if (!note) return sendResponseHono(c, 400, 'กรุณาบอกว่ายังไม่เรียบร้อยตรงไหน')
        r.status = 'open'
        r.reopenCount = (r.reopenCount || 0) + 1
        r.doneAt = undefined
        r.timeline.push({ status: 'open', by: 'tenant', note: `ยังไม่เรียบร้อย: ${note}` })
        r.messages.push({ by: 'tenant', accountId: me(c), name: r.tenantName, text: `ยังไม่เรียบร้อย: ${note}` })
        await r.save()
        await notifyOwner(r, 'repair_new', `แจ้งซ่อมถูกเปิดใหม่ ห้อง ${r.roomNumber || '-'}`, `${label(r)}\nยังไม่เรียบร้อย: ${note}`, 'high')
    }
    return ok(c, r)
})

// ======================= เจ้าของหอ / staff =======================
// GET /repairs?apartmentId=&status=active|all|<status>&q=
exports.listRepairs = wrap('listRepairs', async (c) => {
    const apartmentId = c.req.query('apartmentId')
    if (!apartmentId || !mongoose.isValidObjectId(apartmentId)) return sendResponseHono(c, 400, 'apartmentId is required')
    await autoClose({ apartmentId })
    const status = c.req.query('status') || 'active'
    const filter = { apartmentId }
    if (status === 'active') filter.status = { $in: ACTIVE }
    else if (STATUS_TH[status]) filter.status = status
    const q = str(c.req.query('q'), 60)
    if (q) {
        const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        filter.$or = [{ title: re }, { roomNumber: re }, { tenantName: re }, { detail: re }]
    }
    const items = await RepairRequest.find(filter).sort({ createdAt: -1 }).limit(300).lean()
    // เรื่องด่วน/รอรับเรื่องขึ้นก่อน
    const rank = (r) => (r.status === 'open' ? (r.urgency === 'urgent' ? 0 : 1) : r.status === 'done' ? 3 : 2)
    if (status === 'active') items.sort((a, b) => rank(a) - rank(b) || new Date(b.createdAt) - new Date(a.createdAt))
    return ok(c, items)
})

// GET /repairs/counts?apartmentId=  → { open, active }
exports.repairCounts = wrap('repairCounts', async (c) => {
    const apartmentId = c.req.query('apartmentId')
    if (!apartmentId || !mongoose.isValidObjectId(apartmentId)) return ok(c, { open: 0, active: 0 })
    const [open, active] = await Promise.all([
        RepairRequest.countDocuments({ apartmentId, status: 'open' }),
        RepairRequest.countDocuments({ apartmentId, status: { $in: ACTIVE } }),
    ])
    return ok(c, { open, active })
})

// PATCH /repairs/:id  { status, scheduledAt, technician, rejectReason, cost: { amount, chargeTenant, note } }
exports.updateRepair = wrap('updateRepair', async (c) => {
    const r = await RepairRequest.findById(c.req.param('id'))
    if (!r) return sendResponseHono(c, 404, 'ไม่พบเรื่องแจ้งซ่อม')
    const b = await readJson(c)
    const changes = []
    const prevStatus = r.status

    if (b.status !== undefined && b.status !== r.status) {
        const allowed = ['accepted', 'in_progress', 'done', 'rejected', 'closed', 'open']
        if (!allowed.includes(b.status)) return sendResponseHono(c, 400, 'สถานะไม่ถูกต้อง')
        if (r.status === 'cancelled') return sendResponseHono(c, 409, 'ผู้เช่ายกเลิกเรื่องนี้แล้ว')
        if (b.status === 'rejected' && !str(b.rejectReason, 500)) return sendResponseHono(c, 400, 'กรุณาระบุเหตุผลที่ไม่รับเรื่อง')
        r.status = b.status
        if (b.status === 'done') r.doneAt = new Date()
        if (b.status === 'closed') r.closedAt = new Date()
        if (b.status === 'rejected') r.rejectReason = str(b.rejectReason, 500)
        r.timeline.push({ status: b.status, by: 'staff', note: b.status === 'rejected' ? r.rejectReason : str(b.note, 300) })
        changes.push('status')
    }
    if (b.scheduledAt !== undefined) {
        const d = b.scheduledAt ? new Date(b.scheduledAt) : null
        if (d && Number.isNaN(d.getTime())) return sendResponseHono(c, 400, 'วันนัดไม่ถูกต้อง')
        if (String(d?.getTime() || '') !== String(r.scheduledAt?.getTime() || '')) {
            r.scheduledAt = d || undefined
            changes.push('schedule')
        }
    }
    if (b.technician !== undefined) r.technician = str(b.technician, 120)
    if (b.cost && typeof b.cost === 'object') {
        const amount = Math.max(0, Math.round((Number(b.cost.amount) || 0) * 100) / 100)
        const chargeTenant = !!b.cost.chargeTenant
        const costChanged = amount !== (r.cost?.amount || 0) || chargeTenant !== !!r.cost?.chargeTenant
        if (costChanged && r.cost?.billId) return sendResponseHono(c, 409, 'ค่าซ่อมนี้ถูกรวมในบิลแล้ว แก้ไขไม่ได้')
        r.cost = { ...(r.cost?.toObject?.() || r.cost || {}), amount, chargeTenant, note: str(b.cost.note, 300) }
        if (costChanged && chargeTenant && amount > 0) changes.push('cost')
    }
    await r.save()

    // แจ้งผู้เช่า
    const lines = []
    if (changes.includes('status')) {
        if (r.status === 'rejected') lines.push(`เหตุผล: ${r.rejectReason}`)
        if (r.status === 'done') lines.push('กรุณาตรวจดูแล้วกด "เรียบร้อย" หรือ "ยังไม่เรียบร้อย" ในหน้าแจ้งซ่อม')
    }
    if (r.scheduledAt && (changes.includes('schedule') || (changes.includes('status') && r.status === 'accepted'))) {
        const t = new Date(r.scheduledAt.getTime() + 7 * 3600e3)
        lines.push(`นัดเข้าซ่อม: ${thDate(r.scheduledAt)} ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')} น.`)
    }
    if (r.technician && (changes.includes('schedule') || changes.includes('status'))) lines.push(`ช่าง: ${r.technician}`)
    if (changes.includes('cost')) lines.push(`ค่าซ่อม ${baht(r.cost.amount)} บาท จะรวมในบิลค่าเช่ารอบถัดไป${r.cost.note ? ` (${r.cost.note})` : ''}`)
    if (changes.length) {
        const title = changes.includes('status') ? `แจ้งซ่อม #${r.number}: ${STATUS_TH[r.status]}`
            : changes.includes('schedule') ? `แจ้งซ่อม #${r.number}: นัดวันเข้าซ่อม` : `แจ้งซ่อม #${r.number}: ค่าใช้จ่าย`
        await notifyTenant(r, 'repair_updated', title, [r.title, ...lines].join('\n'))
    }
    log('repair:update', me(c), { id: r._id, from: prevStatus, to: r.status, changes })
    return ok(c, r)
})

// POST /repairs/:id/messages  { text, images }
exports.staffRepairMessage = wrap('staffRepairMessage', async (c) => {
    const r = await RepairRequest.findById(c.req.param('id'))
    if (!r) return sendResponseHono(c, 404, 'ไม่พบเรื่องแจ้งซ่อม')
    const b = await readJson(c)
    const text = str(b.text, 1000)
    const images = cleanImages(b.images)
    if (!text && !images.length) return sendResponseHono(c, 400, 'กรุณาพิมพ์ข้อความหรือแนบรูป')
    r.messages.push({ by: 'staff', accountId: me(c), name: 'เจ้าของหอ', text, images })
    await r.save()
    await notifyTenant(r, 'repair_message', `เจ้าของหอตอบเรื่องแจ้งซ่อม #${r.number}`, `${r.title}\n${text || '(ส่งรูปภาพ)'}`)
    return ok(c, r)
})

// ======================= ใช้ในหน้าออกบิล =======================
/** ค่าซ่อมที่ต้องเก็บจากผู้เช่าและยังไม่เข้าบิล → Map(tenantId → [{_id, number, title, amount}]) */
exports.pendingRepairCharges = async (apartmentId) => {
    const rows = await RepairRequest.find({
        apartmentId, status: { $in: ['done', 'closed'] },
        'cost.chargeTenant': true, 'cost.amount': { $gt: 0 }, 'cost.billId': null,
    }).select('tenantId number title cost').lean()
    const map = new Map()
    for (const r of rows) {
        const k = String(r.tenantId)
        if (!map.has(k)) map.set(k, [])
        map.get(k).push({ _id: r._id, number: r.number, title: r.title, amount: r.cost.amount })
    }
    return map
}

/** ผูกค่าซ่อมกับบิลที่ออก (เฉพาะของผู้เช่าคนนั้นที่ยังไม่เข้าบิล) */
exports.markRepairsBilled = async (repairIds, tenantId, billId) => {
    const ids = (Array.isArray(repairIds) ? repairIds : []).filter((x) => mongoose.isValidObjectId(x))
    if (!ids.length) return 0
    const r = await RepairRequest.updateMany(
        { _id: { $in: ids }, tenantId, 'cost.chargeTenant': true, 'cost.billId': null },
        { $set: { 'cost.billId': billId, 'cost.billedAt': new Date() } },
    )
    return r.modifiedCount || 0
}

/** บิลถูกยกเลิก → ค่าซ่อมกลับไปรอเข้าบิลใหม่ */
exports.releaseRepairsFromBill = async (billId) => {
    await RepairRequest.updateMany({ 'cost.billId': billId }, { $unset: { 'cost.billId': '', 'cost.billedAt': '' } }).catch(() => {})
}

exports.CATEGORY_TH = CATEGORY_TH
exports.STATUS_TH = STATUS_TH
