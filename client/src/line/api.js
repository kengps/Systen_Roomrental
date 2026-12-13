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
// audience: 'tenant' (ผู้เช่า) | 'staff' (เจ้าของหอ/พนักงาน) | 'guest' (คนทั่วไป)
export const getRichMenu = async (apartmentId, audience) => data(await api.get('/line/richmenu', { params: { apartmentId, audience } }));
export const saveRichMenuDraft = async (apartmentId, design, audience) => data(await api.put('/line/richmenu', { apartmentId, design, audience }));
export const publishRichMenu = async (apartmentId, design, blob, audience) => {
    const fd = new FormData();
    fd.append('design', JSON.stringify(design));
    fd.append('image', blob, blob.type === 'image/jpeg' ? 'menu.jpg' : 'menu.png');
    return data(await api.post('/line/richmenu/publish', fd, { params: { apartmentId, audience } }));
};
export const unpublishRichMenu = async (apartmentId, audience) => data(await api.delete('/line/richmenu/publish', { params: { apartmentId, audience } }));

// อัปโหลดรูป (ใช้ /upload เดิมของระบบ) → { key }
// ย่อรูปก่อนส่ง (ด้านยาวไม่เกิน maxSide) ให้รูปเมนูรวมไม่เกิน 1 MB ได้ง่าย
export const uploadMenuImage = async (file, maxSide = 1200) => {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k);
    cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.86));
    const fd = new FormData();
    fd.append('file', blob, 'menu.jpg');
    const res = await api.post('/upload', fd);
    const key = res.data?.result?.key;
    if (!key) throw new Error(res.data?.error || 'อัปโหลดรูปไม่สำเร็จ');
    return { key };
};
// รูปที่ใช้ในเมนู (ผ่าน server เพื่อให้วาดลง canvas ได้)
export const mediaUrl = (key) => `${BASE}/line/media?key=${encodeURIComponent(key)}`;

export const errMsg = (e) => e?.response?.data?.message || e?.message || 'ทำรายการไม่สำเร็จ';
