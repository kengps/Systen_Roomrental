/** ตั้งค่า LIFF + ออกแบบ/เผยแพร่ Rich Menu (เจ้าของหอ) */
const mongoose = require('mongoose');
const host = require('../host');
const LiffConfig = require('../models/LiffConfig');
const RichMenuDesign = require('../models/RichMenuDesign');
const { normalizeDesign, toLineRichMenu } = require('../services/layout');
const { richMenu, errText } = require('../services/lineApi');
const { SIZES, MAX_AREAS, MAX_CHATBAR, MAX_PER_ROW, MAX_IMAGE_BYTES } = require('../config');

const aptOf = (c, body) => {
    const id = body?.apartmentId || c.req.query('apartmentId');
    return id && mongoose.isValidObjectId(id) ? String(id) : null;
};
const me = (c) => c.get('user')?.id;
const liffEndpoint = (apartmentId) => `${host.frontUrl() || 'https://<โดเมนหน้าเว็บ>'}/liff/${apartmentId}`;
const pageUriFor = (cfg, apartmentId) => (page) => (cfg?.liffId
    ? `https://liff.line.me/${cfg.liffId}?to=${encodeURIComponent(page)}`
    : `${liffEndpoint(apartmentId)}?to=${encodeURIComponent(page)}`);

const pagesList = () => Object.entries(host.PAGES).map(([key, v]) => ({ key, label: v.label }));

// GET /line/settings?apartmentId=
exports.getSettings = async (c) => {
    const apartmentId = aptOf(c);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    const [cfg, ch] = await Promise.all([LiffConfig.findOne({ apartmentId }).lean(), host.channelOf(apartmentId)]);
    return host.respond(c, 200, 'ok', {
        oaConnected: !!ch,
        oaName: ch?.displayName || null,
        basicId: ch?.basicId || null,
        loginChannelId: cfg?.loginChannelId || '',
        liffId: cfg?.liffId || '',
        endpointUrl: liffEndpoint(apartmentId),
        liffUrl: cfg?.liffId ? `https://liff.line.me/${cfg.liffId}` : null,
    });
};

// PUT /line/settings { apartmentId, loginChannelId, liffId }
exports.saveSettings = async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const apartmentId = aptOf(c, body);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    const loginChannelId = String(body.loginChannelId || '').trim();
    const liffId = String(body.liffId || '').trim();
    if (!/^\d{8,12}$/.test(loginChannelId)) return host.respond(c, 400, 'Channel ID ของ LINE Login เป็นตัวเลข 10 หลัก (ดูในแท็บ Basic settings)');
    if (!/^\d{8,12}-[A-Za-z0-9]{6,12}$/.test(liffId)) return host.respond(c, 400, 'LIFF ID ไม่ถูกต้อง (รูปแบบ 1234567890-AbCdEfGh)');
    if (!liffId.startsWith(`${loginChannelId}-`)) return host.respond(c, 400, 'LIFF ID นี้ไม่ได้อยู่ใน LINE Login channel ที่ระบุ (ตัวเลขหน้าขีดต้องตรงกับ Channel ID)');
    await LiffConfig.findOneAndUpdate({ apartmentId }, { $set: { loginChannelId, liffId, updatedBy: me(c) } }, { upsert: true, setDefaultsOnInsert: true });
    return exports.getSettings(c);
};

// GET /line/richmenu?apartmentId=
exports.getRichMenu = async (c) => {
    const apartmentId = aptOf(c);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    const doc = await RichMenuDesign.findOne({ apartmentId }).lean();
    return host.respond(c, 200, 'ok', {
        design: doc?.design || null,
        published: doc?.published?.richMenuId ? { at: doc.published.at, design: doc.published.design } : null,
        pages: pagesList(),
        limits: { sizes: SIZES, maxAreas: MAX_AREAS, maxChatBar: MAX_CHATBAR, maxPerRow: MAX_PER_ROW, maxImageBytes: MAX_IMAGE_BYTES },
    });
};

// PUT /line/richmenu { apartmentId, design }  → บันทึกร่าง
exports.saveDraft = async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const apartmentId = aptOf(c, body);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    const n = normalizeDesign(body.design, host.PAGES);
    if (!n.ok) return host.respond(c, 400, n.error);
    await RichMenuDesign.findOneAndUpdate({ apartmentId }, { $set: { design: n.design, updatedBy: me(c) } }, { upsert: true, setDefaultsOnInsert: true });
    return host.respond(c, 200, 'บันทึกร่างแล้ว', { design: n.design });
};

const sniff = (buf) => {
    if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
    if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    return null;
};

// POST /line/richmenu/publish?apartmentId=  (multipart: image, design=JSON)
//  สร้างเมนูบน LINE → อัปโหลดรูป → ตั้งเป็นเมนูหลัก → ลบเมนูเก่า
exports.publish = async (c) => {
    const apartmentId = aptOf(c);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    const ch = await host.channelOf(apartmentId);
    if (!ch) return host.respond(c, 400, 'ยังไม่ได้เชื่อม LINE OA ของหอ (ตั้งค่าที่เมนู แจ้งเตือน)');

    const form = await c.req.parseBody().catch(() => ({}));
    let designIn = null;
    try { designIn = JSON.parse(String(form.design || '')); } catch { /* ignore */ }
    const n = normalizeDesign(designIn, host.PAGES);
    if (!n.ok) return host.respond(c, 400, n.error);
    const file = form.image;
    if (!file || typeof file === 'string') return host.respond(c, 400, 'ไม่มีรูปเมนู');
    const buf = Buffer.from(await file.arrayBuffer());
    const type = sniff(buf);
    if (!type) return host.respond(c, 400, 'รูปเมนูต้องเป็น PNG หรือ JPEG');
    if (buf.length > MAX_IMAGE_BYTES) return host.respond(c, 400, 'รูปเมนูใหญ่เกิน 1 MB');

    const cfg = await LiffConfig.findOne({ apartmentId }).lean();
    const obj = toLineRichMenu(n.design, { name: `apt-${apartmentId}-${Date.now()}`, pageUri: pageUriFor(cfg, apartmentId) });
    const token = ch.accessToken;

    const val = await richMenu.validate(token, obj);
    if (!val.ok) return host.respond(c, 400, `LINE ไม่รับแบบเมนูนี้: ${errText(val)}`);
    const created = await richMenu.create(token, obj);
    if (!created.ok) return host.respond(c, 502, `สร้างเมนูไม่สำเร็จ: ${errText(created)}`);
    const id = created.data.richMenuId;
    const up = await richMenu.uploadImage(token, id, buf, type);
    if (!up.ok) { await richMenu.remove(token, id); return host.respond(c, 502, `อัปโหลดรูปไม่สำเร็จ: ${errText(up)}`); }
    const def = await richMenu.setDefault(token, id);
    if (!def.ok) { await richMenu.remove(token, id); return host.respond(c, 502, `ตั้งเป็นเมนูหลักไม่สำเร็จ: ${errText(def)}`); }

    const prev = await RichMenuDesign.findOne({ apartmentId }).select('published').lean();
    if (prev?.published?.richMenuId && prev.published.richMenuId !== id) await richMenu.remove(token, prev.published.richMenuId);
    await RichMenuDesign.findOneAndUpdate(
        { apartmentId },
        { $set: { design: n.design, published: { richMenuId: id, at: new Date(), design: n.design }, updatedBy: me(c) } },
        { upsert: true, setDefaultsOnInsert: true },
    );
    return host.respond(c, 200, 'เผยแพร่เมนูขึ้น LINE แล้ว', { at: new Date(), usesLiff: !!cfg?.liffId });
};

// DELETE /line/richmenu/publish?apartmentId=  → เอาเมนูออกจาก LINE (ร่างยังอยู่)
exports.unpublish = async (c) => {
    const apartmentId = aptOf(c);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    const ch = await host.channelOf(apartmentId);
    const doc = await RichMenuDesign.findOne({ apartmentId }).select('published').lean();
    if (ch && doc?.published?.richMenuId) {
        await richMenu.clearDefault(ch.accessToken);
        await richMenu.remove(ch.accessToken, doc.published.richMenuId);
    }
    await RichMenuDesign.updateOne({ apartmentId }, { $unset: { published: 1 } });
    return host.respond(c, 200, 'เอาเมนูออกจาก LINE แล้ว', null);
};
