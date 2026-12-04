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
    else if (e?.response?.data?.error) e.message = e.response.data.error;
    throw e;
};
const get = async (url, params) => unwrap(await axios.get(`${API}${url}`, opts(params)).catch(pass));
const post = async (url, body) => unwrap(await axios.post(`${API}${url}`, body, opts()).catch(pass));
const patch = async (url, body) => unwrap(await axios.patch(`${API}${url}`, body, opts()).catch(pass));

/** อัปโหลดรูป → { key, url } */
export const uploadImage = async (file) => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await axios.post(`${API}/upload`, fd, opts()).catch(pass);
    const r = res?.data?.result;
    if (!r?.key) throw new Error(res?.data?.error || 'อัปโหลดรูปไม่สำเร็จ');
    return { key: r.key, url: r.location || r.url };
};

// ---------- ผู้เช่า ----------
export const getMyRepairs = () => get('/my-repairs');
export const createRepair = (values) => post('/my-repairs', values);
export const sendMyRepairMessage = (id, body) => post(`/my-repairs/${id}/messages`, body);
export const cancelMyRepair = (id) => post(`/my-repairs/${id}/cancel`, {});
export const confirmMyRepair = (id, ok, note) => post(`/my-repairs/${id}/confirm`, { ok, note });

// ---------- เจ้าของหอ ----------
export const listRepairs = (apartmentId, params = {}) => get('/repairs', { apartmentId, ...params });
export const getRepairCounts = (apartmentId) => get('/repairs/counts', { apartmentId });
export const updateRepair = (id, body) => patch(`/repairs/${id}`, body);
export const sendStaffRepairMessage = (id, body) => post(`/repairs/${id}/messages`, body);

export const CATEGORY = {
    electric: 'ไฟฟ้า', plumbing: 'ประปา', aircon: 'แอร์', door: 'ประตู/กุญแจ',
    furniture: 'เฟอร์นิเจอร์', internet: 'อินเทอร์เน็ต', other: 'อื่นๆ',
};
export const STATUS = {
    open: { text: 'รอรับเรื่อง', color: 'gold' },
    accepted: { text: 'รับเรื่องแล้ว', color: 'blue' },
    in_progress: { text: 'กำลังซ่อม', color: 'processing' },
    done: { text: 'ซ่อมเสร็จ รอยืนยัน', color: 'cyan' },
    closed: { text: 'เรียบร้อย', color: 'success' },
    rejected: { text: 'ไม่รับเรื่อง', color: 'error' },
    cancelled: { text: 'ยกเลิก', color: 'default' },
};
