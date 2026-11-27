import { Button, ConfigProvider, Result } from 'antd';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import persistMiddleware from '../../service/zustand/middleware/persistMiddleware';

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

// หน้าไม่พบ — ปุ่มกลับหน้าแรกตาม role
// (เดิมเช็ค role === 'admin' ซึ่งไม่มีในระบบ ทำให้เจ้าของหอถูกส่งไปหน้าผู้เช่า)
const PageNotFound = () => {
    const { user, isAuthenticated } = persistMiddleware();
    const navigate = useNavigate();

    const goHome = () => {
        if (!isAuthenticated) return navigate('/auth/login');
        const role = user?.userPayLoad?.user?.role;
        navigate(role === 'User' ? '/member/homepage' : '/admin/dashboard');
    };

    return (
        <ConfigProvider theme={{ token: { colorPrimary: '#4F46E5', borderRadius: 12, fontFamily: FONT, controlHeight: 44 } }}>
            <Result
                status="404"
                title="ไม่พบหน้านี้"
                subTitle="หน้าที่คุณเปิดอาจถูกย้ายหรือไม่มีอยู่"
                extra={<Button type="primary" onClick={goHome} style={{ fontWeight: 600 }}>กลับหน้าแรก</Button>}
            />
        </ConfigProvider>
    );
};

export default PageNotFound;
