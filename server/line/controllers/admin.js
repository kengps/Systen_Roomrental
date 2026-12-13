/** ตั้งค่า LIFF + ออกแบบ/เผยแพร่ Rich Menu (เจ้าของหอ) */
const mongoose = require('mongoose');
const host = require('../host');
const LiffConfig = require('../models/LiffConfig');
const RichMenuDesign = require('../models/RichMenuDesign');
const { normalizeDesign, toLineRichMenu } = require('../services/layout');
const { richMenu, errText, loginChannelToken, liffApps } = require('../services/lineApi');
const { SIZES, MAX_AREAS, MAX_CHATBAR, MAX_PER_ROW, MAX_IMAGE_BYTES, LIFF_SIZES } = require('../config');

const aptOf = (c, body) => {
    const id = body?.apartmentId || c.req.query('apartmentId');
    return id && mongoose.isValidObjectId(id) ? String(id) : null;
};
const me = (c) => c.get('user')?.id;
const liffEndpoint = (apartmentId) => `${host.frontUrl() || 'https://<โดเมนหน้าเว็บ>'}/liff/${apartmentId}`;
const pageUriFor = (cfg, apartmentId) => (page) => (cfg?.liffId
    ? `https://liff.line.me/${cfg.liffId}?to=${encodeURIComponent(page)}`
    : `${liffEndpoint(apartmentId)}?to=${encodeURIComponent(page)}`);

const pagesList = (audience) => Object.entries(host.pagesFor(audience)).map(([key, v]) => ({ key, label: v.label }));
const audienceOf = (c, body) => {
    const a = body?.audience || c.req.query('audience');
    return RichMenuDesign.AUDIENCES.includes(a) ? a : 'guest';
};
const menus = require('../services/menus');

async function settingsView(c, apartmentId) {
    const [cfg, ch] = await Promise.all([LiffConfig.findOne({ apartmentId }).lean(), host.channelOf(apartmentId)]);
    return host.respond(c, 200, 'ok', {
        oaConnected: !!ch,
        oaName: ch?.displayName || null,
        basicId: ch?.basicId || null,
        loginChannelId: cfg?.loginChannelId || '',
        liffId: cfg?.liffId || '',
        hasSecret: !!cfg?.loginChannelSecret,
        secretHint: cfg?.loginChannelSecret ? `••••${cfg.loginChannelSecret.slice(-4)}` : null,
        liffSize: cfg?.liffSize || 'full',
        endpointUrl: liffEndpoint(apartmentId),
        liffUrl: cfg?.liffId ? `https://liff.line.me/${cfg.liffId}` : null,
    });
}

// GET /line/settings?apartmentId=
exports.getSettings = async (c) => {
    const apartmentId = aptOf(c);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    return settingsView(c, apartmentId);
};

// PUT /line/settings { apartmentId, loginChannelId, loginChannelSecret?, liffId?, liffSize? }
//  มี Channel secret → ระบบสร้าง/แก้ LIFF app ให้เอง (endpoint, ขนาด, scope openid+profile, ชวนเพิ่มเพื่อน OA)
//  ไม่มี secret → ใช้ LIFF ID ที่เจ้าของหอสร้างเองใน Console (ขนาดตั้งที่ Console)
exports.saveSettings = async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const apartmentId = aptOf(c, body);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    const existing = await LiffConfig.findOne({ apartmentId }).lean();
    const loginChannelId = String(body.loginChannelId || '').trim();
    let liffId = String(body.liffId || '').trim();
    const liffSize = LIFF_SIZES.includes(body.liffSize) ? body.liffSize : (existing?.liffSize || 'full');
    // ช่อง secret เว้นว่าง = ใช้ค่าเดิม (ถ้า Channel ID ยังเป็นตัวเดิม)
    const secretIn = String(body.loginChannelSecret || '').trim();
    const secret = secretIn || (existing?.loginChannelId === loginChannelId ? existing?.loginChannelSecret : '') || '';

    if (!/^\d{8,12}$/.test(loginChannelId)) return host.respond(c, 400, 'Channel ID ของ LINE Login เป็นตัวเลข 10 หลัก (ดูในแท็บ Basic settings)');
    if (secretIn && !/^[0-9a-f]{32}$/i.test(secretIn)) return host.respond(c, 400, 'Channel secret เป็นตัวอักษร 0-9 a-f 32 ตัว (ดูในแท็บ Basic settings)');
    if (liffId && !/^\d{8,12}-[A-Za-z0-9]{6,12}$/.test(liffId)) return host.respond(c, 400, 'LIFF ID ไม่ถูกต้อง (รูปแบบ 1234567890-AbCdEfGh)');
    if (liffId && !liffId.startsWith(`${loginChannelId}-`)) return host.respond(c, 400, 'LIFF ID นี้ไม่ได้อยู่ใน LINE Login channel ที่ระบุ (ตัวเลขหน้าขีดต้องตรงกับ Channel ID)');

    if (secret) {
        const endpoint = liffEndpoint(apartmentId);
        if (!/^https:\/\//.test(endpoint)) return host.respond(c, 400, 'ตั้งค่าอัตโนมัติไม่ได้: โดเมนหน้าเว็บ (MY_URL_FRONT) ต้องเป็น https');
        const tk = await loginChannelToken(loginChannelId, secret);
        if (!tk.ok) return host.respond(c, 400, `เชื่อม LINE Login ไม่สำเร็จ: ${tk.error}`);
        const view = { type: liffSize, url: endpoint };
        const settingsBody = { view, scope: ['openid', 'profile'], botPrompt: 'aggressive' };
        if (!liffId) {
            // ใช้ LIFF app เดิมที่ชี้มาที่หอนี้ (ถ้ามี) ไม่สร้างซ้ำ
            const list = await liffApps.list(tk.token);
            liffId = (list.data?.apps || []).find((a) => a.view?.url === endpoint)?.liffId || existing?.liffId || '';
            if (liffId && !liffId.startsWith(`${loginChannelId}-`)) liffId = '';
        }
        if (liffId) {
            const up = await liffApps.update(tk.token, liffId, settingsBody);
            if (!up.ok) return host.respond(c, 400, `แก้ LIFF app ไม่สำเร็จ: ${errText(up)}`);
        } else {
            const add = await liffApps.add(tk.token, { ...settingsBody, description: 'เมนูหอพัก', features: { qrCode: false }, permanentLinkPattern: 'concat' });
            if (!add.ok || !add.data?.liffId) return host.respond(c, 400, `สร้าง LIFF app ไม่สำเร็จ: ${errText(add)}`);
            liffId = add.data.liffId;
        }
    } else if (!liffId) {
        return host.respond(c, 400, 'ใส่ Channel secret (ให้ระบบสร้าง LIFF ให้) หรือใส่ LIFF ID ที่สร้างเองใน Console');
    }

    await LiffConfig.findOneAndUpdate(
        { apartmentId },
        secret
            ? { $set: { loginChannelId, liffId, liffSize, loginChannelSecret: secret, updatedBy: me(c) } }
            : { $set: { loginChannelId, liffId, liffSize, updatedBy: me(c) }, $unset: { loginChannelSecret: 1 } },
        { upsert: true, setDefaultsOnInsert: true },
    );
    return settingsView(c, apartmentId);
};

// GET /line/media?key=apartments/uploads/...  (สาธารณะ เหมือน URL รูปบน S3)
//  ส่งรูปผ่าน server เพื่อให้หน้าเว็บวาดลง canvas ได้ (มี CORS ของ server) แล้วสร้างรูปเมนู
exports.media = async (c) => {
    const key = String(c.req.query('key') || '');
    if (!host.UPLOAD_KEY.test(key) || key.includes('..')) return host.respond(c, 400, 'key ไม่ถูกต้อง');
    const f = await host.readUpload(key);
    if (!f) return host.respond(c, 404, 'ไม่พบรูป');
    if (!/^image\/(jpeg|png|webp)$/.test(f.contentType)) return host.respond(c, 400, 'ไม่ใช่ไฟล์รูป');
    return c.body(f.body, 200, { 'Content-Type': f.contentType, 'Cache-Control': 'public, max-age=86400' });
};

// GET /line/richmenu?apartmentId=&audience=guest|tenant|staff
exports.getRichMenu = async (c) => {
    const apartmentId = aptOf(c);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    const audience = audienceOf(c);
    await RichMenuDesign.ready();
    const [doc, all, linked] = await Promise.all([
        RichMenuDesign.findOne({ apartmentId, audience }).lean(),
        RichMenuDesign.find({ apartmentId }).select('audience published.at').lean(),
        audience === 'guest' ? Promise.resolve(null) : host.lineUsersOf(apartmentId, audience).then((u) => u.length).catch(() => null),
    ]);
    return host.respond(c, 200, 'ok', {
        audience,
        design: doc?.design || null,
        published: doc?.published?.richMenuId ? { at: doc.published.at, design: doc.published.design } : null,
        // สถานะเผยแพร่ของทุกกลุ่ม (แสดงบนแท็บ)
        status: Object.fromEntries(RichMenuDesign.AUDIENCES.map((a) => [a, !!all.find((d) => d.audience === a && d.published?.at)])),
        linkedUsers: linked,
        pages: pagesList(audience),
        limits: { sizes: SIZES, maxAreas: MAX_AREAS, maxChatBar: MAX_CHATBAR, maxPerRow: MAX_PER_ROW, maxImageBytes: MAX_IMAGE_BYTES },
    });
};

// PUT /line/richmenu { apartmentId, audience, design }  → บันทึกร่าง
exports.saveDraft = async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const apartmentId = aptOf(c, body);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    const audience = audienceOf(c, body);
    const n = normalizeDesign(body.design, host.pagesFor(audience));
    if (!n.ok) return host.respond(c, 400, n.error);
    await RichMenuDesign.ready();
    await RichMenuDesign.findOneAndUpdate({ apartmentId, audience }, { $set: { design: n.design, updatedBy: me(c) } }, { upsert: true, setDefaultsOnInsert: true });
    return host.respond(c, 200, 'บันทึกร่างแล้ว', { design: n.design });
};

const sniff = (buf) => {
    if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
    if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    return null;
};

// POST /line/richmenu/publish?apartmentId=&audience=  (multipart: image, design=JSON)
//  สร้างเมนูบน LINE → อัปโหลดรูป → guest: ตั้งเป็นเมนูหลัก / tenant,staff: ผูกให้ทุกคนในกลุ่ม → ลบเมนูเก่าของกลุ่ม
exports.publish = async (c) => {
    const apartmentId = aptOf(c);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    const audience = audienceOf(c);
    const ch = await host.channelOf(apartmentId);
    if (!ch) return host.respond(c, 400, 'ยังไม่ได้เชื่อม LINE OA ของหอ (ตั้งค่าที่เมนู แจ้งเตือน)');

    const form = await c.req.parseBody().catch(() => ({}));
    let designIn = null;
    try { designIn = JSON.parse(String(form.design || '')); } catch { /* ignore */ }
    const n = normalizeDesign(designIn, host.pagesFor(audience));
    if (!n.ok) return host.respond(c, 400, n.error);
    const file = form.image;
    if (!file || typeof file === 'string') return host.respond(c, 400, 'ไม่มีรูปเมนู');
    const buf = Buffer.from(await file.arrayBuffer());
    const type = sniff(buf);
    if (!type) return host.respond(c, 400, 'รูปเมนูต้องเป็น PNG หรือ JPEG');
    if (buf.length > MAX_IMAGE_BYTES) return host.respond(c, 400, 'รูปเมนูใหญ่เกิน 1 MB');

    const cfg = await LiffConfig.findOne({ apartmentId }).lean();
    const obj = toLineRichMenu(n.design, { name: `apt-${apartmentId}-${audience}-${Date.now()}`, pageUri: pageUriFor(cfg, apartmentId) });
    const token = ch.accessToken;

    const val = await richMenu.validate(token, obj);
    if (!val.ok) return host.respond(c, 400, `LINE ไม่รับแบบเมนูนี้: ${errText(val)}`);
    const created = await richMenu.create(token, obj);
    if (!created.ok) return host.respond(c, 502, `สร้างเมนูไม่สำเร็จ: ${errText(created)}`);
    const id = created.data.richMenuId;
    const up = await richMenu.uploadImage(token, id, buf, type);
    if (!up.ok) { await richMenu.remove(token, id); return host.respond(c, 502, `อัปโหลดรูปไม่สำเร็จ: ${errText(up)}`); }
    if (audience === 'guest') {
        const def = await richMenu.setDefault(token, id);
        if (!def.ok) { await richMenu.remove(token, id); return host.respond(c, 502, `ตั้งเป็นเมนูหลักไม่สำเร็จ: ${errText(def)}`); }
    }

    await RichMenuDesign.ready();
    const prev = await RichMenuDesign.findOne({ apartmentId, audience }).select('published').lean();
    await RichMenuDesign.findOneAndUpdate(
        { apartmentId, audience },
        { $set: { design: n.design, published: { richMenuId: id, at: new Date(), design: n.design }, updatedBy: me(c) } },
        { upsert: true, setDefaultsOnInsert: true },
    );
    // ผูกเมนูใหม่ให้ทุกคนในกลุ่มก่อน แล้วค่อยลบเมนูเก่า (ไม่ให้มีช่วงที่ไม่มีเมนู)
    const applied = await menus.syncAudience(apartmentId, audience, token);
    if (prev?.published?.richMenuId && prev.published.richMenuId !== id) await richMenu.remove(token, prev.published.richMenuId);
    return host.respond(c, 200, 'เผยแพร่เมนูขึ้น LINE แล้ว', { at: new Date(), usesLiff: !!cfg?.liffId, applied });
};

// DELETE /line/richmenu/publish?apartmentId=&audience=  → เอาเมนูของกลุ่มออกจาก LINE (ร่างยังอยู่)
//  guest: ไม่มีเมนูหลัก · tenant/staff: กลับไปเห็นเมนูคนทั่วไป
exports.unpublish = async (c) => {
    const apartmentId = aptOf(c);
    if (!apartmentId) return host.respond(c, 400, 'apartmentId is required');
    const audience = audienceOf(c);
    await RichMenuDesign.ready();
    const ch = await host.channelOf(apartmentId);
    const doc = await RichMenuDesign.findOne({ apartmentId, audience }).select('published').lean();
    await RichMenuDesign.updateOne({ apartmentId, audience }, { $unset: { published: 1 } });
    if (ch && doc?.published?.richMenuId) {
        if (audience === 'guest') await richMenu.clearDefault(ch.accessToken);
        else await menus.syncAudience(apartmentId, audience, ch.accessToken); // ไม่มีเมนูกลุ่มแล้ว → ถอดออก
        await richMenu.remove(ch.accessToken, doc.published.richMenuId);
    }
    return host.respond(c, 200, 'เอาเมนูออกจาก LINE แล้ว', null);
};
