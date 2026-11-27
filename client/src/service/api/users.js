import api from '.'

export const listUsers = async (params = {}) => {
    const res = await api.get('/users', {params})
    return res.data
}

export const createUser = async (data) => {
    const res = await api.post('/users', data)
    return res.data
}

export const updateUser = async (id, data) => {
    const res = await api.put(`/users/${id}`, data)
    return res.data
}

export const deleteUser = async (id) => {
    const res = await api.delete(`/users/${id}`)
    return res.data
}

export const toggleUser = async (id, enabled) => {
    const res = await api.patch(`/users/${id}/toggle`, {enabled})
    return res.data
}
export const resetPasswordTenant = async (id, newPassword) => {
    const res = await api.post(`/users/reset-password`, {id, newPassword})
    return res.data
}
