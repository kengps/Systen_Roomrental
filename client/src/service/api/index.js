import axios from "axios";

// ---------------------------------------------------------------------------
// ดึง access token ล่าสุด
// 1) localStorage 'token'  (ตั้งตอน login และตอน refresh)
// 2) zustand persist 'auth-storage' → state.user.token (สำรอง)
// ---------------------------------------------------------------------------
export const getAuthToken = () => {
    try {
        const token = localStorage.getItem('token');
        if (token) return token;
        const raw = localStorage.getItem('auth-storage');
        if (!raw) return null;
        return JSON.parse(raw)?.state?.user?.token || null;
    } catch {
        return null;
    }
};

const API_BASE = `${import.meta.env.VITE_REACT_APP_API}`;

const api = axios.create({
    baseURL: API_BASE,
    withCredentials: true // สำคัญ! เพื่อส่ง cookie refresh token
});

// endpoint ที่ห้ามพยายาม refresh เมื่อได้ 401 (เช่น รหัสผ่านผิด)
const NO_REFRESH = ['/login', '/refresh', '/logout'];
const isNoRefreshUrl = (url = '') => NO_REFRESH.some((p) => url.split('?')[0].endsWith(p));

const attachToken = (config) => {
    const token = getAuthToken();
    if (token && !config.headers?.Authorization) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
    }
    config.withCredentials = true;
    return config;
};

// ใช้ refresh ร่วมกัน ป้องกันยิง /refresh ซ้ำหลายครั้งพร้อมกัน
let refreshPromise = null;
const refreshAccessToken = () => {
    if (!refreshPromise) {
        refreshPromise = axios
            .post(`${API_BASE}/refresh`, {}, { withCredentials: true })
            .then(({ data }) => {
                localStorage.setItem('token', data.accessToken);
                return data.accessToken;
            })
            .finally(() => { refreshPromise = null; });
    }
    return refreshPromise;
};

const makeRefreshHandler = (client) => async (error) => {
    const originalRequest = error.config;
    if (
        error.response?.status === 401 &&
        originalRequest &&
        !originalRequest._retry &&
        !isNoRefreshUrl(originalRequest.url)
    ) {
        originalRequest._retry = true;
        try {
            const newToken = await refreshAccessToken();
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return client(originalRequest);
        } catch (refreshError) {
            localStorage.clear();
            window.location.href = '/auth/login';
            return Promise.reject(refreshError);
        }
    }
    return Promise.reject(error);
};

// instance `api`
api.interceptors.request.use(attachToken);
api.interceptors.response.use((r) => r, makeRefreshHandler(api));

// axios ตัว default — หลายไฟล์ใน service/api เรียก axios.get/post ตรงๆ
// จึงต้องแนบ token ให้ด้วย ไม่งั้นจะโดน 401 หลัง server บังคับ auth
axios.interceptors.request.use(attachToken);
axios.interceptors.response.use((r) => r, makeRefreshHandler(axios));

export default api;
