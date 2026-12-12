import axios from 'axios';
import api from '../service/api';

// โมดูล LINE (LIFF + Rich Menu) — ปลายทางอยู่ที่ server/line
const BASE = import.meta.env.VITE_REACT_APP_API;
const data = (res) => res.data?.result;

// --- หน้า LIFF (ยังไม่ล็อกอิน) ---
export const liffConfig = async (apartmentId) => data(await axios.get(`${BASE}/line/liff/${apartmentId}/config`));
export const liffLogin = async (apartmentId, idToken) =>
    data(await axios.post(`${BASE}/line/liff/login`, { apartmentId, idToken }, { withCredentials: true }));
export const liffLink = async (apartmentId, idToken, token) =>
    data(await axios.post(`${BASE}/line/liff/link`, { apartmentId, idToken }, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }));

// --- ตั้งค่า (เจ้าของหอ) ---
export const getLineSettings = async (apartmentId) => data(await api.get('/line/settings', { params: { apartmentId } }));
export const saveLineSettings = async (body) => data(await api.put('/line/settings', body));
export const getRichMenu = async (apartmentId) => data(await api.get('/line/richmenu', { params: { apartmentId } }));
export const saveRichMenuDraft = async (apartmentId, design) => data(await api.put('/line/richmenu', { apartmentId, design }));
export const publishRichMenu = async (apartmentId, design, blob) => {
    const fd = new FormData();
    fd.append('design', JSON.stringify(design));
    fd.append('image', blob, blob.type === 'image/jpeg' ? 'menu.jpg' : 'menu.png');
    return data(await api.post('/line/richmenu/publish', fd, { params: { apartmentId } }));
};
export const unpublishRichMenu = async (apartmentId) => data(await api.delete('/line/richmenu/publish', { params: { apartmentId } }));

export const errMsg = (e) => e?.response?.data?.message || e?.message || 'ทำรายการไม่สำเร็จ';
