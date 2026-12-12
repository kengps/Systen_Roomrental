import axios from 'axios';

const API = import.meta.env.VITE_REACT_APP_API;
const getToken = () => {
    let token = localStorage.getItem('token');
    if (!token) {
        try { token = JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token; } catch { /* ignore */ }
    }
    return token;
};
const opts = () => {
    const token = getToken();
    return { withCredentials: true, headers: { ...(token && { Authorization: `Bearer ${token}` }) } };
};
// server ตอบ HTTP 200 แม้ผิดพลาด (status อยู่ใน body)
const unwrap = (res) => {
    const d = res?.data;
    if (d && Number(d.status) >= 400) throw new Error(d.message || 'โหลดข้อมูลไม่สำเร็จ');
    return d?.data;
};
const pass = (e) => {
    if (e?.response?.data?.message) e.message = e.response.data.message;
    throw e;
};

/** เจ้าของหอ: ลิงก์/QR และสถานะการเชื่อม Telegram ของผู้เช่า (refresh = ดึงข้อความจากบอทก่อน) */
export const getTenantTelegramLink = async (tenantId, refresh = false) =>
    unwrap(await axios.get(`${API}/tenants/${tenantId}/telegram-link${refresh ? '?refresh=1' : ''}`, opts()).catch(pass));

/** ผู้เช่า: ลิงก์/QR ของตัวเอง */
export const getMyTelegramLink = async (refresh = false) =>
    unwrap(await axios.get(`${API}/my-telegram-link${refresh ? '?refresh=1' : ''}`, opts()).catch(pass));

/** ผู้เช่า: ยกเลิกการเชื่อมช่องทางของตัวเอง (channel = 'telegram' | 'line') */
export const unlinkMyTelegram = async (channel = 'telegram') =>
    unwrap(await axios.delete(`${API}/my-telegram-link`, { ...opts(), params: { channel } }).catch(pass));

/** ผู้เช่า: สร้างรหัสใหม่ของตัวเอง (ลิงก์/QR เดิมใช้ไม่ได้) */
export const resetMyTelegram = async () =>
    unwrap(await axios.post(`${API}/my-telegram-link/reset`, {}, opts()).catch(pass));
