import axios from 'axios';

const API = import.meta.env.VITE_REACT_APP_API;
const getToken = () => {
    let token = localStorage.getItem('token');
    if (!token) {
        try { token = JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token; } catch { /* ignore */ }
    }
    return token;
};
const opts = (params) => {
    const token = getToken();
    return { withCredentials: true, params, headers: { ...(token && { Authorization: `Bearer ${token}` }) } };
};
// server ตอบ HTTP 200 แม้ผิดพลาด (status อยู่ใน body)
const unwrap = (res) => {
    const d = res?.data;
    if (d && Number(d.status) >= 400) throw new Error(d.message || 'ทำรายการไม่สำเร็จ');
    return d?.data;
};
const pass = (e) => {
    if (e?.response?.data?.message) e.message = e.response.data.message;
    throw e;
};
const get = async (url, params) => unwrap(await axios.get(`${API}${url}`, opts(params)).catch(pass));
const del = async (url, params) => unwrap(await axios.delete(`${API}${url}`, opts(params)).catch(pass));
const post = async (url, body) => unwrap(await axios.post(`${API}${url}`, body, opts()).catch(pass));
const put = async (url, body) => unwrap(await axios.put(`${API}${url}`, body, opts()).catch(pass));

// ---------- ตั้งค่า / ประวัติการแจ้งเตือน ----------
export const getNotifySettings = (apartmentId) => get('/notify-settings', { apartmentId });
export const updateNotifySettings = (apartmentId, settings) => put('/notify-settings', { apartmentId, settings });
export const listNotifyLogs = (apartmentId, params = {}) => get('/notify-logs', { apartmentId, ...params });

// ---------- Telegram ของเจ้าของหอ/staff ----------
export const getStaffTelegramLink = (apartmentId, refresh = false) =>
    get('/telegram-staff-link', { apartmentId, ...(refresh ? { refresh: 1 } : {}) });
export const unlinkStaffTelegram = (apartmentId, channel = 'telegram') => del('/telegram-staff-link', { apartmentId, channel });

// ---------- Telegram ของผู้เช่า (เจ้าของหอจัดการ) ----------
export const unlinkTenantTelegram = (tenantId, channel = 'telegram') => del(`/tenants/${tenantId}/telegram-link`, { channel });
export const resetTenantTelegram = (tenantId) => post(`/tenants/${tenantId}/telegram-link/reset`, {});

// ---------- ประกาศ ----------
export const listAnnouncements = (apartmentId) => get('/announcements', { apartmentId });
export const createAnnouncement = (values) => post('/announcements', values);
export const updateAnnouncement = (id, values) => put(`/announcements/${id}`, values);
export const deleteAnnouncement = (id) => del(`/announcements/${id}`);
export const sendAnnouncementTelegram = (id) => post(`/announcements/${id}/send-telegram`, {});
export const getMyAnnouncements = () => get('/my-announcements');

// ---------- LINE OA ของหอ ----------
export const getLineChannel = (apartmentId) => get('/line-channel', { apartmentId });
export const saveLineChannel = (apartmentId, values) => put('/line-channel', { apartmentId, ...values });
export const deleteLineChannel = (apartmentId) => del('/line-channel', { apartmentId });
export const getLineQuota = (apartmentId) => get('/line-channel/quota', { apartmentId });
