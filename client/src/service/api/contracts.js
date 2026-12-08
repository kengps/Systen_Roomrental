import axios from "axios";

const API = () => import.meta.env.VITE_REACT_APP_API;
const unwrap = (res, fallback) => {
    if (res.data?.status && res.data.status >= 400) throw new Error(res.data.message || fallback);
    return res.data;
};
const asError = (e, fallback) => {
    throw new Error(e?.response?.data?.message || e?.message || fallback);
};

export const listContracts = async (apartmentId, state) => {
    try {
        const res = await axios.get(`${API()}/contracts`, { params: { apartmentId, state } });
        return unwrap(res, "โหลดสัญญาไม่สำเร็จ").result;
    } catch (e) { return asError(e, "โหลดสัญญาไม่สำเร็จ"); }
};

export const getContract = async (id) => {
    try {
        const res = await axios.get(`${API()}/contracts/${id}`);
        return unwrap(res, "โหลดสัญญาไม่สำเร็จ").result;
    } catch (e) { return asError(e, "โหลดสัญญาไม่สำเร็จ"); }
};

export const renewContract = async (id, body) => {
    try {
        const res = await axios.post(`${API()}/contracts/${id}/renew`, body);
        return unwrap(res, "ต่อสัญญาไม่สำเร็จ");
    } catch (e) { return asError(e, "ต่อสัญญาไม่สำเร็จ"); }
};

export const endContract = async (id, body) => {
    try {
        const res = await axios.post(`${API()}/contracts/${id}/end`, body);
        return unwrap(res, "บันทึกไม่สำเร็จ");
    } catch (e) { return asError(e, "บันทึกไม่สำเร็จ"); }
};

export const createContract = async (tenantId, body) => {
    try {
        const res = await axios.post(`${API()}/tenants/${tenantId}/contracts`, body);
        return unwrap(res, "สร้างสัญญาไม่สำเร็จ");
    } catch (e) { return asError(e, "สร้างสัญญาไม่สำเร็จ"); }
};

export const getContractSettings = async (apartmentId) => {
    try {
        const res = await axios.get(`${API()}/contract-settings`, { params: { apartmentId } });
        return unwrap(res, "โหลดการตั้งค่าไม่สำเร็จ").result;
    } catch (e) { return asError(e, "โหลดการตั้งค่าไม่สำเร็จ"); }
};

export const saveContractSettings = async (body) => {
    try {
        const res = await axios.put(`${API()}/contract-settings`, body);
        return unwrap(res, "บันทึกไม่สำเร็จ");
    } catch (e) { return asError(e, "บันทึกไม่สำเร็จ"); }
};
