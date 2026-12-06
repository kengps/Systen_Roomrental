import axios from "axios";


export const getRoom = async (profileId, apartmentId) => {
    const res = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/listroom`, {
        params: { profileId, apartmentId }
    })
    return res.data
}
export const updatePrice = async (value) => {
    const res = await axios.put(`${import.meta.env.VITE_REACT_APP_API}/update-price`, {
        value
    })
    return res.data
}


export const updateTenancyStatus = async (value) => {

    const res = await axios.put(`${import.meta.env.VITE_REACT_APP_API}/update-tenancy/${value.tenantId}`,
        value
        // , {
        //     headers: {
        //         'Content-Type': 'application/json',
        //         'Authorization': `Bearer ${authtoken}`,
        //     },
        // }

    )
    return res.data
}
export const createTenant = async (value, authtoken) => {
    const res = await axios.post(`${import.meta.env.VITE_REACT_APP_API}/add-tenant`,
        value
        , {
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authtoken}`,
            },
        })
    return res.data
}

export const updateUnitMeter = async (value,accountId) => {


    const res = await axios.put(`${import.meta.env.VITE_REACT_APP_API}/update-unit-meter`, {
        value,
        accountId
    })
    return res.data
}

// ประวัติห้องรายเดือน
export const getRoomHistory = async (roomId) => {
    const res = await axios.get(`${import.meta.env.VITE_REACT_APP_API}/rooms/${roomId}/history`);
    if (res.data?.status && res.data.status >= 400) throw new Error(res.data.message || 'โหลดประวัติห้องไม่สำเร็จ');
    return res.data?.result;
};

export const addRoomHistory = async (roomId, body) => {
    const res = await axios.post(`${import.meta.env.VITE_REACT_APP_API}/rooms/${roomId}/history`, body);
    if (res.data?.status && res.data.status >= 400) throw new Error(res.data.message || 'บันทึกไม่สำเร็จ');
    return res.data?.result;
};
