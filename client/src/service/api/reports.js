import axios from 'axios';

/** รายงานสรุป: รอบบิล / รายรับแยกบัญชี / รายการรับชำระ (from, to = 'YYYY-MM') */
export const getReportSummary = async (apartmentId, from, to) => {
    try {
        const res = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/reports/summary`, { params: { apartmentId, from, to } });
        if (res.data && Number(res.data.status) >= 400) throw new Error(res.data.message || 'โหลดรายงานไม่สำเร็จ');
        return res.data.result;
    } catch (e) {
        throw new Error(e?.response?.data?.message || e?.message || 'โหลดรายงานไม่สำเร็จ');
    }
};
