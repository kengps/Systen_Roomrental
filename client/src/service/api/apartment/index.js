import axios from "axios";

/**
 * ดึง token จาก localStorage
 * ลองดึงจาก localStorage.getItem('token') ก่อน
 * ถ้าไม่มี ให้ลองดึงจาก auth-storage (zustand persist)
 */
const getToken = () => {
    // ลองดึงจาก localStorage.getItem('token') ก่อน
    let token = localStorage.getItem('token');

    // ถ้าไม่มี token ใน localStorage ให้ลองดึงจาก auth-storage (zustand persist)
    if (!token) {
        try {
            const authStorage = localStorage.getItem('auth-storage');
            if (authStorage) {
                const parsed = JSON.parse(authStorage);
                token = parsed?.state?.token;
            }
        } catch (error) {
            console.error('Error parsing auth-storage:', error);
        }
    }

    return token;
};

// server ตอบ HTTP 200 แม้ผิดพลาด (status อยู่ใน body) → โยน error ให้หน้าเว็บแจ้งเตือนได้
const unwrapBody = (res) => {
    const d = res?.data;
    if (d && Number(d.status) >= 400) {
        const err = new Error(d.message || 'บันทึกไม่สำเร็จ');
        err.response = { status: Number(d.status), data: d };
        throw err;
    }
    return d;
};
const authHeaders = () => {
    const token = getToken();
    return { withCredentials: true, headers: { ...(token && { Authorization: `Bearer ${token}` }) } };
};


export const addressApartmant = async (value) => {

    const token = getToken();
    const res = await axios.post(`${import.meta.env.VITE_REACT_APP_API}/apartment-address`, value, {
        withCredentials: true, // ส่ง cookie (refreshToken) อัตโนมัติ
        headers: { ...(token && { Authorization: `Bearer ${token}` }) },
    })
    // server ตอบ HTTP 200 แม้ผิดพลาด (status อยู่ใน body) → โยน error ให้หน้าเว็บแจ้งเตือนได้
    const d = res?.data;
    if (d && Number(d.status) >= 400) throw new Error(d.message || 'บันทึกไม่สำเร็จ');
    return d


}

export const getDataApartment = async (profileId, apartmentId) => {
    const token = getToken();

    const re = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/apartment`, {
        params: { profileId, apartmentId },
        withCredentials: true,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` })
        }
    })

    return re
}

export const listApartments = async (accountId) => {
    const token = getToken();

    const re = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/apartments`, {
        params: { accountId },
        withCredentials: true,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` })
        }
    });

    return re.data;
};

export const getApartmentById = async (accountId, apartmentId) => {
    const token = getToken();

    const re = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/apartments/${apartmentId}`, {
        params: { accountId },
        withCredentials: true,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` })
        }
    });

    return re.data;
};

export const createApartment = async (value) => {
    const token = getToken();

    const re = await axios.post(`${import.meta.env.VITE_REACT_APP_API}/apartments`, value, {
        withCredentials: true,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` })
        }
    });

    return re.data;
};
export const getTenants = async (accountId, { page = 1, limit = 10, status, apartmentId } = {}) => {
    const token = getToken();
    const re = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/get-tenant`, {
        params: { accountId, page, limit, status, apartmentId },
        withCredentials: true,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` })
        }
    });
    return re.data;
};

// effective: 'next' = มีผลบิลเดือนหน้า (ค่าเริ่มต้น), 'current' = บิลเดือนนี้
export const addMeters = async (value) =>
    unwrapBody(await axios.post(`${import.meta.env.VITE_REACT_APP_API}/add-meter`, value, authHeaders()));

export const getMeters = async (accountId, apartmentId) => {
    const token = getToken();

    const re = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/get-meter`, {
        params: { accountId, apartmentId },
        withCredentials: true,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` })
        }
    })

    return re.data.data
}

export const addServices = async (value) =>
    unwrapBody(await axios.post(`${import.meta.env.VITE_REACT_APP_API}/add-services`, value, authHeaders()));

// แก้ค่าบริการ (ราคาใหม่มีผลตามรอบที่เลือก: effective = 'next' | 'current')
export const updateService = async (serviceId, value) =>
    unwrapBody(await axios.put(`${import.meta.env.VITE_REACT_APP_API}/services/${serviceId}`, value, authHeaders()));

export const deleteService = async (serviceId) =>
    unwrapBody(await axios.delete(`${import.meta.env.VITE_REACT_APP_API}/services/${serviceId}`, authHeaders()));

export const getServices = async (accountId, apartmentId) => {
    const token = getToken();

    const re = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/get-services`,
        {
            params: { accountId, apartmentId },
            withCredentials: true,
            headers: {
                ...(token && { Authorization: `Bearer ${token}` })
            }
        }
    )

    return re.data
}

export const addServiceUsageTenant = async (tenantId, value) => {

    const re = await axios.post(`${import.meta.env.VITE_REACT_APP_API}/tenants/${tenantId}/services`,
        value
    )

    return re
}
export const deleteServiceUsage = async (value) => {

    const re = await axios.patch(`${import.meta.env.VITE_REACT_APP_API}/tenants/${value.tenantId}/serviceUsage/${value.serviceUsageId}`,
    )

    return re
}


export const createBankAccount = async (value) =>
    unwrapBody(await axios.post(`${import.meta.env.VITE_REACT_APP_API}/bank-account`, value, authHeaders()));

export const updateBankAccount = async (bankId, value) =>
    unwrapBody(await axios.put(`${import.meta.env.VITE_REACT_APP_API}/bank-account/${bankId}`, value, authHeaders()));

export const listBankAccount = async (accountId, apartmentId) => {
    const token = getToken();
    const re = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/bank-account/${accountId}`, {
        params: { apartmentId },
        withCredentials: true,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` })
        }
    })
    return re.data
}


export const deleteBankAccount = async (bankId) =>
    unwrapBody(await axios.delete(`${import.meta.env.VITE_REACT_APP_API}/bank-account/${bankId}`, authHeaders()));

export const checkSlip = async (values) => {

    const re = await axios.post(`${import.meta.env.VITE_REACT_APP_API}/checkslip`, values)

    return re.data
}

// รูปหน้า login: ใช้ชื่อลิงก์หอ (slug จาก ?h=) ก่อน ไม่มีค่อยใช้ domain
export const getImageLogo = async (domainName, slug) => {
    const re = await axios.post(`${import.meta.env.VITE_REACT_APP_API}/image-logo`, {domainName, slug})
    return re.data
}

export const sendMessage = async (data) => {
    // ดึง token จาก function
    const token = getToken();

    const re = await axios.post(`${import.meta.env.VITE_REACT_APP_API}/send-message`, data, {
        withCredentials: true, // ส่ง cookie (refreshToken) อัตโนมัติ
        headers: {
            ...(token && {'Authorization': `Bearer ${token}`}) // ส่ง Bearer token ใน header
        }
    })
    return re.data
}