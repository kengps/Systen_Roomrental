// ผูกบัญชี Telegram ของผู้เช่าผ่านลิงก์ t.me/<บอท>?start=<signature>
// - ดึงข้อความจากบอททุกหออัตโนมัติ (TELEGRAM_POLL_SECONDS, ค่าเริ่มต้น 60, 0 = ปิด)
// - ผูกบัญชีแล้วตอบกลับผู้เช่าในแชท
// - หน้าเว็บกด "ตรวจสอบ" เพื่อดึงทันทีได้ (syncApartment)
const botModel = require('../../frameworks/database/mongoDB/models/botModel')
const SocialAccounModel = require('../../frameworks/database/mongoDB/models/socailAccountModel')
const Tenant = require('../../frameworks/database/mongoDB/models/tenant')
const { saveTelegramUpdates } = require('../repositories/telegramUpdate')

const crypto = require('crypto')
const mongoose = require('mongoose')

const TG = (token, method) => `https://api.telegram.org/bot${token}/${method}`

// ---------- ลิงก์ของเจ้าของหอ/staff: /start s_<accountId><apartmentId><ลายเซ็น 10 ตัว> (≤ 64 ตัวอักษร) ----------
const STAFF_ROLES = ['Owner', 'Admin', 'Developer']
const staffSig = (accountId, apartmentId) => crypto
    .createHmac('sha256', String(process.env.JWT_SECRET || 'roomrental-telegram'))
    .update(`staff:${accountId}:${apartmentId}`).digest('base64url').slice(0, 10)
const staffPayload = (accountId, apartmentId) => `s_${accountId}${apartmentId}${staffSig(accountId, apartmentId)}`
const STAFF_RE = /^\/start(?:@\w+)?\s+s_([0-9a-f]{24})([0-9a-f]{24})([A-Za-z0-9_-]{10})$/

async function loadStaffAccount(accountId) {
    const Profile = require('../../frameworks/database/mongoDB/models/profile')
    const acc = await Profile.findById(accountId).select('-password').populate('role', 'name').lean()
    if (!acc || acc.enabled === false || !STAFF_ROLES.includes(String(acc.role?.name || '').trim())) return null
    return acc
}

/** ตรวจ payload s_<accountId><apartmentId><ลายเซ็น> (ใช้ทั้ง Telegram และ LINE) */
async function verifyStaffPayload(payload) {
    const mm = String(payload || '').match(/^s_([0-9a-f]{24})([0-9a-f]{24})([A-Za-z0-9_-]{10})$/)
    if (!mm) return { ok: false, message: '❌ ลิงก์นี้ใช้ไม่ได้ กรุณาเปิดลิงก์ใหม่จากหน้าตั้งค่าแจ้งเตือน' }
    const [, accountId, apartmentId, sig] = mm
    const expect = staffSig(accountId, apartmentId)
    const ok = sig.length === expect.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))
    if (!ok) return { ok: false, message: '❌ ลิงก์นี้ใช้ไม่ได้ กรุณาเปิดลิงก์ใหม่จากหน้าตั้งค่าแจ้งเตือน' }
    const acc = await loadStaffAccount(accountId)
    const { canAccessApartment } = require('../../frameworks/webserver/middleware/scope')
    if (!acc || !(await canAccessApartment(acc, apartmentId))) return { ok: false, message: '❌ บัญชีนี้ไม่มีสิทธิ์ในหอนี้' }
    return { ok: true, accountId, apartmentId, username: acc.username }
}

/** ผูกบัญชีเจ้าของหอ/staff จากข้อความ /start s_... → ข้อความตอบกลับ */
async function linkStaffFromMessage(bot, m) {
    const mm = String(m.text || '').trim().match(STAFF_RE)
    if (!mm) return null
    const v = await verifyStaffPayload(`s_${mm[1]}${mm[2]}${mm[3]}`)
    if (!v.ok) return v.message
    const { accountId, apartmentId } = v
    if (String(bot.apartmantId) !== apartmentId) return '❌ ลิงก์นี้ใช้ไม่ได้ กรุณาเปิดลิงก์ใหม่จากหน้าตั้งค่าแจ้งเตือน'
    const acc = { username: v.username }
    await SocialAccounModel.findOneAndUpdate(
        { role: 'staff', accountId, apartmentId, socialName: 'telegram' },
        { $set: { socialId: String(m.chat_id), socialDisplayName: m.from || null, active: true } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
    )
    return `✅ <b>เชื่อมต่อสำเร็จ</b>\nบัญชี ${esc(acc.username)} จะได้รับแจ้งเตือนของหอทางแชทนี้ (เช่น มีสลิปรอตรวจ)`
}

// ---------- ชื่อผู้ใช้ของบอท (getMe) ----------
const usernameCache = new Map() // botId -> { token, username }

async function getBotUsername(bot) {
    const key = String(bot._id)
    const hit = usernameCache.get(key)
    if (hit && hit.token === bot.token) return hit.username
    try {
        const res = await fetch(TG(bot.token, 'getMe'))
        const j = await res.json()
        const username = j?.ok ? j.result?.username || null : null
        if (username) usernameCache.set(key, { token: bot.token, username })
        return username
    } catch (e) {
        console.error('telegram getMe error:', e.message)
        return null
    }
}

async function sendText(bot, chatId, text) {
    try {
        await fetch(TG(bot.token, 'sendMessage'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
        })
    } catch (e) {
        console.error('telegram reply error:', e.message)
    }
}

const esc = (s) => String(s ?? '').replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]))

// ---------- ดึงข้อความของบอทหนึ่งตัว ----------
const offsets = new Map()   // botId -> update_id ถัดไป
const running = new Map()   // botId -> Promise (กันดึงซ้อนกัน)
const lastRun = new Map()   // botId -> เวลา

async function _syncBot(bot) {
    const key = String(bot._id)
    const body = { timeout: 0, allowed_updates: ['message', 'my_chat_member'] }
    if (offsets.has(key)) body.offset = offsets.get(key)

    const res = await fetch(TG(bot.token, 'getUpdates'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!data?.ok) {
        // 409 = บอทตั้ง webhook ไว้หรือมีโปรแกรมอื่นดึงอยู่ ข้ามไป
        if (data?.error_code !== 409) console.error(`telegram getUpdates (${bot.botName}):`, data?.description)
        return { linked: 0 }
    }
    const updates = Array.isArray(data.result) ? data.result : []
    if (!updates.length) return { linked: 0 }
    offsets.set(key, Math.max(...updates.map((u) => u.update_id)) + 1)

    const saved = await saveTelegramUpdates(updates, bot.apartmantId)
    const savedUpdates = saved?.savedUpdates || []
    if (!savedUpdates.length) return { linked: 0 }

    // ผู้เช่าบล็อก/ปลดบล็อกบอท
    for (const u of savedUpdates.filter((x) => x.type === 'my_chat_member' && x.chat_type === 'private' && x.chat_id)) {
        const active = !['kicked', 'left'].includes(u.new_status)
        await SocialAccounModel.updateMany({ socialName: 'telegram', socialId: String(u.chat_id) }, { $set: { active } })
    }

    const privateMsgs = savedUpdates.filter((x) => x.type === 'message' && x.chat_type === 'private')
    // ลิงก์ของเจ้าของหอ/staff
    let staffLinked = 0
    for (const m of privateMsgs.filter((x) => /^\/start(?:@\w+)?\s+s_/.test(String(x.text || '')))) {
        const reply = await linkStaffFromMessage(bot, m).catch((e) => { console.error('staff link:', e.message); return null })
        if (reply) {
            await sendText(bot, m.chat_id, reply)
            if (reply.startsWith('✅')) staffLinked++
        }
    }
    const messages = privateMsgs.filter((x) => !/^\/start(?:@\w+)?\s+s_/.test(String(x.text || '')))
    if (!messages.length) return { linked: staffLinked }

    // require ตอนใช้ เพื่อเลี่ยง require วนกันกับ controller
    const { addSocialAccountToTenant } = require('../controllers/checkBotUpdate')
    const result = await addSocialAccountToTenant(messages, 'telegram', { apartmentId: bot.apartmantId })

    for (const r of result?.results || []) {
        const room = r.tenant?.roomNumber ? ` ห้อง ${esc(r.tenant.roomNumber)}` : ''
        await sendText(bot, r.socialAccount?.socialId,
            `✅ <b>เชื่อมต่อสำเร็จ</b>\nคุณ ${esc(r.tenant?.fullName)}${room}\nต่อไปจะได้รับแจ้งเตือนค่าเช่าทางแชทนี้`)
    }
    // ตอบเฉพาะคนที่กด Start (ไม่ตอบข้อความทั่วไป)
    const okIds = new Set((result?.results || []).map((r) => r.update_id))
    for (const m of messages) {
        if (okIds.has(m.update_id) || !String(m.text || '').startsWith('/start')) continue
        const hasCode = /^\/start(?:@\w+)?\s+\S+/.test(m.text)
        await sendText(bot, m.chat_id, hasCode
            ? '❌ ลิงก์นี้ใช้ไม่ได้ กรุณาขอลิงก์หรือ QR ใหม่จากผู้ดูแลหอ'
            : '👋 สวัสดีครับ กรุณาสแกน QR หรือกดลิงก์ที่ได้รับจากหอพัก เพื่อเชื่อมต่อรับแจ้งเตือนค่าเช่า')
    }
    return { linked: (result?.results?.length || 0) + staffLinked }
}

async function syncBot(bot, { minGapMs = 0 } = {}) {
    const key = String(bot._id)
    if (running.has(key)) return running.get(key)
    if (minGapMs && Date.now() - (lastRun.get(key) || 0) < minGapMs) return { linked: 0, skipped: true }
    const p = _syncBot(bot)
        .catch((e) => { console.error(`telegram sync (${bot.botName}):`, e.message); return { linked: 0 } })
        .finally(() => { running.delete(key); lastRun.set(key, Date.now()) })
    running.set(key, p)
    return p
}

async function syncApartment(apartmentId) {
    if (!apartmentId) return
    const bot = await botModel.findOne({ apartmantId: apartmentId })
    if (bot) await syncBot(bot, { minGapMs: 3000 })
}

// ---------- ตัวดึงอัตโนมัติ ----------
let timer = null
function startTelegramPoller() {
    const sec = Number(process.env.TELEGRAM_POLL_SECONDS ?? 60)
    if (!sec || sec < 0 || timer) return
    let busy = false
    const tick = async () => {
        if (busy) return
        busy = true
        try {
            const bots = await botModel.find({}).lean()
            for (const bot of bots) await syncBot(bot)
        } catch (e) {
            console.error('telegram poller:', e.message)
        } finally {
            busy = false
        }
    }
    timer = setInterval(tick, Math.max(10, sec) * 1000)
    setTimeout(tick, 5000)
    console.log(`🤖 Telegram poller: every ${Math.max(10, sec)}s`)
}

// ---------- ข้อมูลลิงก์ของผู้เช่า ----------
async function tenantApartmentId(tenant) {
    if (tenant.apartmentId) return tenant.apartmentId
    if (tenant.room?.apartmentId) return tenant.room.apartmentId
    if (tenant.room) {
        const Room = require('mongoose').model('Room')
        const room = await Room.findById(tenant.room).select('apartmentId').lean()
        return room?.apartmentId || null
    }
    return null
}

const lineService = () => require('./lineService')

/** ช่องทางที่หอเปิดไว้ (settings.channels) → { line, telegram } */
async function apartmentChannels(apartmentId) {
    if (!apartmentId) return { line: true, telegram: true }
    const Apartment = require('mongoose').model('Apartment')
    const apt = await Apartment.findById(apartmentId).select('notifySettings').lean().catch(() => null)
    return require('./telegramNotify').normalizeSettings(apt?.notifySettings).channels
}

const socialView = (social) => (social ? {
    username: social.socialUsername || null,
    displayName: social.socialDisplayName || null,
    active: social.active !== false,
    linkedAt: social.updatedAt || social.createdAt,
} : null)

/** คืน { hasBot, botUsername, botName, link, signature, linked, account, line: {...} } */
async function linkInfoForTenant(tenant, { refresh = false } = {}) {
    const apartmentId = await tenantApartmentId(tenant)
    const channels = await apartmentChannels(apartmentId)
    const bot = apartmentId ? await botModel.findOne({ apartmantId: apartmentId }) : null
    if (bot && refresh) await syncBot(bot, { minGapMs: 3000 })

    const social = await SocialAccounModel.findOne({ tenantId: tenant._id, socialName: 'telegram' }).lean()
    const account = socialView(social)

    const botUsername = bot ? await getBotUsername(bot) : null
    const lc = apartmentId ? await lineService().channelFor(apartmentId) : null
    const lineSocial = await SocialAccounModel.findOne({ tenantId: tenant._id, socialName: 'line' }).lean()
    return {
        hasBot: !!bot,
        botName: bot?.botName || null,
        botUsername,
        channels,
        signature: tenant.signature,
        link: botUsername && tenant.signature ? `https://t.me/${botUsername}?start=${encodeURIComponent(tenant.signature)}` : null,
        linked: !!account,
        account,
        line: {
            hasChannel: !!lc,
            botName: lc?.displayName || null,
            link: lc && tenant.signature ? lineService().oaMessageLink(lc.basicId, `LINK-${tenant.signature}`) : null,
            linked: !!lineSocial,
            account: socialView(lineSocial),
        },
    }
}

async function linkInfoByTenantId(tenantId, opts) {
    const tenant = await Tenant.findById(tenantId).select('signature apartmentId room').lean()
    return tenant ? linkInfoForTenant(tenant, opts) : null
}

async function linkInfoByAccountId(accountId, opts) {
    const tenant = await Tenant.findOne({ accountId }).select('signature apartmentId room').lean()
    return tenant ? linkInfoForTenant(tenant, opts) : null
}

// ---------- เจ้าของหอ/staff ----------
async function staffLinkInfo(accountId, apartmentId, { refresh = false } = {}) {
    const channels = await apartmentChannels(apartmentId)
    const bot = await botModel.findOne({ apartmantId: apartmentId })
    if (bot && refresh) await syncBot(bot, { minGapMs: 3000 })
    const social = await SocialAccounModel.findOne({ role: 'staff', accountId, apartmentId, socialName: 'telegram' }).lean()
    const botUsername = bot ? await getBotUsername(bot) : null
    const lc = await lineService().channelFor(apartmentId)
    const lineSocial = await SocialAccounModel.findOne({ role: 'staff', accountId, apartmentId, socialName: 'line' }).lean()
    return {
        hasBot: !!bot,
        botName: bot?.botName || null,
        botUsername,
        channels,
        link: botUsername ? `https://t.me/${botUsername}?start=${staffPayload(accountId, apartmentId)}` : null,
        linked: !!social,
        account: socialView(social),
        line: {
            hasChannel: !!lc,
            botName: lc?.displayName || null,
            link: lc ? lineService().oaMessageLink(lc.basicId, `STAFF-${staffPayload(accountId, apartmentId)}`) : null,
            linked: !!lineSocial,
            account: socialView(lineSocial),
        },
    }
}

const channelFilter = (channel) => (['telegram', 'line'].includes(channel) ? channel : { $in: ['telegram', 'line'] })

async function unlinkStaff(accountId, apartmentId, channel = 'telegram') {
    const r = await SocialAccounModel.deleteMany({ role: 'staff', accountId, apartmentId, socialName: channelFilter(channel) })
    return r.deletedCount || 0
}

// ---------- ผู้เช่า: ยกเลิกการเชื่อม / สร้างรหัสใหม่ ----------
async function unlinkTenant(tenantId, channel = 'all') {
    const r = await SocialAccounModel.deleteMany({ tenantId, socialName: channelFilter(channel) })
    return r.deletedCount || 0
}

/** สร้างรหัสผู้เช่าใหม่ (ลิงก์/QR เดิมใช้ไม่ได้อีก) และยกเลิกการเชื่อมเดิม */
async function resetTenantCode(tenantId) {
    const { generateKey } = require('../../frameworks/services/generateKey')
    let signature = null
    for (let i = 0; i < 10 && !signature; i++) {
        const k = generateKey()
        if (k && !(await Tenant.exists({ signature: k }))) signature = k
    }
    if (!signature) throw new Error('สร้างรหัสใหม่ไม่สำเร็จ กรุณาลองอีกครั้ง')
    await Tenant.updateOne({ _id: tenantId }, { $set: { signature } })
    await unlinkTenant(tenantId)
    return signature
}

/** ผู้เช่า: ยกเลิกการเชื่อมช่องทางของตัวเอง (ใช้ accountId จากล็อกอิน) */
async function unlinkByAccountId(accountId, channel = 'all') {
    const tenant = await Tenant.findOne({ accountId }).select('_id').lean()
    if (!tenant) return 0
    return unlinkTenant(tenant._id, channel)
}

/** ผู้เช่า: สร้างรหัสใหม่ของตัวเอง (ลิงก์/QR เดิมใช้ไม่ได้) */
async function resetCodeByAccountId(accountId) {
    const tenant = await Tenant.findOne({ accountId }).select('_id').lean()
    if (!tenant) throw new Error('ไม่พบข้อมูลผู้เช่า')
    return resetTenantCode(tenant._id)
}

module.exports = {
    startTelegramPoller, syncBot, syncApartment, getBotUsername, linkInfoByTenantId, linkInfoByAccountId,
    staffLinkInfo, unlinkStaff, unlinkTenant, resetTenantCode, unlinkByAccountId, resetCodeByAccountId,
    verifyStaffPayload, staffPayload,
}
