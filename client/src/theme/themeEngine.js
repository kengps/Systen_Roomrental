/**
 * themeEngine.js — สลับธีมสีทั้งแอปโดยไม่ต้องแก้ทุกหน้า
 *
 * สีของแอปเขียนไว้ตรง ๆ ในแต่ละหน้า (#4F46E5 ม่วงคราม, #0F172A กรมท่า ฯลฯ) และใน antd
 * ธีมที่ไม่ใช่ค่าเริ่มต้นจะ "หมุนเฉดสี" ของสีโทนแบรนด์ (ฟ้า-คราม-ม่วง ที่อิ่มตัวพอ) ไปเป็นเฉดของธีม
 * ทั้งใน <style> (รวม antd) และ style="..." ของทุก element — สีเขียว/แดง/ส้มของสถานะ และสีเทาไม่เปลี่ยน
 * ธีมค่าเริ่มต้น = ไม่ทำอะไรเลย (แสดงสีเดิม 100%)
 */
export const THEMES = {
    default: { name: 'ม่วงคราม', note: 'ค่าเริ่มต้น', hue: null, swatch: ['#4F46E5', '#0F172A', '#EEF0FF'] },
    // light/sat: ปรับความสว่าง/ความอิ่มของสีโทนกลาง ให้ตัวอักษรขาวบนปุ่มยังอ่านชัด (เขียว/ฟ้าดูสว่างกว่าม่วงที่ค่าเดียวกัน)
    emerald: { name: 'เขียวมรกต', hue: 160, light: 0.62, sat: 0.85, swatch: ['#0E9F78', '#082A22', '#E6FAF3'] },
    ocean: { name: 'ฟ้าทะเล', hue: 202, light: 0.8, sat: 0.9, swatch: ['#1A8BD6', '#0B2230', '#E8F5FD'] },
    plum: { name: 'ม่วงพลัม', hue: 292, light: 0.92, sat: 0.9, swatch: ['#A23BC7', '#24112B', '#F7ECFC'] },
};
const BASE_HUE = 243; // เฉดของสีหลักเดิม #4F46E5
const STORAGE_KEY = 'app-theme';

// ---------- สี ----------
function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return [h * 60, s, l];
}
function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    if (s === 0) return [l, l, l].map((v) => Math.round(v * 255));
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const f = (t) => {
        if (t < 0) t += 1; if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map((v) => Math.round(v * 255));
}
const hex2 = (n) => n.toString(16).padStart(2, '0');

let delta = 0;
let lightScale = 1;
let satScale = 1;
const cache = new Map();

/** หมุนเฉดของสีโทนแบรนด์ (ฟ้า-คราม-ม่วง อิ่มตัวพอ) — สีอื่นคืนค่าเดิม */
function shift(r, g, b) {
    const [h, s, l] = rgbToHsl(r, g, b);
    if (h < 205 || h > 268 || s < 0.3 || l > 0.985) return null;
    // ปรับเฉพาะโทนกลาง (ปุ่ม/ลิงก์/ตัวอักษรสีแบรนด์) — พื้นอ่อนและสีเข้มมากคงความสว่างเดิม
    const mid = l >= 0.25 && l <= 0.8;
    return hslToRgb(h + delta, mid ? Math.min(1, s * satScale) : s, mid ? l * lightScale : l);
}

const HEX_RE = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/gi;
const RGB_RE = /rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(,\s*[\d.]+%?\s*)?\)/gi;

function transform(text) {
    if (!text || !delta) return text;
    return text
        .replace(HEX_RE, (m, hx) => {
            const key = m.toLowerCase();
            if (cache.has(key)) return cache.get(key);
            let h = hx;
            if (h.length === 3) h = h.split('').map((c) => c + c).join('');
            const alpha = h.length === 8 ? h.slice(6) : '';
            const out = shift(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16));
            const res = out ? `#${out.map(hex2).join('')}${alpha}` : m;
            cache.set(key, res);
            return res;
        })
        .replace(RGB_RE, (m, r, g, b, a) => {
            const out = shift(+r, +g, +b);
            if (!out) return m;
            return a ? `rgba(${out.join(', ')}${a})` : `rgb(${out.join(', ')})`;
        });
}

// ---------- นำไปใช้กับหน้าเว็บ ----------
const origStyle = new WeakMap();   // <style> → ข้อความเดิม
const wroteStyle = new WeakMap();  // <style> → ข้อความที่เราเขียน
const origAttr = new WeakMap();    // element → style="" เดิม
const wroteAttr = new WeakMap();
let observer = null;
let pending = new Set();
let scheduled = false;

function processStyleEl(el) {
    const cur = el.textContent;
    if (wroteStyle.get(el) !== cur) origStyle.set(el, cur);
    const next = delta ? transform(origStyle.get(el)) : origStyle.get(el);
    if (next !== cur) {
        wroteStyle.set(el, next);
        el.textContent = next;
    } else {
        wroteStyle.set(el, cur);
    }
}
function processAttr(el) {
    const cur = el.getAttribute('style');
    if (cur == null) return;
    if (wroteAttr.get(el) !== cur) origAttr.set(el, cur);
    const next = delta ? transform(origAttr.get(el)) : origAttr.get(el);
    wroteAttr.set(el, next);
    if (next !== cur) el.setAttribute('style', next);
}
function processTree(root) {
    if (root.nodeType !== 1) return;
    if (root.tagName === 'STYLE') { processStyleEl(root); return; }
    if (root.hasAttribute?.('style')) processAttr(root);
    root.querySelectorAll?.('style').forEach(processStyleEl);
    root.querySelectorAll?.('[style]').forEach(processAttr);
}
function flush() {
    scheduled = false;
    const list = pending;
    pending = new Set();
    list.forEach((n) => {
        if (n.nodeType === 1 && n.isConnected) {
            if (n.tagName === 'STYLE') processStyleEl(n);
            else processTree(n);
        }
    });
}
function queue(n) {
    pending.add(n);
    if (!scheduled) { scheduled = true; requestAnimationFrame(flush); }
}
function startObserver() {
    if (observer) return;
    observer = new MutationObserver((muts) => {
        for (const m of muts) {
            if (m.type === 'attributes') { queue(m.target); continue; }
            const t = m.target;
            if (t.nodeType === 1 && t.tagName === 'STYLE') { queue(t); continue; }
            if (t.parentNode && t.parentNode.tagName === 'STYLE') { queue(t.parentNode); continue; }
            m.addedNodes.forEach((n) => { if (n.nodeType === 1) queue(n); else if (n.parentNode?.tagName === 'STYLE') queue(n.parentNode); });
        }
    });
    observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style'] });
}

/** สีหลักของธีม (ใช้แสดงตัวอย่าง/ meta theme-color) */
export function themePrimary(id = getTheme()) {
    return (THEMES[id] || THEMES.default).swatch[0];
}

export function getTheme() {
    try { return THEMES[localStorage.getItem(STORAGE_KEY)] ? localStorage.getItem(STORAGE_KEY) : 'default'; } catch { return 'default'; }
}

export function applyTheme(id) {
    const theme = THEMES[id] ? id : 'default';
    try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* ignore */ }
    const nextDelta = THEMES[theme].hue == null ? 0 : THEMES[theme].hue - BASE_HUE;
    if (nextDelta === delta && (observer || nextDelta === 0)) return;
    delta = nextDelta;
    lightScale = THEMES[theme].light || 1;
    satScale = THEMES[theme].sat || 1;
    cache.clear();
    document.documentElement.dataset.theme = theme;
    if (delta) startObserver();
    // ประมวลผลทั้งหน้าใหม่ (ธีมเดิม → คืนค่าเดิมจากที่เก็บไว้)
    document.querySelectorAll('style').forEach(processStyleEl);
    document.querySelectorAll('[style]').forEach(processAttr);
    if (!delta && observer) { observer.disconnect(); observer = null; }
    window.dispatchEvent(new CustomEvent('app-theme-change', { detail: theme }));
}

/** เรียกครั้งเดียวตอนเปิดแอป */
export function initTheme() {
    const t = getTheme();
    if (t !== 'default') applyTheme(t);
}
