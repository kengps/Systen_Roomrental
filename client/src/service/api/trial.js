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
    if (d && Number(d.status) >= 400) {
        const err = new Error(d.message || 'ทำรายการไม่สำเร็จ');
        err.response = { status: Number(d.status), data: d };
        throw err;
    }
    return d?.result;
};
const pass = (e) => {
    // HTTP error ที่ server ส่ง JSON มา → ใช้ข้อความนั้น
    if (e?.response?.data?.message) e.message = e.response.data.message;
    throw e;
};

/** สมัครทดลองใช้ฟรี (สาธารณะ) */
export const signupTrial = async (values) =>
    unwrap(await axios.post(`${API}/signup-trial`, values).catch(pass));

/** สถานะทดลองใช้ของหอตัวเอง: { plan, endsAt, daysLeft, expired } */
export const getTrialStatus = async () =>
    unwrap(await axios.get(`${API}/trial-status`, opts()).catch(pass));

/** Developer: รายชื่อหอทดลอง */
export const listTrials = async () =>
    unwrap(await axios.get(`${API}/trials`, opts()).catch(pass));

/** Developer: action = 'extend' (days) | 'paid' */
export const updateTrial = async (id, action, days) =>
    unwrap(await axios.patch(`${API}/trials/${id}`, { action, days }, opts()).catch(pass));
