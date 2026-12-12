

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
            // ใช้ผลล็อกอินที่ได้มาแล้ว (เช่น เข้าระบบผ่าน LINE) — รูปแบบเดียวกับ /login
            applyLogin: (data) => {
                set({ user: data, isAuthenticated: true, token: data.token, expirationTime: null });
                localStorage.setItem('userId', data.userPayLoad.user.id);
                if (data.token) localStorage.setItem('token', data.token);
                localStorage.setItem('isOnline', 1);
                return data;
            },
            Login: async (value) => {
                const response = await logged(value);

                // access token อายุ 15 นาที ต่ออายุอัตโนมัติผ่าน /refresh (service/api/index.js)
                // อายุ session จริงคุมที่ server: ผู้เช่า 30 วัน / เจ้าของ-แอดมิน 7 วัน และว่างเกิน 24 ชม. หลุด
                // (เดิมตั้ง setTimeout logout 2 ชม. ซึ่งรีเฟรชหน้าก็ข้ามได้ และเตะคนที่ยังใช้งานอยู่)
                const token = response.data.token;

                set({
                    user: response.data,
                    isAuthenticated: true,
                    token: token,
                    expirationTime: null
                });
                localStorage.setItem('userId', response.data.userPayLoad.user.id)
                if (token) localStorage.setItem('token', token)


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
