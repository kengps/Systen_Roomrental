

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getDataApartment, listApartments } from '../../api/apartment';
import { logged, logouted } from '../../api/login_register';


const persistMiddleware = create(
    persist(
        (set, get) => ({
            isAuthenticated: false,
            user: '',
            token: '',
            expirationTime: null,
            apartmentData: '',
            apartments: [],
            currentApartmentId: null,
            Login: async (value) => {
                const response = await logged(value);

                const token = response.data.token; // Assuming your API returns a token
                const expiresIn = 2 * 60 * 60 * 1000; // 1 hour in milliseconds
                const expirationTime = Date.now() + expiresIn;

                set({
                    user: response.data,
                    isAuthenticated: true,
                    token: token,
                    expirationTime: expirationTime
                });
                localStorage.setItem('userId', response.data.userPayLoad.user.id)
                if (token) localStorage.setItem('token', token)
                // Set timeout to automatically logout after token expires
                setTimeout(() => {
                    get().Logout();
                }, expiresIn);


                return response.data;
            },
            Logout: async (userId) => {
                const res = await logouted(userId);
                set({ user: '', isAuthenticated: false, token: '', expirationTime: null, apartmentData: '' });
                localStorage.clear();
                return res

            },
            clearLocalStorage: async (userId) => {
                set({ user: '', isAuthenticated: false, token: '', expirationTime: null });
                localStorage.clear();
            },
            checkTokenExpiration: () => {
                const expirationTime = get().expirationTime;
                if (expirationTime && Date.now() > expirationTime) {
                    get().Logout(); // Auto logout if token has expired
                }
            },
            GetDataApartment: async (profileId, apartmentId) => {
                const res = await getDataApartment(profileId, apartmentId)

                set({ apartmentData: res.data || res })
            },
            LoadApartments: async (accountId) => {
                try {
                    const result = await listApartments(accountId);
                    const apartments = Array.isArray(result?.result)
                        ? result.result
                        : Array.isArray(result?.data) ? result.data : [];
                    const id = apartments[0]?._id || null;
                    set({ apartments, currentApartmentId: id });
                    return apartments;
                } catch (error) {
                    console.error('LoadApartments failed', error);
                    set({ apartments: [], currentApartmentId: null });
                    return [];
                }
            },
            SetCurrentApartment: (apartmentId) => {
                set({ currentApartmentId: apartmentId });
            }
        }),
        {
            name: 'auth-storage',
            getStorage: () => localStorage // Use localStorage
        }
    ),
);

export default persistMiddleware;
