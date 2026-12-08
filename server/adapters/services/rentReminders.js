/**
 * rentReminders.js — เตือนค่าเช่าก่อน/วันครบกำหนด/หลังเลยกำหนด อัตโนมัติ
 *
 * ทำงานใน server เอง (ไม่ต้องตั้ง cron) ตรวจทุก 30 นาที
 *  - ส่งเมื่อถึงเวลาที่หอตั้งไว้ (notifySettings.sendHour เวลาไทย) ของวันนั้น
 *  - แต่ละบิลเตือนแต่ละแบบได้ครั้งเดียว (NotifyMark) restart / เปิดหลายเครื่องก็ไม่ส่งซ้ำ
 *  - สร้างแจ้งเตือนในแอป แล้ว NotificationService ส่งต่อทาง Telegram ให้
 * ปิดได้ด้วย RENT_REMINDERS=0
 */
const mongoose = require('mongoose')
const Tenant = require('../../frameworks/database/mongoDB/models/tenant')
const { bkkDay, lateFeeForBill } = require('./lateFee')
const { normalizeSettings, claimOnce, baht, thDate, periodText } = require('./telegramNotify')

const OPEN_STATUSES = ['pending', 'overdue', 'unpaid', 'rejected', 'partial', 'outstanding', 'outstanding ']

/** แบบการเตือนของวันนี้ (หรือ null) */
function reminderKind(daysToDue, s) {
    if (daysToDue > 0) return s.remindBeforeDays.includes(daysToDue) ? `before:${daysToDue}` : null
    if (daysToDue === 0) return s.remindOnDueDate ? 'due' : null
    if (!s.overdueEnabled) return null
    const late = -daysToDue
    if ((late - 1) % s.overdueEveryDays !== 0) return null
    const k = (late - 1) / s.overdueEveryDays
    return k < s.overdueMaxTimes ? `overdue:${k}` : null
}

async function runOnce(now = new Date()) {
    const { Bill } = require('../../frameworks/database/mongoDB/models/bill/bill')
    const { NotificationService } = require('../../frameworks/database/mongoDB/models/apartments/notifications')
    const Apartment = mongoose.model('Apartment')

    const bkkHour = (now.getUTCHours() + 7) % 24
    const today = bkkDay(now)
    const bills = await Bill.find({ status: { $in: OPEN_STATUSES }, dueDate: { $ne: null } })
        .select('billId apartment tenant billingPeriod dueDate totalAmount paidAmount penaltyAmount status lateFeePolicy lateFeeOverride')
        .lean()

    const aptCache = new Map()
    let created = 0
    for (const bill of bills) {
        const aptKey = String(bill.apartment)
        if (!aptCache.has(aptKey)) {
            const apt = await Apartment.findById(bill.apartment).select('notifySettings billingSettings').lean()
            aptCache.set(aptKey, apt ? { s: normalizeSettings(apt.notifySettings), billingSettings: apt.billingSettings } : null)
        }
        const apt = aptCache.get(aptKey)
        if (!apt || bkkHour < apt.s.sendHour) continue

        const daysToDue = bkkDay(bill.dueDate) - today
        const kind = reminderKind(daysToDue, apt.s)
        if (!kind) continue

        const fee = lateFeeForBill(bill, apt.billingSettings, now)
        const remaining = (Number(bill.totalAmount) || 0) + (Number(fee.amount) || 0) - (Number(bill.paidAmount) || 0)
        if (remaining <= 0) continue

        const tenant = await Tenant.findById(bill.tenant).select('accountId tenancyStatus').lean()
        if (!tenant?.accountId || tenant.tenancyStatus === 'moved') continue
        if (!(await claimOnce(`${bill._id}:${kind}`))) continue

        const period = periodText(bill)
        let title, body
        if (daysToDue > 0) {
            title = `ค่าเช่าใกล้ครบกำหนด (อีก ${daysToDue} วัน)`
            body = `บิลเดือน ${period} ยอด ${baht(remaining)} บาท ครบกำหนด ${thDate(bill.dueDate)}`
            if (fee.perDay > 0) body += `\nชำระหลังวันครบกำหนดมีค่าปรับวันละ ${baht(fee.perDay)} บาท`
        } else if (daysToDue === 0) {
            title = 'วันนี้ครบกำหนดชำระค่าเช่า'
            body = `บิลเดือน ${period} ยอด ${baht(remaining)} บาท`
            if (fee.perDay > 0) body += `\nหากชำระพรุ่งนี้เป็นต้นไปมีค่าปรับวันละ ${baht(fee.perDay)} บาท`
        } else {
            title = `ค่าเช่าเลยกำหนดชำระ ${-daysToDue} วัน`
            body = `บิลเดือน ${period} ยอดค้าง ${baht(remaining)} บาท`
            if (fee.amount > 0) body += ` (รวมค่าปรับ ${baht(fee.amount)} บาท)`
            if (!fee.frozen && fee.perDay > 0 && !fee.capped) body += `\nค่าปรับเพิ่มวันละ ${baht(fee.perDay)} บาท กรุณาชำระโดยเร็ว`
        }

        try {
            await NotificationService.create({
                type: daysToDue >= 0 ? 'bill_due_reminder' : 'bill_overdue',
                recipient: { userId: tenant.accountId, tenantId: tenant._id, userType: 'User' },
                relatedData: { bill: bill._id, billId: bill.billId, apartmentId: bill.apartment, amount: remaining },
                message: { title, body, actionUrl: `/member/listbills/bills/${bill.billId}` },
                channels: ['inapp'],
                priority: 'high',
            })
            created++
        } catch (e) {
            console.error('rent reminder:', e.message)
        }
    }
    return { created }
}

let timer = null
function startRentReminders() {
    if (process.env.RENT_REMINDERS === '0' || timer) return
    let busy = false
    const tick = async () => {
        if (busy) return
        busy = true
        try {
            const r = await runOnce()
            if (r.created) console.log(`⏰ rent reminders: ${r.created}`)
            const cr = await require('./contracts').runContractReminders().catch((e) => { console.error('contract reminders:', e.message); return {} })
            if (cr.created) console.log(`⏰ contract reminders: ${cr.created}`)
            const sr = await require('./subscription').runSubscriptionReminders().catch((e) => { console.error('subscription reminders:', e.message); return {} })
            if (sr.created) console.log(`⏰ subscription reminders: ${sr.created}`)
        } catch (e) {
            console.error('rent reminders:', e.message)
        } finally {
            busy = false
        }
    }
    timer = setInterval(tick, 30 * 60 * 1000)
    setTimeout(tick, 20 * 1000)
    console.log('⏰ Rent reminders: every 30 min')
}

module.exports = { startRentReminders, runOnce, reminderKind }
