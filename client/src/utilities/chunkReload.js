/**
 * หลัง deploy ใหม่ ไฟล์หน้าเวอร์ชันเก่า (ชื่อมี hash) จะหายจาก server
 * แท็บที่เปิดค้างไว้จะโหลดหน้าที่ยังไม่เคยเข้าไม่ได้ → จอขาว (กดรีเฟรชถึงจะหาย)
 * ตรงนี้รีโหลดหน้าให้อัตโนมัติ 1 ครั้ง (กันวนลูปด้วยเวลา 15 วินาที)
 */
const KEY = 'chunk-reload-at';

export function reloadOnceForNewVersion() {
    try {
        const last = Number(sessionStorage.getItem(KEY) || 0);
        if (Date.now() - last < 15000) return false;
        sessionStorage.setItem(KEY, String(Date.now()));
    } catch { /* sessionStorage ใช้ไม่ได้ → รีโหลดเลย */ }
    window.location.reload();
    return true;
}

export const isChunkError = (err) =>
    /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Unable to preload CSS|text\/html/i
        .test(String(err?.message || err));

// Vite แจ้งเหตุนี้ตอนโหลดไฟล์ที่หน้าต้องใช้ล่วงหน้าไม่สำเร็จ
if (typeof window !== 'undefined') {
    window.addEventListener('vite:preloadError', (e) => {
        if (reloadOnceForNewVersion()) e.preventDefault();
    });
}
