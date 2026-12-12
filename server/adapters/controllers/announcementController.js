/**
 * ประกาศของหอ
 *  เจ้าของหอ: สร้าง/แก้/ลบ, เลือกให้เป็นข้อความวิ่งตามช่วงเวลา, ส่งทาง Telegram ให้ผู้เช่าทุกคน
 *  ผู้เช่า: ดูประกาศย้อนหลัง + ข้อความวิ่งที่อยู่ในช่วงเวลา
 */
const mongoose = require('mongoose')
const Announcement = require('../../frameworks/database/mongoDB/models/apartments/announcement')
const Tenant = require('../../frameworks/database/mongoDB/models/tenant')
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage')
const { sendToTenant, esc, publicUrl, tenantApartmentId, normalizeSettings } = require('../services/telegramNotify')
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
const LEVELS = ['info', 'important', 'urgent']
const LEVEL_ICON = { info: '📢', important: '📌', urgent: '🚨' }

/** ตรวจ/ทำความสะอาดข้อมูลจากฟอร์ม → { error } | { value } */
function clean(body = {}) {
    const title = String(body.title || '').trim()
    if (!title) return { error: 'กรุณากรอกหัวข้อประกาศ' }
    if (title.length > 150) return { error: 'หัวข้อยาวเกิน 150 ตัวอักษร' }
    const text = String(body.body || '').trim()
    if (text.length > 3000) return { error: 'เนื้อหายาวเกิน 3000 ตัวอักษร' }
    const marquee = !!body.marquee
    let marqueeStart = null
    let marqueeEnd = null
    if (marquee) {
        marqueeStart = body.marqueeStart ? new Date(body.marqueeStart) : new Date()
        marqueeEnd = body.marqueeEnd ? new Date(body.marqueeEnd) : null
        if (Number.isNaN(marqueeStart.getTime())) return { error: 'วันเริ่มข้อความวิ่งไม่ถูกต้อง' }
        if (!marqueeEnd || Number.isNaN(marqueeEnd.getTime())) return { error: 'กรุณาระบุวัน-เวลาสิ้นสุดของข้อความวิ่ง' }
        if (marqueeEnd <= marqueeStart) return { error: 'วันสิ้นสุดต้องหลังวันเริ่ม' }
    }
    return {
        value: {
            title, body: text,
            level: LEVELS.includes(body.level) ? body.level : 'info',
            marquee, marqueeStart, marqueeEnd,
            pinned: !!body.pinned,
        },
    }
}

/** ผู้เช่าที่ยังพักอยู่ของหอ (ทั้งที่มี apartmentId และที่ผูกผ่านห้อง) */
async function activeTenantsOf(apartmentId) {
    const Room = mongoose.model('Room')
    const roomIds = await Room.find({ apartmentId }).distinct('_id')
    return Tenant.find({
        tenancyStatus: { $ne: 'moved' },
        $or: [{ apartmentId }, { apartmentId: null, room: { $in: roomIds } }, { apartmentId: { $exists: false }, room: { $in: roomIds } }],
    }).select('firstName lastName tenancyStatus apartmentId room').populate('room', 'roomNumber apartmentId').lean()
}

/** ส่งประกาศทาง LINE/Telegram (ทำเบื้องหลัง) แล้วบันทึกผล */
async function broadcast(ann) {
    const Apartment = mongoose.model('Apartment')
    const apt = await Apartment.findById(ann.apartmentId).select('notifySettings').lean().catch(() => null)
    if (apt && normalizeSettings(apt.notifySettings).announcements === false) {
        const result = { sent: 0, failed: 0, skipped: 0, disabled: true }
        await Announcement.updateOne({ _id: ann._id }, { $set: { telegramSentAt: new Date(), telegramResult: result } })
        return result
    }
    const tenants = await activeTenantsOf(ann.apartmentId)
    const lines = [`${LEVEL_ICON[ann.level] || '📢'} <b>ประกาศ: ${esc(ann.title)}</b>`]
    if (ann.body) lines.push('', esc(ann.body))
    const url = publicUrl('/member/announcements')
    const result = { sent: 0, failed: 0, skipped: 0 }
    for (const t of tenants) {
        const r = await sendToTenant(t, {
            kind: 'announcement', apartmentId: ann.apartmentId, announcementId: ann._id,
            text: lines.join('\n'), button: url ? { url, text: 'ดูประกาศทั้งหมด' } : null,
        }).catch(() => 'failed')
        result[r] = (result[r] || 0) + 1
    }
    await Announcement.updateOne({ _id: ann._id }, { $set: { telegramSentAt: new Date(), telegramResult: result } })
    return result
}

const startBroadcast = (ann) => {
    broadcast(ann).catch((e) => console.error('announcement broadcast:', e.message))
}

// ---------- เจ้าของหอ ----------
// GET /announcements?apartmentId=
exports.listAnnouncements = wrap('listAnnouncements', async (c) => {
    const apartmentId = c.req.query('apartmentId')
    if (!apartmentId || !mongoose.isValidObjectId(apartmentId)) return sendResponseHono(c, 400, 'apartmentId is required')
    const items = await Announcement.find({ apartmentId }).sort({ pinned: -1, createdAt: -1 }).limit(500).lean()
    return ok(c, items)
})

// POST /announcements  { apartmentId, title, body, level, marquee, marqueeStart, marqueeEnd, pinned, sendTelegram }
exports.createAnnouncement = wrap('createAnnouncement', async (c) => {
    const body = await c.req.json().catch(() => ({}))
    if (!body.apartmentId || !mongoose.isValidObjectId(body.apartmentId)) return sendResponseHono(c, 400, 'apartmentId is required')
    const { error, value } = clean(body)
    if (error) return sendResponseHono(c, 400, error)
    const ann = await Announcement.create({ ...value, apartmentId: body.apartmentId, sendTelegram: !!body.sendTelegram, createdBy: me(c) })
    if (ann.sendTelegram) startBroadcast(ann.toObject())
    log('announcement:create', me(c), { id: ann._id, title: ann.title })
    return ok(c, ann)
})

// PUT /announcements/:id
exports.updateAnnouncement = wrap('updateAnnouncement', async (c) => {
    const body = await c.req.json().catch(() => ({}))
    const { error, value } = clean(body)
    if (error) return sendResponseHono(c, 400, error)
    const ann = await Announcement.findByIdAndUpdate(c.req.param('id'), { $set: { ...value, updatedBy: me(c) } }, { new: true }).lean()
    if (!ann) return sendResponseHono(c, 404, 'ไม่พบประกาศ')
    log('announcement:update', me(c), { id: ann._id })
    return ok(c, ann)
})

// DELETE /announcements/:id
exports.deleteAnnouncement = wrap('deleteAnnouncement', async (c) => {
    const ann = await Announcement.findByIdAndDelete(c.req.param('id')).lean()
    if (!ann) return sendResponseHono(c, 404, 'ไม่พบประกาศ')
    log('announcement:delete', me(c), { id: ann._id, title: ann.title })
    return ok(c, { _id: ann._id })
})

// POST /announcements/:id/send-telegram — ส่ง (ซ้ำ) ทาง Telegram
exports.sendAnnouncementTelegram = wrap('sendAnnouncementTelegram', async (c) => {
    const ann = await Announcement.findByIdAndUpdate(c.req.param('id'), { $set: { sendTelegram: true } }, { new: true }).lean()
    if (!ann) return sendResponseHono(c, 404, 'ไม่พบประกาศ')
    startBroadcast(ann)
    log('announcement:sendTelegram', me(c), { id: ann._id })
    return ok(c, ann)
})

// ---------- ผู้เช่า ----------
// GET /my-announcements → { items, marquee }
exports.myAnnouncements = wrap('myAnnouncements', async (c) => {
    const tenant = await Tenant.findOne({ accountId: me(c) }).select('apartmentId room').lean()
    if (!tenant) return ok(c, { items: [], marquee: [] })
    const apartmentId = await tenantApartmentId(tenant)
    if (!apartmentId) return ok(c, { items: [], marquee: [] })
    const now = new Date()
    const items = await Announcement.find({ apartmentId })
        .select('title body level marquee marqueeStart marqueeEnd pinned createdAt updatedAt')
        .sort({ pinned: -1, createdAt: -1 }).limit(200).lean()
    const marquee = items.filter((a) => a.marquee && (!a.marqueeStart || new Date(a.marqueeStart) <= now) && a.marqueeEnd && new Date(a.marqueeEnd) > now)
    return ok(c, { items, marquee })
})
