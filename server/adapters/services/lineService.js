/**
 * lineService.js — LINE Official Account (Messaging API)
 *  - push / reply ข้อความ (แปลงข้อความ HTML แบบ Telegram → Flex Message พร้อมปุ่มลิงก์)
 *  - webhook: ตรวจลายเซ็น, follow/unfollow, ผูกบัญชีผู้เช่า (LINK-รหัส) และเจ้าของหอ/staff (STAFF-...)
 *  - ลิงก์ผูกบัญชี: https://line.me/R/oaMessage/@ไอดี/?LINK-รหัส (เปิดแชทพร้อมข้อความ ผู้ใช้กดส่ง)
 */
const crypto = require('crypto')
const LineChannel = require('../../frameworks/database/mongoDB/models/lineChannelModel')
const SocialAccount = require('../../frameworks/database/mongoDB/models/socailAccountModel')
const Tenant = require('../../frameworks/database/mongoDB/models/tenant')

const API = 'https://api.line.me'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function lineApi(token, method, path, body) {
    try {
        const res = await fetch(`${API}${path}`, {
            method,
            headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        })
        const text = await res.text()
        let data = null
        try { data = text ? JSON.parse(text) : null } catch { data = { message: text } }
        return { ok: res.ok, status: res.status, data }
    } catch (e) {
        return { ok: false, status: 0, data: { message: e.message } }
    }
}

// ---------------- ช่องทางของหอ ----------------
const cache = new Map() // apartmentId -> { ch, at }
async function channelFor(apartmentId) {
    if (!apartmentId) return null
    const key = String(apartmentId)
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < 60_000) return hit.ch
    let ch = await LineChannel.findOne({ apartmentId, enabled: { $ne: false } }).lean()
    // แพ็กเกจไม่มี LINE OA → ไม่ส่ง/ไม่รับข้อความ (ข้อมูลช่องยังเก็บไว้ อัปเกรดแล้วใช้ต่อได้ทันที)
    if (ch && !(await require('./subscription').apartmentHasFeature(apartmentId, 'lineOA').catch(() => true))) ch = null
    cache.set(key, { ch, at: Date.now() })
    return ch
}
const clearCache = (apartmentId) => cache.delete(String(apartmentId))

const oaMessageLink = (basicId, text) => (basicId
    ? `https://line.me/R/oaMessage/${String(basicId).replace(/[^@\w.-]/g, '')}/?${encodeURIComponent(text)}` : null)

// ---------------- ข้อความ ----------------
const decode = (s) => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const plain = (html) => decode(String(html || '').replace(/<[^>]+>/g, ''))

/** ข้อความแบบ Telegram (HTML) → Flex Message: บรรทัดแรกเป็นหัวข้อ ที่เหลือเป็นเนื้อหา */
function toFlex(html, button) {
    const lines = plain(html).split('\n')
    const title = (lines.shift() || 'แจ้งเตือน').trim().slice(0, 300)
    const body = lines.join('\n').trim().slice(0, 1800)
    const bubble = {
        type: 'bubble',
        body: {
            type: 'box', layout: 'vertical', spacing: 'md',
            contents: [
                { type: 'text', text: title, weight: 'bold', size: 'md', wrap: true },
                ...(body ? [{ type: 'text', text: body, size: 'sm', wrap: true, color: '#333333' }] : []),
            ],
        },
    }
    if (button?.url) {
        bubble.footer = {
            type: 'box', layout: 'vertical',
            contents: [{ type: 'button', style: 'primary', color: '#06C755', height: 'sm', action: { type: 'uri', label: String(button.text || 'เปิดดู').slice(0, 40), uri: button.url } }],
        }
    }
    return { type: 'flex', altText: `${title}${body ? ` · ${body.split('\n')[0]}` : ''}`.slice(0, 390), contents: bubble }
}

const errText = (r) => {
    const msg = r.data?.message || ''
    if (r.status === 429 && /monthly limit/i.test(msg)) return 'โควตาข้อความ LINE ของเดือนนี้หมดแล้ว'
    if (r.status === 401) return 'Channel access token ไม่ถูกต้องหรือหมดอายุ'
    return msg || `LINE ตอบกลับ ${r.status}`
}

/** push ข้อความหา userId / groupId → { ok, code, error } */
async function push(channel, to, html, button) {
    const body = { to, messages: [toFlex(html, button)] }
    for (let attempt = 0; attempt < 2; attempt++) {
        const r = await lineApi(channel.accessToken, 'POST', '/v2/bot/message/push', body)
        if (r.ok) return { ok: true }
        const monthly = r.status === 429 && /monthly limit/i.test(r.data?.message || '')
        if ((r.status === 429 && !monthly) || r.status >= 500 || r.status === 0) {
            if (attempt === 0) { await sleep(1000); continue }
        }
        return { ok: false, code: r.status, error: errText(r) }
    }
    return { ok: false, error: 'ส่งไม่สำเร็จ' }
}

/** ตอบกลับด้วย reply token (ไม่นับโควตาส่งข้อความ) */
async function reply(channel, replyToken, text) {
    if (!replyToken) return
    await lineApi(channel.accessToken, 'POST', '/v2/bot/message/reply', {
        replyToken, messages: [{ type: 'text', text: String(text).slice(0, 4900) }],
    })
}

async function profileOf(channel, userId) {
    const r = await lineApi(channel.accessToken, 'GET', `/v2/bot/profile/${encodeURIComponent(userId)}`)
    return r.ok ? r.data : null
}

// ---------------- ผูกบัญชี ----------------
async function tenantApartmentIdOf(tenant) {
    if (tenant.apartmentId) return tenant.apartmentId
    return tenant.room?.apartmentId || null
}

async function linkTenant(channel, userId, signature) {
    const tenant = await Tenant.findOne({ signature }).select('firstName lastName apartmentId room tenancyStatus')
        .populate('room', 'roomNumber apartmentId').lean()
    if (!tenant) return '❌ รหัสนี้ใช้ไม่ได้ กรุณาขอลิงก์หรือ QR ใหม่จากผู้ดูแลหอ'
    const aptId = await tenantApartmentIdOf(tenant)
    if (aptId && String(aptId) !== String(channel.apartmentId)) return '❌ รหัสนี้เป็นของหอพักอื่น กรุณาใช้ QR จากหอของคุณ'
    const profile = await profileOf(channel, userId)
    await SocialAccount.findOneAndUpdate(
        { tenantId: tenant._id, socialName: 'line' },
        { $set: { socialId: userId, socialDisplayName: profile?.displayName || null, active: true, role: 'tenant' } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
    )
    require('../../line').onLineLinked(channel.apartmentId, userId, 'tenant') // เมนูผู้เช่า
    const name = [tenant.firstName, tenant.lastName].filter(Boolean).join(' ')
    return `✅ เชื่อมต่อสำเร็จ\nคุณ ${name}${tenant.room?.roomNumber ? ` ห้อง ${tenant.room.roomNumber}` : ''}\nต่อไปจะได้รับแจ้งเตือนค่าเช่าทางแชทนี้`
}

async function linkStaff(channel, userId, payload) {
    const { verifyStaffPayload } = require('./telegramLink')
    const v = await verifyStaffPayload(payload)
    if (!v.ok) return v.message
    if (String(v.apartmentId) !== String(channel.apartmentId)) return '❌ ลิงก์นี้เป็นของหอพักอื่น'
    const profile = await profileOf(channel, userId)
    await SocialAccount.findOneAndUpdate(
        { role: 'staff', accountId: v.accountId, apartmentId: v.apartmentId, socialName: 'line' },
        { $set: { socialId: userId, socialDisplayName: profile?.displayName || null, active: true } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
    )
    require('../../line').onLineLinked(channel.apartmentId, userId, 'staff') // เมนูเจ้าของหอ/พนักงาน
    return `✅ เชื่อมต่อสำเร็จ\nบัญชี ${v.username} จะได้รับแจ้งเตือนของหอทางแชทนี้ (เช่น มีสลิปรอตรวจ แจ้งซ่อมใหม่)`
}

// ---------------- webhook ----------------
function validSignature(secret, raw, signature) {
    if (!secret || !signature) return false
    const expect = crypto.createHmac('sha256', secret).update(raw).digest('base64')
    const a = Buffer.from(expect)
    const b = Buffer.from(String(signature))
    return a.length === b.length && crypto.timingSafeEqual(a, b)
}

const TENANT_RE = /^(?:LINK-)?([A-Za-z0-9]{6,20})$/i
const STAFF_RE = /^STAFF-(s_[0-9a-f]{48}[A-Za-z0-9_-]{10})$/

async function handleEvent(channel, ev) {
    const src = ev.source || {}
    if (src.type !== 'user' || !src.userId) return // กลุ่ม: ยังไม่ใช้ (ขั้นถัดไป)
    const userId = src.userId

    if (ev.type === 'follow') {
        const n = await SocialAccount.updateMany({ socialName: 'line', socialId: userId }, { $set: { active: true } })
        if (!n.matchedCount) {
            await reply(channel, ev.replyToken, '👋 สวัสดีครับ\nกรุณาสแกน QR หรือกดลิงก์ที่ได้รับจากหอพัก แล้วกด "ส่ง" ข้อความรหัส เพื่อเชื่อมต่อรับแจ้งเตือนค่าเช่า')
        }
        return
    }
    if (ev.type === 'unfollow') {
        await SocialAccount.updateMany({ socialName: 'line', socialId: userId }, { $set: { active: false } })
        return
    }
    if (ev.type !== 'message' || ev.message?.type !== 'text') return
    const text = String(ev.message.text || '').trim()

    const staff = text.match(STAFF_RE)
    if (staff) {
        await reply(channel, ev.replyToken, await linkStaff(channel, userId, staff[1]))
        return
    }
    if (/^LINK-/i.test(text)) {
        const m = text.match(TENANT_RE)
        await reply(channel, ev.replyToken, m ? await linkTenant(channel, userId, m[1]) : '❌ รหัสไม่ถูกต้อง')
        return
    }
    // พิมพ์รหัส 7 ตัวเองโดยไม่มี LINK- (แบบเดียวกับ Telegram) — ตอบเฉพาะเมื่อตรงกับผู้เช่าจริง
    if (/^[A-Za-z0-9]{7}$/.test(text) && (await Tenant.exists({ signature: text }))) {
        await reply(channel, ev.replyToken, await linkTenant(channel, userId, text))
    }
}

/** POST /webhooks/line/:apartmentId (สาธารณะ — LINE เรียก) */
async function webhook(c) {
    const apartmentId = c.req.param('apartmentId')
    const raw = await c.req.text()
    const channel = await LineChannel.findOne({ apartmentId }).lean().catch(() => null)
    if (!channel) return c.json({ ok: false }, 404)
    if (!validSignature(channel.channelSecret, raw, c.req.header('x-line-signature'))) return c.json({ ok: false }, 401)
    let body = {}
    try { body = JSON.parse(raw || '{}') } catch { return c.json({ ok: false }, 400) }
    for (const ev of body.events || []) {
        try { await handleEvent(channel, ev) } catch (e) { console.error('line webhook event:', e.message) }
    }
    return c.json({ ok: true })
}

// ---------------- ตั้งค่าช่องทาง ----------------
function webhookUrlFor(apartmentId, c) {
    const base = String(process.env.PUBLIC_API_URL || '').replace(/\/+$/, '')
    if (base) return { url: `${base}/webhooks/line/${apartmentId}`, isPublic: /^https:\/\//.test(base) }
    let origin = ''
    try { origin = new URL(c.req.url).origin } catch { /* ignore */ }
    return { url: `${origin}/${process.env.MY_API || 'api'}/webhooks/line/${apartmentId}`, isPublic: false }
}

async function botInfo(accessToken) {
    const r = await lineApi(accessToken, 'GET', '/v2/bot/info')
    return r.ok ? { ok: true, info: r.data } : { ok: false, error: errText(r) }
}

async function setWebhook(accessToken, url) {
    const r = await lineApi(accessToken, 'PUT', '/v2/bot/channel/webhook/endpoint', { endpoint: url })
    return r.ok ? { ok: true } : { ok: false, error: errText(r) }
}

async function webhookStatus(accessToken) {
    const r = await lineApi(accessToken, 'GET', '/v2/bot/channel/webhook/endpoint')
    return r.ok ? r.data : null
}

async function quota(accessToken) {
    const [q, used] = await Promise.all([
        lineApi(accessToken, 'GET', '/v2/bot/message/quota'),
        lineApi(accessToken, 'GET', '/v2/bot/message/quota/consumption'),
    ])
    if (!q.ok) return { ok: false, error: errText(q) }
    return { ok: true, type: q.data?.type, limit: q.data?.type === 'limited' ? q.data.value : null, used: used.ok ? used.data?.totalUsage ?? null : null }
}

module.exports = {
    channelFor, clearCache, oaMessageLink, push, reply, toFlex, plain, webhook, webhookUrlFor, botInfo, setWebhook, webhookStatus, quota,
}
