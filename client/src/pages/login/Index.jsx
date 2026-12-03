import { setManifestForRole } from '../../pwa';
import { useEffect, useState, useRef } from 'react';

import LoginForm from '../../components/form/login/LoginForm';

import { toast } from 'react-toastify';



import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import persistMiddleware from '../../service/zustand/middleware/persistMiddleware';

import room_bg from '../../img/room.jpeg'
import bg from '../../img/pattern_h.png'
import { getImageLogo } from '../../service/api/apartment';

const IndexForm = () => {
    const navigate = useNavigate();
    // const { Login } = storeAuth();
    const Login2 = persistMiddleware((state) => state.Login)
    const { Login, isAuthenticated, user, GetDataApartment } = persistMiddleware();

    const domainName = window.location.hostname
    // หอที่ไม่มี domain ของตัวเอง: เข้าผ่าน /auth/login?h=<ชื่อลิงก์หอ> แล้วจำไว้ (เปิดครั้งหน้า/PWA ไม่ต้องมี ?h=)
    const brandSlug = (() => {
        const q = new URLSearchParams(window.location.search).get('h');
        try {
            if (q) localStorage.setItem('loginSlug', q.trim().toLowerCase());
            return (q || localStorage.getItem('loginSlug') || '').trim().toLowerCase();
        } catch { return (q || '').trim().toLowerCase(); }
    })()
    const origin = window.location.origin



    const [loadings, setLoadings] = useState(false)
    const [loginError, setLoginError] = useState('')
    const [imgBg, setImgBg] = useState(room_bg)


    const userId = user?.userPayLoad?.user?.id

    const checkStatusAuth = async () => {
        const authStorage = localStorage.getItem('auth-storage');


        if (isAuthenticated) {

            if (user.userPayLoad.user.role === 'User') {
                navigate('/member/homepage')
            } else {
                navigate('/admin/dashboard')
            }
        }

    }

    const hasFetchedLogo = useRef(false)
    useEffect(() => {
        if (hasFetchedLogo.current) return; // guard StrictMode double-invoke
        hasFetchedLogo.current = true;

        const cacheKey = `logo:${brandSlug || domainName}`
        const cachedImg = sessionStorage.getItem(cacheKey)
        if (cachedImg) {
            setImgBg(cachedImg)
            return
        }

        const fetchImageLogo = async () => {
            const response = await getImageLogo(domainName, brandSlug)
            if (response && response.img) {
                setImgBg(response.img)
                sessionStorage.setItem(cacheKey, response.img)
            }
        }
        fetchImageLogo()
    }, [domainName, brandSlug])

    //0 check Status Login (รันครั้งเดียวตอน mount เพื่อ redirect ถ้าล็อกอินค้างอยู่)
    useEffect(() => {
        setManifestForRole(''); // PWA: หน้า login ใช้ manifest กลาง
        checkStatusAuth();
    }, [])

    useEffect(() => {
        if (user) {
            Promise.resolve(GetDataApartment(userId)).catch((error) => {
                console.warn('apartment data skipped:', error?.message || error);
            });
        }
    }, [user])


    //1 login โดยการใช้ useForm
    const { register, handleSubmit, formState: { errors }, } = useForm();




    //2 ทำการตรวจสอบ Role
    const checkLevelRole = async (data) => {


        try {

            if (data.user.role === 'User') {
                navigate('/member/homepage')
            } else if (data.user.role === 'admin') {
                navigate('/admin/homepage')
            } else {

                navigate('/admin/dashboard')

            }
        } catch (error) {


        }

    }

    const onSubmit = async (value) => {

        setLoadings(true)
        setLoginError('')
        try {

            const response = await Login(value);


            // toast.success(response.messages)

            // อายุ session คุมที่ server (ดู server/adapters/services/session.js)
            localStorage.setItem("token", response.token);
            localStorage.setItem('isOnline', 1);


            checkLevelRole(response.userPayLoad)


        } catch (error) {
            // เดิมอ่าน error.response.data ตรงๆ → พังเมื่อเชื่อมต่อ server ไม่ได้ (ไม่มี response)
            const status = error?.response?.status;
            const msg = error?.response?.data?.message;
            if (!error?.response) {
                setLoginError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง');
            } else if (status === 400 || status === 401) {
                setLoginError('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
            } else if (status === 403) {
                setLoginError('บัญชีนี้ถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลหอพัก');
            } else {
                setLoginError(msg || 'เข้าสู่ระบบไม่สำเร็จ');
            }
        } finally {
            setLoadings(false);
        }
    }

    return (
        <LoginForm register={register} handleSubmit={handleSubmit} onSubmit={onSubmit} errors={errors} loadings={loadings} imgBg={imgBg} errorMessage={loginError} />
    );
};

export default IndexForm;
