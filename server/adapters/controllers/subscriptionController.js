const mongoose = require('mongoose');
const { handleRequestError } = require('../../frameworks/webserver/utils/HOCHandelRequest');
const { sendResponseHono } = require('../../frameworks/webserver/utils/responseMessage');
const Profile = require('../../frameworks/database/mongoDB/models/profile');
const SubscriptionOrder = require('../../frameworks/database/mongoDB/models/subscriptionOrder');
const { PLANS, PLATFORM_PAYMENT, FEATURE_LABELS, LIMIT_LABELS, GRACE_DAYS } = require('../../config/plans');
const sub = require('../services/subscription');
const { loadAccount } = require('../../frameworks/webserver/middleware/scope');
const { SubmitLogs } = require('../repositories/logactions/logactionsRepository');

const log = (action, actor, details) => SubmitLogs({ ipAddress: '', action, actor, details }).catch(() => {});
const body = async (c) => { try { return await c.req.json(); } catch { return {}; } };
const publicPlans = () => Object.entries(PLANS).map(([key, p]) => ({ key, ...p }));

/** GET /subscription — แพ็กเกจของฉัน + การใช้งาน + รายการแพ็กเกจ + ช่องทางชำระ + คำสั่งซื้อล่าสุด */
exports.mySubscription = handleRequestError(async (c) => {
    const account = await loadAccount(c);
    const role = String(account?.role?.name || '').trim();
    const owner = await sub.ownerForAccount(account);
    const status = owner ? sub.statusOf(owner) : sub.statusOf(null);
    const [usage, orders] = owner ? await Promise.all([
        sub.usageOf(owner._id),
        SubscriptionOrder.find({ owner: owner._id }).sort({ createdAt: -1 }).limit(10).lean(),
    ]) : [{ apartments: 0, rooms: 0, staff: 0 }, []];
    return sendResponseHono(c, 200, 'ok', {
        ...status,
        role,
        isOwner: role === 'Owner',
        usage,
        plans: publicPlans(),
        featureLabels: FEATURE_LABELS,
        limitLabels: LIMIT_LABELS,
        graceDays: GRACE_DAYS,
        payment: PLATFORM_PAYMENT,
        orders,
    });
});

/** POST /subscription/orders — เจ้าของหอแจ้งโอนค่าแพ็กเกจ */
exports.createOrder = handleRequestError(async (c) => {
    const account = await loadAccount(c);
    if (String(account?.role?.name || '').trim() !== 'Owner') return sendResponseHono(c, 403, 'เฉพาะเจ้าของหอเท่านั้นที่ซื้อแพ็กเกจได้');
    const b = await body(c);
    const plan = PLANS[b.plan];
    if (!plan?.purchasable) return sendResponseHono(c, 400, 'แพ็กเกจไม่ถูกต้อง');
    if (!['monthly', 'yearly'].includes(b.cycle)) return sendResponseHono(c, 400, 'รอบการชำระไม่ถูกต้อง');
    if (!b.slip?.key) return sendResponseHono(c, 400, 'กรุณาแนบสลิปการโอนเงิน');
    if (await SubscriptionOrder.exists({ owner: account._id, status: 'pending' })) {
        return sendResponseHono(c, 409, 'มีคำสั่งซื้อที่รอตรวจอยู่แล้ว กรุณารอการยืนยัน หรือยกเลิกคำสั่งเดิมก่อน');
    }
    // ลดแพ็กเกจ: ต้องไม่เกินโควตาของแพ็กเกจใหม่
    const usage = await sub.usageOf(account._id);
    const over = Object.entries(plan.limits).filter(([k, max]) => max !== null && usage[k] > max)
        .map(([k, max]) => `${LIMIT_LABELS[k]} ใช้อยู่ ${usage[k]} (แพ็กเกจนี้ได้ ${max})`);
    if (over.length) return sendResponseHono(c, 400, `แพ็กเกจ${plan.name}ไม่พอกับที่ใช้อยู่: ${over.join(', ')}`);

    const order = await SubscriptionOrder.create({
        owner: account._id, plan: b.plan, cycle: b.cycle, amount: plan.price[b.cycle],
        slip: { key: b.slip.key, url: b.slip.url }, note: String(b.note || '').trim().slice(0, 300) || undefined,
    });
    await log('subscriptionOrder', account._id, { orderId: order._id, plan: b.plan, cycle: b.cycle, amount: order.amount });
    return sendResponseHono(c, 200, 'ส่งคำสั่งซื้อแล้ว รอผู้ดูแลระบบตรวจสลิป (ปกติภายใน 1 วันทำการ)', order);
});

/** POST /subscription/orders/:id/cancel — เจ้าของยกเลิกคำสั่งที่ยังรอตรวจ */
exports.cancelOrder = handleRequestError(async (c) => {
    const account = await loadAccount(c);
    const r = await SubscriptionOrder.findOneAndUpdate(
        { _id: c.req.param('id'), owner: account?._id, status: 'pending' },
        { $set: { status: 'cancelled' } }, { new: true },
    ).lean();
    if (!r) return sendResponseHono(c, 404, 'ไม่พบคำสั่งซื้อที่ยกเลิกได้');
    return sendResponseHono(c, 200, 'ยกเลิกคำสั่งซื้อแล้ว', r);
});

/* ------------------------------ Developer ------------------------------ */

/** GET /subscription/admin/owners — เจ้าของหอทั้งหมด + แพ็กเกจ + การใช้งาน + คำสั่งที่รอตรวจ */
exports.listOwners = handleRequestError(async (c) => {
    const Role = mongoose.model('Role');
    const ownerRole = await Role.findOne({ name: 'Owner' }).select('_id').lean();
    const owners = await Profile.find({ role: ownerRole?._id })
        .select('username plan trialEndsAt planEndsAt planCycle signupInfo createdAt lastLogin enabled').sort({ createdAt: -1 }).lean();
    const pending = await SubscriptionOrder.find({ status: 'pending' }).sort({ createdAt: 1 }).lean();
    const pendingOf = new Map(pending.map((o) => [String(o.owner), o]));
    const rows = [];
    for (const o of owners) {
        rows.push({
            _id: o._id, username: o.username, name: o.signupInfo?.name || '', phone: o.signupInfo?.phone || '',
            createdAt: o.createdAt, lastLogin: o.lastLogin, enabled: o.enabled,
            ...sub.statusOf(o), usage: await sub.usageOf(o._id), pendingOrder: pendingOf.get(String(o._id)) || null,
        });
    }
    return sendResponseHono(c, 200, 'ok', { owners: rows, plans: publicPlans() });
});

/** GET /subscription/admin/orders?status= */
exports.listOrders = handleRequestError(async (c) => {
    const { status } = c.req.query();
    const q = status && status !== 'all' ? { status } : {};
    const orders = await SubscriptionOrder.find(q).sort({ createdAt: -1 }).limit(300)
        .populate({ path: 'owner', select: 'username signupInfo plan planEndsAt trialEndsAt' })
        .populate({ path: 'review.by', select: 'username' }).lean();
    return sendResponseHono(c, 200, 'ok', orders);
});

/** POST /subscription/admin/orders/:id/approve | reject */
exports.reviewOrder = handleRequestError(async (c) => {
    const id = c.req.param('id');
    const action = c.req.param('action');
    const b = await body(c);
    const me = c.get('user')?.id;
    const order = await SubscriptionOrder.findById(id).lean();
    if (!order) return sendResponseHono(c, 404, 'ไม่พบคำสั่งซื้อ');
    if (order.status !== 'pending') return sendResponseHono(c, 409, 'คำสั่งซื้อนี้ตรวจไปแล้ว');

    if (action === 'reject') {
        const r = await SubscriptionOrder.findByIdAndUpdate(id, { $set: { status: 'rejected', review: { by: me, at: new Date(), note: String(b.note || '').slice(0, 300) } } }, { new: true }).lean();
        await notifyOwner(order.owner, 'คำสั่งซื้อแพ็กเกจไม่ผ่าน', b.note ? `เหตุผล: ${b.note}` : 'กรุณาตรวจสอบสลิปแล้วส่งใหม่อีกครั้ง');
        await log('subscriptionReject', me, { orderId: id, note: b.note });
        return sendResponseHono(c, 200, 'ปฏิเสธแล้ว', r);
    }
    if (action !== 'approve') return sendResponseHono(c, 400, 'action ไม่ถูกต้อง');

    const owner = await Profile.findById(order.owner).select('plan planEndsAt planCycle').lean();
    const now = new Date();
    const end = sub.nextEndDate(owner, order.plan, order.cycle, now);
    const start = owner?.plan === order.plan && owner?.planEndsAt && new Date(owner.planEndsAt) > now ? new Date(owner.planEndsAt) : now;
    await Profile.updateOne({ _id: order.owner }, { $set: { plan: order.plan, planEndsAt: end, planCycle: order.cycle } });
    const r = await SubscriptionOrder.findByIdAndUpdate(id, { $set: { status: 'approved', review: { by: me, at: now, note: b.note, periodStart: start, periodEnd: end } } }, { new: true }).lean();
    await notifyOwner(order.owner, `เปิดใช้แพ็กเกจ${PLANS[order.plan].name}แล้ว`, `ใช้ได้ถึง ${end.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })} ขอบคุณที่ใช้บริการ`);
    await log('subscriptionApprove', me, { orderId: id, plan: order.plan, end });
    return sendResponseHono(c, 200, 'อนุมัติแล้ว', r);
});

/** PATCH /subscription/admin/owners/:id — Developer ตั้งแพ็กเกจ/วันหมดอายุเอง */
exports.setOwnerPlan = handleRequestError(async (c) => {
    const id = c.req.param('id');
    const b = await body(c);
    if (!PLANS[b.plan]) return sendResponseHono(c, 400, 'แพ็กเกจไม่ถูกต้อง');
    const set = { plan: b.plan };
    const unset = {};
    if (b.plan === 'trial') {
        if (!b.endsAt) return sendResponseHono(c, 400, 'ต้องระบุวันหมดอายุ');
        set.trialEndsAt = new Date(b.endsAt);
    } else if (b.plan === 'legacy') {
        unset.planEndsAt = 1;
    } else {
        if (!b.endsAt) return sendResponseHono(c, 400, 'ต้องระบุวันหมดอายุ');
        set.planEndsAt = new Date(b.endsAt);
        if (b.cycle) set.planCycle = b.cycle;
    }
    const r = await Profile.findByIdAndUpdate(id, { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) }, { new: true })
        .select('username plan trialEndsAt planEndsAt planCycle').lean();
    if (!r) return sendResponseHono(c, 404, 'ไม่พบบัญชี');
    await log('subscriptionSet', c.get('user')?.id, { id, ...set });
    return sendResponseHono(c, 200, 'บันทึกแล้ว', { ...r, ...sub.statusOf(r) });
});

async function notifyOwner(ownerId, title, bodyText) {
    try {
        const { NotificationService } = require('../../frameworks/database/mongoDB/models/apartments/notifications');
        await NotificationService.create({
            type: 'subscription',
            recipient: { userId: ownerId, userType: 'Owner' },
            message: { title, body: bodyText, actionUrl: '/apartment/subscription' },
            channels: ['inapp'],
            priority: 'high',
        });
    } catch (e) {
        console.warn('subscription notify:', e.message);
    }
}
