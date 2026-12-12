/**
 * จำกัดการลองรหัสผ่าน (BUG-007) — เก็บในหน่วยความจำ (เซิร์ฟเวอร์ตัวเดียวพอ)
 * - ผิดเกิน MAX_PER_USER ครั้งใน WINDOW สำหรับ IP+ชื่อผู้ใช้เดียวกัน → ล็อก LOCK
 * - ผิดรวมเกิน MAX_PER_IP ครั้งจาก IP เดียว (ลองหลายชื่อ) → ล็อก IP นั้น
 * - ล็อกอินสำเร็จ → ล้างตัวนับของ IP+ชื่อผู้ใช้นั้น
 */
const WINDOW = 15 * 60 * 1000;
const LOCK = 15 * 60 * 1000;
const MAX_PER_USER = 5;
const MAX_PER_IP = 30;

const buckets = new Map(); // key -> { fails, first, lockedUntil }

const keyUser = (ip, username) => `u|${ip}|${String(username || '').trim().toLowerCase()}`;
const keyIp = (ip) => `i|${ip}`;

function get(key, now) {
    let b = buckets.get(key);
    if (!b || (now - b.first > WINDOW && (!b.lockedUntil || b.lockedUntil < now))) {
        b = { fails: 0, first: now, lockedUntil: 0 };
        buckets.set(key, b);
    }
    return b;
}

/** คืนจำนวนวินาทีที่ต้องรอ ถ้ายังถูกล็อก (0 = ลองได้) */
function retryAfter(ip, username, now = Date.now()) {
    const wait = [keyUser(ip, username), keyIp(ip)]
        .map((k) => buckets.get(k)?.lockedUntil || 0)
        .reduce((a, b) => Math.max(a, b), 0);
    return wait > now ? Math.ceil((wait - now) / 1000) : 0;
}

function fail(ip, username, now = Date.now()) {
    for (const [key, max] of [[keyUser(ip, username), MAX_PER_USER], [keyIp(ip), MAX_PER_IP]]) {
        const b = get(key, now);
        b.fails += 1;
        if (b.fails >= max) b.lockedUntil = now + LOCK;
    }
}

function success(ip, username) {
    buckets.delete(keyUser(ip, username));
}

// เก็บกวาดรายการเก่า
setInterval(() => {
    const now = Date.now();
    for (const [k, b] of buckets) if (now - b.first > WINDOW && (b.lockedUntil || 0) < now) buckets.delete(k);
}, 10 * 60 * 1000).unref?.();

module.exports = { retryAfter, fail, success, _reset: () => buckets.clear(), MAX_PER_USER, MAX_PER_IP };
