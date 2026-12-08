import axios from 'axios';

const API = () => import.meta.env.VITE_REACT_APP_API;
const unwrap = (res, fallback) => {
    const d = res?.data;
    if (d && Number(d.status) >= 400) throw new Error(d.message || fallback);
    return d;
};
const call = async (fn, fallback) => {
    try {
        return unwrap(await fn(), fallback);
    } catch (e) {
        throw new Error(e?.response?.data?.message || e?.message || fallback);
    }
};

/** แพ็กเกจของฉัน + การใช้งาน + แพ็กเกจทั้งหมด + ช่องทางชำระ + คำสั่งซื้อ */
export const getMySubscription = async () => (await call(() => axios.get(`${API()}/subscription`), 'โหลดข้อมูลแพ็กเกจไม่สำเร็จ')).result;
export const createSubscriptionOrder = (body) => call(() => axios.post(`${API()}/subscription/orders`, body), 'ส่งคำสั่งซื้อไม่สำเร็จ');
export const cancelSubscriptionOrder = (id) => call(() => axios.post(`${API()}/subscription/orders/${id}/cancel`, {}), 'ยกเลิกไม่สำเร็จ');

// Developer
export const adminListOwners = async () => (await call(() => axios.get(`${API()}/subscription/admin/owners`), 'โหลดไม่สำเร็จ')).result;
export const adminListOrders = async (status) => (await call(() => axios.get(`${API()}/subscription/admin/orders`, { params: { status } }), 'โหลดไม่สำเร็จ')).result;
export const adminReviewOrder = (id, action, note) => call(() => axios.post(`${API()}/subscription/admin/orders/${id}/${action}`, { note }), 'บันทึกไม่สำเร็จ');
export const adminSetOwnerPlan = (id, body) => call(() => axios.patch(`${API()}/subscription/admin/owners/${id}`, body), 'บันทึกไม่สำเร็จ');
