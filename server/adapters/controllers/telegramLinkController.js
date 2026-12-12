const mongoose = require('mongoose')
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage')
const {
    linkInfoByTenantId, linkInfoByAccountId, staffLinkInfo, unlinkStaff, unlinkTenant, resetTenantCode,
    unlinkByAccountId, resetCodeByAccountId,
} = require('../services/telegramLink')
const { normalizeSettings, DEFAULT_SETTINGS } = require('../services/telegramNotify')
const { NotifyLog } = require('../../frameworks/database/mongoDB/models/notifyModels')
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

// ---------- ผู้เช่า ----------
// GET /tenants/:tenantId/telegram-link?refresh=1  (เจ้าของหอ/staff)
exports.tenantTelegramLink = wrap('tenantTelegramLink', async (c) => {
    const data = await linkInfoByTenantId(c.req.param('tenantId'), { refresh: c.req.query('refresh') === '1' })
    if (!data) return sendResponseHono(c, 404, 'ไม่พบผู้เช่า')
    return ok(c, data)
})

// DELETE /tenants/:tenantId/telegram-link
exports.unlinkTenantTelegram = wrap('unlinkTenantTelegram', async (c) => {
    const tenantId = c.req.param('tenantId')
    const channel = c.req.query('channel') === 'line' ? 'line' : 'telegram'
    const n = await unlinkTenant(tenantId, channel)
    log('telegram:unlinkTenant', me(c), { tenantId, channel, removed: n })
    return ok(c, await linkInfoByTenantId(tenantId))
})

// POST /tenants/:tenantId/telegram-link/reset — สร้างรหัสใหม่ ลิงก์/QR เดิมใช้ไม่ได้
exports.resetTenantTelegram = wrap('resetTenantTelegram', async (c) => {
    const tenantId = c.req.param('tenantId')
    await resetTenantCode(tenantId)
    log('telegram:resetTenantCode', me(c), { tenantId })
    return ok(c, await linkInfoByTenantId(tenantId))
})

// GET /my-telegram-link?refresh=1  (ผู้เช่าที่ล็อกอินอยู่)
exports.myTelegramLink = wrap('myTelegramLink', async (c) => {
    if (!me(c)) return sendResponseHono(c, 401, 'Unauthorized')
    const data = await linkInfoByAccountId(me(c), { refresh: c.req.query('refresh') === '1' })
    if (!data) return sendResponseHono(c, 404, 'ไม่พบข้อมูลผู้เช่า')
    return ok(c, data)
})

// DELETE /my-telegram-link?channel=line|telegram  (ผู้เช่ายกเลิกการเชื่อมของตัวเอง)
exports.myUnlinkTelegram = wrap('myUnlinkTelegram', async (c) => {
    if (!me(c)) return sendResponseHono(c, 401, 'Unauthorized')
    const channel = c.req.query('channel') === 'line' ? 'line' : 'telegram'
    await unlinkByAccountId(me(c), channel)
    return ok(c, await linkInfoByAccountId(me(c)))
})

// POST /my-telegram-link/reset  (ผู้เช่าสร้างรหัสใหม่ของตัวเอง ลิงก์/QR เดิมใช้ไม่ได้)
exports.myResetTelegram = wrap('myResetTelegram', async (c) => {
    if (!me(c)) return sendResponseHono(c, 401, 'Unauthorized')
    await resetCodeByAccountId(me(c))
    return ok(c, await linkInfoByAccountId(me(c)))
})

// ---------- เจ้าของหอ/staff ----------
const needApartment = (c) => {
    const id = c.req.query('apartmentId')
    return id && mongoose.isValidObjectId(id) ? id : null
}

// GET /telegram-staff-link?apartmentId=&refresh=1
exports.staffTelegramLink = wrap('staffTelegramLink', async (c) => {
    const apartmentId = needApartment(c)
    if (!apartmentId) return sendResponseHono(c, 400, 'apartmentId is required')
    return ok(c, await staffLinkInfo(me(c), apartmentId, { refresh: c.req.query('refresh') === '1' }))
})

// DELETE /telegram-staff-link?apartmentId=
exports.unlinkStaffTelegram = wrap('unlinkStaffTelegram', async (c) => {
    const apartmentId = needApartment(c)
    if (!apartmentId) return sendResponseHono(c, 400, 'apartmentId is required')
    await unlinkStaff(me(c), apartmentId, c.req.query('channel') === 'line' ? 'line' : 'telegram')
    return ok(c, await staffLinkInfo(me(c), apartmentId))
})

// ---------- ตั้งค่าแจ้งเตือน ----------
// GET /notify-settings?apartmentId=
exports.getNotifySettings = wrap('getNotifySettings', async (c) => {
    const apartmentId = needApartment(c)
    if (!apartmentId) return sendResponseHono(c, 400, 'apartmentId is required')
    const apt = await mongoose.model('Apartment').findById(apartmentId).select('notifySettings').lean()
    if (!apt) return sendResponseHono(c, 404, 'ไม่พบหอพัก')
    return ok(c, { settings: normalizeSettings(apt.notifySettings), defaults: DEFAULT_SETTINGS })
})

// PUT /notify-settings  { apartmentId, settings }
exports.updateNotifySettings = wrap('updateNotifySettings', async (c) => {
    const body = await c.req.json().catch(() => ({}))
    const apartmentId = body.apartmentId
    if (!apartmentId || !mongoose.isValidObjectId(apartmentId)) return sendResponseHono(c, 400, 'apartmentId is required')
    const settings = normalizeSettings(body.settings || {})
    const apt = await mongoose.model('Apartment').findByIdAndUpdate(apartmentId, { $set: { notifySettings: settings } }, { new: true })
        .select('notifySettings').lean()
    if (!apt) return sendResponseHono(c, 404, 'ไม่พบหอพัก')
    log('notify:updateSettings', me(c), { apartmentId, settings })
    return ok(c, { settings: normalizeSettings(apt.notifySettings), defaults: DEFAULT_SETTINGS })
})

// ---------- ประวัติการส่ง ----------
// GET /notify-logs?apartmentId=&page=1&limit=20&status=&kind=&q=
exports.listNotifyLogs = wrap('listNotifyLogs', async (c) => {
    const apartmentId = needApartment(c)
    if (!apartmentId) return sendResponseHono(c, 400, 'apartmentId is required')
    const page = Math.max(1, Number(c.req.query('page')) || 1)
    const limit = Math.min(100, Math.max(1, Number(c.req.query('limit')) || 20))
    const filter = { apartmentId }
    const status = c.req.query('status')
    if (['sent', 'failed', 'skipped'].includes(status)) filter.status = status
    const kind = c.req.query('kind')
    if (kind) filter.kind = kind === 'staff' ? { $regex: '^staff_' } : kind
    const q = String(c.req.query('q') || '').trim()
    if (q) {
        const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        filter.$or = [{ recipientName: re }, { roomNumber: re }, { text: re }]
    }
    const [items, total, failed] = await Promise.all([
        NotifyLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
        NotifyLog.countDocuments(filter),
        NotifyLog.countDocuments({ apartmentId, status: 'failed', createdAt: { $gte: new Date(Date.now() - 7 * 864e5) } }),
    ])
    return ok(c, { items, total, page, limit, failedLast7Days: failed })
})
