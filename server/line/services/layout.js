/**
 * แบบ Rich Menu → ตรวจความถูกต้อง, คำนวณพื้นที่กด, สร้าง object ของ LINE
 * (ฟังก์ชันล้วน ไม่ต่อ DB / LINE — มี test ที่ server/test/lineLayout.test.js)
 *
 * design = {
 *   size: 'full' | 'half',
 *   chatBarText: 'เมนู',
 *   rows: [ { buttons: [ { label, icon?, bg?, color?, action: { type: 'page'|'uri'|'message', page?, uri?, text? } } ] } ]
 * }
 */
const { SIZES, MAX_AREAS, MAX_CHATBAR, MAX_PER_ROW, MAX_LABEL } = require('../config');

const HEX = /^#[0-9a-f]{6}$/i;
// key ของรูปที่อัปโหลดผ่าน /upload
const IMG_KEY = /^apartments\/uploads\/[\w.-]+\.(jpe?g|png|webp)$/i;
const imageOf = (v) => (v && IMG_KEY.test(String(v.key || '')) ? { key: String(v.key) } : null);
const clamp01 = (v, max = 0.8) => Math.max(0, Math.min(max, Number(v) || 0));
const clean = (v, n) => String(v ?? '').trim().slice(0, n);

/** คืน { ok, design } หรือ { ok:false, error } */
function normalizeDesign(input, pages = {}) {
    const d = input && typeof input === 'object' ? input : {};
    const size = d.size === 'half' ? 'half' : 'full';
    const spec = SIZES[size];
    const chatBarText = clean(d.chatBarText || 'เมนู', MAX_CHATBAR + 50);
    if (!chatBarText) return { ok: false, error: 'กรุณาใส่ข้อความแถบเมนู' };
    if ([...chatBarText].length > MAX_CHATBAR) return { ok: false, error: `ข้อความแถบเมนูยาวได้ไม่เกิน ${MAX_CHATBAR} ตัวอักษร` };

    const rowsIn = Array.isArray(d.rows) ? d.rows : [];
    if (!rowsIn.length) return { ok: false, error: 'ต้องมีอย่างน้อย 1 แถว' };
    if (rowsIn.length > spec.maxRows) return { ok: false, error: `เมนู${size === 'full' ? 'แบบเต็ม' : 'แบบครึ่ง'}มีได้ไม่เกิน ${spec.maxRows} แถว` };

    let total = 0;
    const rows = [];
    for (let r = 0; r < rowsIn.length; r++) {
        const bIn = Array.isArray(rowsIn[r]?.buttons) ? rowsIn[r].buttons : [];
        if (!bIn.length) return { ok: false, error: `แถวที่ ${r + 1} ต้องมีอย่างน้อย 1 ปุ่ม` };
        if (bIn.length > MAX_PER_ROW) return { ok: false, error: `แถวที่ ${r + 1} มีได้ไม่เกิน ${MAX_PER_ROW} ปุ่ม` };
        total += bIn.length;
        const buttons = [];
        for (let i = 0; i < bIn.length; i++) {
            const b = bIn[i] || {};
            const where = `ปุ่มที่ ${i + 1} แถวที่ ${r + 1}`;
            const label = clean(b.label, MAX_LABEL);
            if (!label) return { ok: false, error: `${where}: กรุณาใส่ชื่อปุ่ม (ใช้เป็นชื่อปุ่มใน LINE แม้จะซ่อนบนรูป)` };
            const a = b.action || {};
            let action;
            if (a.type === 'page') {
                if (!pages[a.page]) return { ok: false, error: `${where}: เลือกหน้าที่จะเปิด` };
                action = { type: 'page', page: a.page };
            } else if (a.type === 'uri') {
                const uri = clean(a.uri, 1000);
                if (!/^(https:\/\/|line:\/\/|tel:)/i.test(uri)) return { ok: false, error: `${where}: ลิงก์ต้องขึ้นต้นด้วย https:// (หรือ tel:)` };
                action = { type: 'uri', uri };
            } else if (a.type === 'message') {
                const text = clean(a.text, 300);
                if (!text) return { ok: false, error: `${where}: ใส่ข้อความที่จะส่ง` };
                action = { type: 'message', text };
            } else {
                return { ok: false, error: `${where}: เลือกสิ่งที่เกิดเมื่อกดปุ่ม` };
            }
            buttons.push({
                label,
                icon: clean(b.icon, 40) || null,
                bg: HEX.test(b.bg || '') ? b.bg : '#FFFFFF',
                color: HEX.test(b.color || '') ? b.color : '#0F172A',
                image: imageOf(b.image),           // รูปพื้นหลังของปุ่ม
                overlay: clamp01(b.overlay),       // ความเข้มเงาทับรูป 0–0.8
                showText: b.showText !== false,    // แสดงไอคอน+ชื่อบนปุ่ม
                action,
            });
        }
        rows.push({ buttons });
    }
    if (total > MAX_AREAS) return { ok: false, error: `ปุ่มรวมทั้งหมดได้ไม่เกิน ${MAX_AREAS} ปุ่ม (ตอนนี้ ${total})` };
    // mode 'image' = รูปเมนูทั้งแผ่น (ออกแบบเอง) วางจุดกดตามแถว/ปุ่ม
    const mode = d.mode === 'image' ? 'image' : 'buttons';
    const bgImage = imageOf(d.bgImage);
    if (mode === 'image' && !bgImage) return { ok: false, error: 'อัปโหลดรูปเมนูทั้งแผ่นก่อน' };
    return { ok: true, design: { size, chatBarText, mode, bgImage, rows, theme: { bg: HEX.test(d.theme?.bg || '') ? d.theme.bg : '#F4F5F9' } } };
}

/** พื้นที่กดของทุกปุ่ม (พิกัดบนรูปจริง) — แถวสูงเท่ากัน ปุ่มในแถวกว้างเท่ากัน */
function computeAreas(design) {
    const { width, height } = SIZES[design.size];
    const rows = design.rows;
    const out = [];
    rows.forEach((row, r) => {
        const y = Math.round((height * r) / rows.length);
        const h = Math.round((height * (r + 1)) / rows.length) - y;
        row.buttons.forEach((b, i) => {
            const x = Math.round((width * i) / row.buttons.length);
            const w = Math.round((width * (i + 1)) / row.buttons.length) - x;
            out.push({ row: r, index: i, button: b, bounds: { x, y, width: w, height: h } });
        });
    });
    return out;
}

/**
 * object สำหรับ POST /v2/bot/richmenu
 * pageUri(page) → URL ที่จะเปิดเมื่อกดปุ่มแบบ "เปิดหน้าในระบบ"
 */
function toLineRichMenu(design, { name, pageUri }) {
    const { width, height } = SIZES[design.size];
    return {
        size: { width, height },
        selected: true,
        name: String(name || 'rich menu').slice(0, 300),
        chatBarText: design.chatBarText,
        areas: computeAreas(design).map(({ button, bounds }) => {
            const label = button.label.slice(0, 20);
            const a = button.action;
            const action = a.type === 'message'
                ? { type: 'message', label, text: a.text }
                : { type: 'uri', label, uri: a.type === 'page' ? pageUri(a.page) : a.uri };
            return { bounds, action };
        }),
    };
}

module.exports = { normalizeDesign, computeAreas, toLineRichMenu };
