import axios from 'axios';

const API = () => import.meta.env.VITE_REACT_APP_API;
const call = async (fn, fallback) => {
    try {
        const res = await fn();
        if (res.data && Number(res.data.status) >= 400) throw new Error(res.data.message || fallback);
        return res.data;
    } catch (e) {
        throw new Error(e?.response?.data?.message || e?.message || fallback);
    }
};

export const getMyPermissions = async () => (await call(() => axios.get(`${API()}/my-permissions`), 'โหลดสิทธิ์ไม่สำเร็จ')).result;
export const getUserPermissions = async (id) => (await call(() => axios.get(`${API()}/users/${id}/permissions`), 'โหลดสิทธิ์ไม่สำเร็จ')).result;
export const saveUserPermissions = (id, permissions) => call(() => axios.put(`${API()}/users/${id}/permissions`, { permissions }), 'บันทึกสิทธิ์ไม่สำเร็จ');
