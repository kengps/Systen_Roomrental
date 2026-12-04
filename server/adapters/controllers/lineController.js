/**
 * ตั้งค่า LINE OA ของหอ (เจ้าของหอ) + webhook สาธารณะสำหรับ LINE
 */
const mongoose = require('mongoose')
const LineChannel = require('../../frameworks/database/mongoDB/models/lineChannelModel')
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage')
const line = require('../services/lineService')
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
const aptParam = (c, body) => {
    const id = body?.apartmentId || c.req.query('apartmentId')
    return id && mongoose.isValidObjectId(id) ? String(id) : null
}
const hint = (s) => (s ? `••••${String(s).slice(-4)}` : null)

async function view(c, apartmentId, doc) {
    const wh = line.webhookUrlFor(apartmentId, c)
    if (!doc) return { connected: false, webhookUrl: wh.url, webhookIsPublic: wh.isPublic }
    const status = await line.webhookStatus(doc.accessToken)
    return {
        connected: true,
        basicId: doc.basicId,
        displayName: doc.displayName,
        pictureUrl: doc.pictureUrl,
        secretHint: hint(doc.channelSecret),
        tokenHint: hint(doc.accessToken),
        webhookUrl: wh.url,
        webhookIsPublic: wh.isPublic,
        webhookEndpoint: status?.endpoint || null,
        webhookActive: !!status?.active,
        webhookMatches: !!status?.endpoint && status.endpoint === wh.url,
        addFriendUrl: doc.basicId ? `https://line.me/R/ti/p/${encodeURIComponent(doc.basicId)}` : null,
        updatedAt: doc.updatedAt,
    }
}

// GET /line-channel?apartmentId=
exports.getLineChannel = wrap('getLineChannel', async (c) => {
    const apartmentId = aptParam(c)
    if (!apartmentId) return sendResponseHono(c, 400, 'apartmentId is required')
    const doc = await LineChannel.findOne({ apartmentId }).lean()
    return ok(c, await view(c, apartmentId, doc))
})

// PUT /line-channel  { apartmentId, channelSecret?, accessToken? }  (เว้นว่าง = ใช้ค่าเดิม)
exports.saveLineChannel = wrap('saveLineChannel', async (c) => {
    const body = await c.req.json().catch(() => ({}))
    const apartmentId = aptParam(c, body)
    if (!apartmentId) return sendResponseHono(c, 400, 'apartmentId is required')
    const existing = await LineChannel.findOne({ apartmentId }).lean()
    const channelSecret = String(body.channelSecret || '').trim() || existing?.channelSecret
    const accessToken = String(body.accessToken || '').trim() || existing?.accessToken
    if (!channelSecret || !/^[0-9a-f]{32}$/i.test(channelSecret)) return sendResponseHono(c, 400, 'Channel secret ต้องเป็นตัวอักษร 0-9 a-f 32 ตัว (ดูในแท็บ Basic settings)')
    if (!accessToken || accessToken.length < 100) return sendResponseHono(c, 400, 'Channel access token ไม่ถูกต้อง (กด Issue ในแท็บ Messaging API แล้วคัดลอกทั้งหมด)')

    const info = await line.botInfo(accessToken)
    if (!info.ok) return sendResponseHono(c, 400, `ตรวจสอบกับ LINE ไม่ผ่าน: ${info.error}`)
    const other = await LineChannel.findOne({ botUserId: info.info.userId, apartmentId: { $ne: apartmentId } }).select('_id').lean()
    if (other) return sendResponseHono(c, 409, 'LINE OA นี้เชื่อมกับหอพักอื่นอยู่แล้ว')

    const wh = line.webhookUrlFor(apartmentId, c)
    const doc = await LineChannel.findOneAndUpdate(
        { apartmentId },
        {
            $set: {
                channelSecret, accessToken,
                basicId: info.info.basicId, displayName: info.info.displayName, pictureUrl: info.info.pictureUrl,
                botUserId: info.info.userId, enabled: true, updatedBy: me(c),
            },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean()
    line.clearCache(apartmentId)

    // ตั้ง webhook ให้เอง (ได้เฉพาะเมื่อ server มี URL สาธารณะแบบ https)
    let webhookSet = null
    if (wh.isPublic) {
        const r = await line.setWebhook(accessToken, wh.url)
        webhookSet = r.ok ? true : r.error
        if (r.ok) await LineChannel.updateOne({ _id: doc._id }, { $set: { webhookUrl: wh.url, webhookSetAt: new Date() } })
    }
    log('line:saveChannel', me(c), { apartmentId, basicId: info.info.basicId, webhookSet })
    return ok(c, { ...(await view(c, apartmentId, doc)), webhookSet })
})

// DELETE /line-channel?apartmentId=
exports.deleteLineChannel = wrap('deleteLineChannel', async (c) => {
    const apartmentId = aptParam(c)
    if (!apartmentId) return sendResponseHono(c, 400, 'apartmentId is required')
    await LineChannel.deleteOne({ apartmentId })
    line.clearCache(apartmentId)
    log('line:deleteChannel', me(c), { apartmentId })
    return ok(c, await view(c, apartmentId, null))
})

// GET /line-channel/quota?apartmentId=  → { limit, used, type }
exports.lineQuota = wrap('lineQuota', async (c) => {
    const apartmentId = aptParam(c)
    if (!apartmentId) return sendResponseHono(c, 400, 'apartmentId is required')
    const doc = await LineChannel.findOne({ apartmentId }).lean()
    if (!doc) return ok(c, null)
    const q = await line.quota(doc.accessToken)
    if (!q.ok) return sendResponseHono(c, 502, q.error)
    return ok(c, q)
})

// POST /webhooks/line/:apartmentId  (LINE เรียก ไม่ต้อง login — ตรวจลายเซ็นแทน)
exports.lineWebhook = async (c) => {
    try {
        return await line.webhook(c)
    } catch (e) {
        console.error('line webhook:', e)
        return c.json({ ok: false }, 500)
    }
}
