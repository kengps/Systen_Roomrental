const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage')
const { linkInfoByTenantId, linkInfoByAccountId } = require('../services/telegramLink')

// GET /tenants/:tenantId/telegram-link?refresh=1  (เจ้าของหอ/staff)
exports.tenantTelegramLink = async (c) => {
    try {
        const refresh = c.req.query('refresh') === '1'
        const data = await linkInfoByTenantId(c.req.param('tenantId'), { refresh })
        if (!data) return sendResponseHono(c, 404, 'ไม่พบผู้เช่า')
        return c.json({ success: true, data })
    } catch (e) {
        console.error('tenantTelegramLink error:', e)
        return sendResponseHono(c, 500, 'โหลดข้อมูลการเชื่อม Telegram ไม่สำเร็จ')
    }
}

// GET /my-telegram-link?refresh=1  (ผู้เช่าที่ล็อกอินอยู่)
exports.myTelegramLink = async (c) => {
    try {
        const accountId = c.get('user')?.id
        if (!accountId) return sendResponseHono(c, 401, 'Unauthorized')
        const refresh = c.req.query('refresh') === '1'
        const data = await linkInfoByAccountId(accountId, { refresh })
        if (!data) return sendResponseHono(c, 404, 'ไม่พบข้อมูลผู้เช่า')
        return c.json({ success: true, data })
    } catch (e) {
        console.error('myTelegramLink error:', e)
        return sendResponseHono(c, 500, 'โหลดข้อมูลการเชื่อม Telegram ไม่สำเร็จ')
    }
}
