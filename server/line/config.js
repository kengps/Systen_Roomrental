/**
 * ค่าคงที่ของโมดูล LINE (LIFF + Rich Menu)
 * โมดูลนี้ไม่รู้จักระบบห้องเช่า — ทุกอย่างที่ต้องถามระบบหลักอยู่ใน host.js
 */
module.exports = {
    API: 'https://api.line.me',
    API_DATA: 'https://api-data.line.me',
    LIFF_SDK: 'https://static.line-scdn.net/liff/edge/2/sdk.js',

    // ข้อจำกัดของ LINE: ปุ่มสูงสุด 20, ข้อความแถบเมนู ≤ 14 ตัว, รูป JPEG/PNG ≤ 1 MB
    MAX_AREAS: 20,
    MAX_CHATBAR: 14,
    MAX_IMAGE_BYTES: 1024 * 1024,
    SIZES: {
        full: { width: 2500, height: 1686, maxRows: 4 },
        half: { width: 2500, height: 843, maxRows: 2 },
    },
    // ปุ่มต่อแถวไม่เกินนี้ (กว้างพอให้กดได้บนมือถือ)
    MAX_PER_ROW: 6,
    MAX_LABEL: 30,
    LIFF_SIZES: ['full', 'tall', 'compact'],
};
