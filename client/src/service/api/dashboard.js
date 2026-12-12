import api from '.';

// ข้อมูลสรุปหน้า "ภาพรวม" ของแอดมิน → { status, message, result: {...} }
// period = { month, year } (ค.ศ.) ไม่ใส่ = เดือนปัจจุบัน
export const getDashboardSummary = async (apartmentId, period = {}) => {
    const res = await api.get('/dashboard/summary', { params: { apartmentId, ...period } });
    return res.data;
};
