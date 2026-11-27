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



export const getDataBill = async (accountId, apartmentId) => {
    const token = getToken();

    const re = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/data-billing/${accountId}`, {
        params: { apartmentId },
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
export const getListPayments = async (accountId, page = 1, limit = 10, from = null, to = null, apartmentId = null) => {
    const token = getToken();
    const params = new URLSearchParams({
        page: page,
        limit: limit,
    });

    if (from) params.append('from', from);
    if (to) params.append('to', to);
    if (apartmentId) params.append('apartmentId', apartmentId);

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

export const canclePayment = async (value) => {

    const response = await axios.patch(`${import.meta.env.VITE_REACT_APP_API}/payments/cancel/${value.paymentId}`, value)

    return response.data;


};