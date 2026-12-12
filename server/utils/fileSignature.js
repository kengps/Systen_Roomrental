/**
 * ตรวจชนิดไฟล์จากเนื้อไฟล์จริง (magic bytes) — ไม่เชื่อ content-type ที่ผู้ใช้ส่งมา (BUG-006)
 * คืน mime ที่ตรวจพบ หรือ null ถ้าไม่ใช่ชนิดที่อนุญาต
 */
function detectMime(buf) {
    if (!buf || buf.length < 12) return null;
    const b = buf;
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
    if (b.toString('ascii', 0, 6) === 'GIF87a' || b.toString('ascii', 0, 6) === 'GIF89a') return 'image/gif';
    if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
    if (b.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
    return null;
}

module.exports = { detectMime };
