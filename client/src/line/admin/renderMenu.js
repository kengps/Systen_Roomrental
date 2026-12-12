/**
 * วาดรูป Rich Menu จากแบบ (ใช้ทั้งพรีวิวและรูปจริงที่ส่งขึ้น LINE)
 * พื้นที่กดคำนวณแบบเดียวกับ server/line/services/layout.js (แถวสูงเท่ากัน ปุ่มในแถวกว้างเท่ากัน)
 */
import { mediaUrl } from '../api';

export const SIZES = { full: { width: 2500, height: 1686, maxRows: 4 }, half: { width: 2500, height: 843, maxRows: 2 } };
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',sans-serif";

// ไอคอนเส้น (viewBox 24×24)
export const ICONS = {
    bill: { label: 'บิล', d: 'M7 3h7l5 5v13H7z M14 3v5h5 M10 13h6 M10 17h6' },
    card: { label: 'ชำระเงิน', d: 'M3 6h18v12H3z M3 10h18 M7 15h4' },
    slip: { label: 'สลิป', d: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6' },
    history: { label: 'ประวัติ', d: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M12 7v5l3 3' },
    repair: { label: 'แจ้งซ่อม', d: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z' },
    news: { label: 'ประกาศ', d: 'M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1z M17 8a5 5 0 0 1 0 8' },
    home: { label: 'หอพัก', d: 'M3 11l9-8 9 8 M5 10v10h14V10 M10 20v-6h4v6' },
    phone: { label: 'โทร', d: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z' },
    chat: { label: 'แชท', d: 'M4 5h16v11H9l-5 4z' },
    info: { label: 'ข้อมูล', d: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M12 11v6 M12 7.5v.01' },
    star: { label: 'ดาว', d: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z' },
};

export function computeAreas(design) {
    const { width, height } = SIZES[design.size] || SIZES.full;
    const rows = design.rows || [];
    const out = [];
    rows.forEach((row, r) => {
        const y = Math.round((height * r) / rows.length);
        const h = Math.round((height * (r + 1)) / rows.length) - y;
        (row.buttons || []).forEach((b, i) => {
            const n = row.buttons.length;
            const x = Math.round((width * i) / n);
            const w = Math.round((width * (i + 1)) / n) - x;
            out.push({ row: r, index: i, button: b, bounds: { x, y, width: w, height: h } });
        });
    });
    return out;
}

const roundRect = (ctx, x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
};

// ตัดคำให้พอดีความกว้าง (สูงสุด 2 บรรทัด)
function fitLines(ctx, text, maxW) {
    const words = String(text).split(/(\s+)/);
    const lines = [''];
    for (const w of words) {
        const test = lines[lines.length - 1] + w;
        if (ctx.measureText(test).width <= maxW || !lines[lines.length - 1]) lines[lines.length - 1] = test;
        else if (lines.length < 2) lines.push(w.trimStart());
        else { lines[1] += w; }
    }
    return lines.map((l) => l.trim()).filter(Boolean);
}

// ---------- รูป ----------
const imgCache = new Map(); // key → Promise<HTMLImageElement|null>
export function loadImage(key) {
    if (!key) return Promise.resolve(null);
    if (!imgCache.has(key)) {
        imgCache.set(key, new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous'; // ต้องได้ CORS ไม่งั้นแปลง canvas เป็นไฟล์ไม่ได้
            img.onload = () => resolve(img);
            img.onerror = () => { imgCache.delete(key); resolve(null); };
            img.src = mediaUrl(key);
        }));
    }
    return imgCache.get(key);
}
/** โหลดรูปทั้งหมดที่แบบนี้ใช้ → Map(key → img) */
export async function loadImages(design) {
    const keys = [design.bgImage?.key, ...(design.rows || []).flatMap((r) => r.buttons.map((b) => b.image?.key))].filter(Boolean);
    const pairs = await Promise.all([...new Set(keys)].map(async (k) => [k, await loadImage(k)]));
    return new Map(pairs.filter(([, v]) => v));
}
// วาดรูปให้เต็มกรอบ (ครอปส่วนเกิน)
function drawCover(ctx, img, x, y, w, h) {
    const s = Math.max(w / img.width, h / img.height);
    const sw = w / s, sh = h / s;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

/**
 * วาดลง canvas ขนาดจริง (width × height ของ LINE)
 * images: Map(key → img) จาก loadImages · guides: เส้นแบ่งจุดกด (เฉพาะพรีวิว ไม่อยู่ในรูปจริง)
 */
export function drawMenu(canvas, design, { images = new Map(), guides = false } = {}) {
    const { width: W, height: H } = SIZES[design.size] || SIZES.full;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = design.theme?.bg || '#F4F5F9';
    ctx.fillRect(0, 0, W, H);

    // แบบรูปทั้งแผ่น: วางรูปเต็มเมนู + (พรีวิว) เส้นแบ่งจุดกด
    if (design.mode === 'image') {
        const img = images.get(design.bgImage?.key);
        if (img) drawCover(ctx, img, 0, 0, W, H);
        else {
            ctx.fillStyle = '#94A3B8';
            ctx.font = `600 80px ${FONT}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(design.bgImage?.key ? 'กำลังโหลดรูป…' : 'อัปโหลดรูปเมนู', W / 2, H / 2);
        }
        if (guides) {
            ctx.setLineDash([28, 20]);
            ctx.lineWidth = 6;
            for (const { button: b, bounds } of computeAreas(design)) {
                ctx.strokeStyle = 'rgba(255,255,255,0.95)';
                ctx.strokeRect(bounds.x + 3, bounds.y + 3, bounds.width - 6, bounds.height - 6);
                ctx.fillStyle = 'rgba(15,23,42,0.65)';
                ctx.font = `700 56px ${FONT}`;
                const tw = ctx.measureText(b.label || '').width + 40;
                ctx.fillRect(bounds.x + 20, bounds.y + 20, tw, 84);
                ctx.fillStyle = '#FFFFFF';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(b.label || '', bounds.x + 40, bounds.y + 62);
            }
            ctx.setLineDash([]);
        }
        return;
    }
    const gap = Math.round(W * 0.012);

    for (const { button: b, bounds } of computeAreas(design)) {
        // แต่ละช่องเว้นขอบ gap/2 รอบด้าน (พื้นที่กดของ LINE ยังเต็มช่อง)
        const x = bounds.x + gap / 2;
        const y = bounds.y + gap / 2;
        const w = bounds.width - gap;
        const h = bounds.height - gap;
        const ww = Math.max(10, w), hh = Math.max(10, h);
        const radius = Math.min(48, hh * 0.16);
        ctx.fillStyle = b.bg || '#FFFFFF';
        roundRect(ctx, x, y, ww, hh, radius);
        ctx.fill();
        // รูปพื้นหลังของปุ่ม (+ เงาทับให้อ่านตัวหนังสือออก)
        const bgImg = images.get(b.image?.key);
        if (bgImg) {
            ctx.save();
            roundRect(ctx, x, y, ww, hh, radius);
            ctx.clip();
            drawCover(ctx, bgImg, x, y, ww, hh);
            if (b.overlay > 0) {
                ctx.fillStyle = `rgba(0,0,0,${b.overlay})`;
                ctx.fillRect(x, y, ww, hh);
            }
            ctx.restore();
        }
        roundRect(ctx, x, y, ww, hh, radius);
        ctx.strokeStyle = 'rgba(15,23,42,0.08)';
        ctx.lineWidth = 3;
        ctx.stroke();
        if (b.showText === false) continue;

        const color = b.color || '#0F172A';
        const icon = ICONS[b.icon];
        const base = Math.min(ww, hh);
        const iconSize = icon ? base * 0.34 : 0;
        ctx.font = `700 ${Math.round(Math.min(base * 0.15, 96))}px ${FONT}`;
        const lines = fitLines(ctx, b.label || '', ww * 0.86);
        const lh = Math.round(Math.min(base * 0.15, 96) * 1.25);
        const blockH = iconSize + (icon ? lh * 0.35 : 0) + lh * lines.length;
        let cy = y + (hh - blockH) / 2;

        if (icon) {
            ctx.save();
            const sc = iconSize / 24;
            ctx.translate(x + ww / 2 - iconSize / 2, cy);
            ctx.scale(sc, sc);
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.8;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.stroke(new Path2D(icon.d));
            ctx.restore();
            cy += iconSize + lh * 0.35;
        }
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        lines.forEach((l, i) => ctx.fillText(l, x + ww / 2, cy + i * lh));
    }
}

/** รูปสำหรับส่งขึ้น LINE: PNG ถ้าไม่เกิน 1 MB ไม่งั้น JPEG */
export async function menuBlob(design) {
    try { await document.fonts?.load(`700 64px ${FONT}`); } catch { /* ignore */ }
    const images = await loadImages(design);
    const need = [design.bgImage?.key, ...design.rows.flatMap((r) => r.buttons.map((b) => b.image?.key))].filter(Boolean);
    if (need.some((k) => !images.has(k))) throw new Error('โหลดรูปบางรูปไม่สำเร็จ ลองอัปโหลดใหม่');
    const canvas = document.createElement('canvas');
    drawMenu(canvas, design, { images });
    const toBlob = (type, q) => new Promise((r) => canvas.toBlob(r, type, q));
    let blob = await toBlob('image/png');
    if (blob && blob.size > 1024 * 1024) blob = await toBlob('image/jpeg', 0.88);
    if (blob && blob.size > 1024 * 1024) blob = await toBlob('image/jpeg', 0.7);
    return blob;
}
