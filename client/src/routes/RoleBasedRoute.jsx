import {Outlet, useNavigate} from 'react-router-dom';
import persistMiddleware from '../service/zustand/middleware/persistMiddleware';
import {useEffect, useState} from 'react';
import {currentAdmin} from '../service/api/login_register';
import LoadingComponent from '../components/LoadingSpinner/LoadingComponent';

const RoleBasedRoute = () => {
    const {user} = persistMiddleware();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [ok, setOk] = useState(false);

    useEffect(() => {
        const checkRole = async () => {
            if (user && user.token) {
                try {
                    if (user.role === 'Admin' || user.role === 'Developer' || user.role === 'Owner') {
                        const res = await currentAdmin(user.token);
                    }
                    // ถ้าเป็น user จะมี logic ตรวจสิทธิ์ของ user เอง เช่น call currentUser()
                    setOk(true);
                } catch (err) {
                    setOk(false);
                    navigate('/login', {replace: true});
                } finally {
                    setLoading(false);
                }
            } else {
                navigate('/login', {replace: true});
            }
        };

        checkRole();
    }, [user]);

    if (loading) return <LoadingComponent
        text="กำลังโหลด"
        variant="spinner"
        size="md"
    />;
    return ok ? <Outlet/> : <LoadingComponent
        text="กำลังโหลด"
        variant="spinner"
        size="md"
    />;
};

export default RoleBasedRoute;
