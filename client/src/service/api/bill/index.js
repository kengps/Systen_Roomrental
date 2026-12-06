import axios from "axios";

const getToken = () => {
    let token = localStorage.getItem('token');
    if (!token) {
        try {
            const parsed = JSON.parse(localStorage.getItem('auth-storage') || '{}');
            token = parsed?.state?.token;
        } catch (error) {
            return null;
        }
    }
    return token;
};



// month/year (พ.ศ.) = รอบบิล → server ส่งอัตราค่าน้ำ/ไฟและราคาค่าบริการ "ของรอบนั้น" กลับมา
export const getDataBill = async (accountId, apartmentId, month, year) => {
    const token = getToken();

    const re = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/data-billing/${accountId}`, {
        params: { apartmentId, month, year },
        withCredentials: true,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` })
        }
    })

    return re.data
}

export const getBilling = async (accountId, month, year, apartmentId) => {
    const token = getToken();

    const re = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/billing/${accountId}`, {
        params: { month: month, year: year, apartmentId },
        withCredentials: true,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` })
        }
    })

    return re.data
}


export const createBilling = async (value) => {

    const re = await axios.post(`${import.meta.env.VITE_REACT_APP_API}/billing`, value)

    return re.data

}
// --- Updated API function ---
// extra: { by: 'period' | 'paid', status: 'waiting' }
export const getListPayments = async (accountId, page = 1, limit = 10, from = null, to = null, apartmentId = null, extra = {}) => {
    const token = getToken();
    const params = new URLSearchParams({
        page: page,
        limit: limit,
    });

    if (from) params.append('from', from);
    if (to) params.append('to', to);
    if (apartmentId) params.append('apartmentId', apartmentId);
    if (extra.by) params.append('by', extra.by);
    if (extra.status) params.append('status', extra.status);

    const response = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/payments/${accountId}?${params}`, {
        withCredentials: true,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` })
        }
    });
    return response.data;


};
export const confirmPayment = async (value) => {

    const response = await axios.post(`${import.meta.env.VITE_REACT_APP_API}/payments/confirm`, value)

    return response.data;


};

// ยกเลิกการยืนยันการชำระ (เฉพาะเจ้าของหอ) — server ตอบ status ใน body
export const reversePayment = async (paymentId, reason) => {
    const token = getToken();
    const res = await axios.post(`${import.meta.env.VITE_REACT_APP_API}/payments/${paymentId}/reverse`, { reason }, {
        withCredentials: true,
        headers: { ...(token && { Authorization: `Bearer ${token}` }) },
    }).catch((e) => { if (e?.response?.data?.message) e.message = e.response.data.message; throw e; });
    if (res?.data && Number(res.data.status) >= 400) throw new Error(res.data.message || 'ยกเลิกไม่สำเร็จ');
    return res.data;
};

// ตรวจลายเซ็นบิล (ไม่ระบุหอ = ทั้งระบบ สำหรับ Developer)
export const scanBillIntegrity = async (apartmentId) => {
    const token = getToken();
    const res = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/bill-integrity`, {
        params: apartmentId ? { apartmentId } : {},
        withCredentials: true,
        headers: { ...(token && { Authorization: `Bearer ${token}` }) },
    }).catch((e) => { if (e?.response?.data?.message) e.message = e.response.data.message; throw e; });
    if (res?.data && Number(res.data.status) >= 400) throw new Error(res.data.message || 'ตรวจไม่สำเร็จ');
    return res.data?.data;
};

export const canclePayment = async (value) => {

    const response = await axios.patch(`${import.meta.env.VITE_REACT_APP_API}/payments/cancel/${value.paymentId}`, value)

    return response.data;


};
// ---- ดึงบิลกลับ → แก้ไข → ส่งใหม่ ----
// ใช้ axios ตัว default (มี interceptor แนบ token ให้แล้วใน service/api/index.js)
const API = `${import.meta.env.VITE_REACT_APP_API}`;

// server บางจุดตอบ HTTP 200 แต่ใส่ error ไว้ใน body ({ status: 500, message }) → ถือเป็น error
const unwrap = (res) => {
    const d = res?.data;
    if (d && Number(d.status) >= 400) {
        const err = new Error(d.message || 'เกิดข้อผิดพลาด');
        err.response = { status: Number(d.status), data: d };
        throw err;
    }
    return d;
};

export const recallBill = async (billId, reason) =>
    unwrap(await axios.post(`${API}/bills/${billId}/recall`, { reason }));

export const updateRecalledBill = async (billId, payload) =>
    unwrap(await axios.put(`${API}/bills/${billId}`, payload));

export const resendBill = async (billId) =>
    unwrap(await axios.post(`${API}/bills/${billId}/resend`, {}));

// ยกเลิกบิล (เช่น ผู้เช่าย้ายออกโดยไม่ชำระ) — ยอดค้างถูกบันทึกเป็นหนี้สูญ
export const cancelBill = async (billId, reason) =>
    unwrap(await axios.post(`${API}/bills/${billId}/cancel`, { reason }));

// ลด/ยกเว้นค่าปรับของบิล (0 ถึงค่าปรับตามเงื่อนไข)
export const adjustLateFee = async (billId, amount, reason) =>
    unwrap(await axios.patch(`${API}/bills/${billId}/late-fee`, { amount, reason }));
