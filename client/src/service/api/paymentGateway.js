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
const unwrap = (res) => {
    const d = res?.data;
    if (d && Number(d.status) >= 400) throw new Error(d.message || 'ทำรายการไม่สำเร็จ');
    return d?.data;
};
const pass = (e) => {
    if (e?.response?.data?.message) e.message = e.response.data.message;
    throw e;
};

/** เจ้าของหอ: สถานะ/การตั้งค่าชำระออนไลน์ของหอ */
export const getGatewaySettings = async (apartmentId) =>
    unwrap(await axios.get(`${API}/payment-gateway`, opts({ apartmentId })).catch(pass));
export const updateGatewaySettings = async (apartmentId, values) =>
    unwrap(await axios.put(`${API}/payment-gateway`, { apartmentId, ...values }, opts()).catch(pass));

/** ผู้เช่า: หอเปิดรับชำระออนไลน์ไหม → { enabled, methods, message } */
export const getMyGatewayStatus = async () =>
    unwrap(await axios.get(`${API}/my-payment-gateway`, opts()).catch(pass));

/** ผู้เช่า: สร้างรายการชำระของบิล → { redirectUrl | qrImage } */
export const createCheckout = async (billId, method) =>
    unwrap(await axios.post(`${API}/bills/${billId}/checkout`, { method, returnUrl: window.location.href }, opts()).catch(pass));

export const METHOD_LABEL = { promptpay: 'QR พร้อมเพย์', card: 'บัตรเครดิต/เดบิต', mobile_banking: 'แอปธนาคาร' };

/** เจ้าของหอ: วิธีรับชำระเงิน (ตรวจสลิปเอง / อัตโนมัติ / ชำระออนไลน์) */
export const getPaymentMethods = async (apartmentId) =>
    unwrap(await axios.get(`${API}/payment-methods`, opts({ apartmentId })).catch(pass));
export const updatePaymentMethods = async (apartmentId, values) =>
    unwrap(await axios.put(`${API}/payment-methods`, { apartmentId, ...values }, opts()).catch(pass));
