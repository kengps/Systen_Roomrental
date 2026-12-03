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
    return { params, withCredentials: true, headers: { ...(token && { Authorization: `Bearer ${token}` }) } };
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

/** ห้องทั้งหมด + เลขเดิม + เลขที่บันทึกไว้แล้วของรอบ (month 1-12, year พ.ศ.) */
export const listMeterReadings = async (apartmentId, month, year) =>
    unwrap(await axios.get(`${API}/meter-readings`, opts({ apartmentId, month, year })));

/** บันทึกเลขใหม่ของรอบ: rows = [{ roomNumber, water, electric, confirmLower }] */
export const saveMeterReadings = async (payload) =>
    unwrap(await axios.post(`${API}/meter-readings`, payload, opts()));
