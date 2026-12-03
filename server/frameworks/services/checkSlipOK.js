/**
 * เรียก SlipOK ให้ตรวจสลิปจากรูป (url) — SlipOK อ่าน QR แล้วถามธนาคาร
 * เดิมเขียนแบบ `export` (ESM) ในโปรเจกต์ CommonJS → เปลี่ยนเป็น module.exports
 * มี timeout กันผู้เช่ารอนานถ้า SlipOK ช้า/ล่ม
 */
const TIMEOUT_MS = Number(process.env.SLIPOK_TIMEOUT_MS || 20000);

const checkSlipOK = async (API_KEY, BRANCH_ID, attachments) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
        const res = await fetch(`https://api.slipok.com/api/line/apikey/${BRANCH_ID}`, {
            method: "POST",
            headers: {
                "x-authorization": API_KEY,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ url: attachments }),
            signal: ctrl.signal,
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            const err = new Error(data.message || `SlipOK ตอบกลับ ${res.status}`);
            err.code = data.code;
            err.status = res.status;
            throw err;
        }
        return data;
    } catch (error) {
        if (error.name === 'AbortError') {
            const err = new Error('SlipOK ไม่ตอบกลับภายในเวลาที่กำหนด');
            err.code = 'TIMEOUT';
            throw err;
        }
        console.error("🚨 Error checkSlipOK:", error.message);
        throw error;
    } finally {
        clearTimeout(timer);
    }
};

module.exports = { checkSlipOK };
