import api from '.';

// ข้อมูลสรุปหน้า "ภาพรวม" ของแอดมิน → { status, message, result: {...} }
export const getDashboardSummary = async (apartmentId) => {
    const res = await api.get('/dashboard/summary', { params: { apartmentId } });
    return res.data;
};
