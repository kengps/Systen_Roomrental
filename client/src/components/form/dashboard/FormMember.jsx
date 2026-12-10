import { Box } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { Layout, theme } from 'antd';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AppContent from './elements/antd/AppContent';
import AppFooter from './elements/antd/AppFooter';
import AppHeader from './elements/antd/AppHeader';
import AppSidebar from './elements/antd/AppSidebar';
import AnnouncementMarquee from '../../announcements/AnnouncementMarquee';

import sweetalert from 'sweetalert2';
import { useMobile } from '../../../contexts/MobileContext';
import { listBillingTenant } from '../../../service/api/tenants/informations.api';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import { menuItemsUser } from './utilities/menuItems';

// บิลที่ผู้เช่ายังต้องชำระ (ไม่นับที่ส่งสลิปแล้วรอตรวจ / ชำระแล้ว / ยกเลิก)
const NEEDS_PAYMENT = ['pending', 'unpaid', 'overdue', 'partial', 'outstanding', 'rejected'];

const MOBILE_TOP = 64;
const MOBILE_BOTTOM = 76;

const FormMember = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { isMobile } = useMobile();
    const { Logout, user, apartmentData } = persistMiddleware();

    const [collapsed, setCollapsed] = useState(false);
    const [openKeys, setOpenKeys] = useState([]);
    const { token: { colorBgContainer, borderRadiusLG } } = theme.useToken();
    const userId = user?.userPayLoad?.user?.id;

    useEffect(() => {
        if (location.pathname === '/member') {
            navigate('/member/homepage');
        }
    }, [navigate, location.pathname]);

    // ตัวนับบนเมนู "ชำระค่าเช่า" — ใช้ query key เดียวกับหน้า PayMent / History จึงไม่ยิงซ้ำ
    const { data: bills } = useQuery({
        queryKey: ['listBilling', userId],
        queryFn: () => listBillingTenant(userId),
        select: (res) => res?.data?.result || [],
        enabled: !!userId,
        refetchInterval: 120_000,
    });
    const badges = {
        bills: (bills || []).filter((b) => NEEDS_PAYMENT.includes(String(b.status || '').trim())).length,
    };

    const handleMenuClick = async (e) => {
        const key = e.key;

        if (key === 'logout') {
            const confirm = await sweetalert.fire({
                title: 'ออกจากระบบ?',
                showCancelButton: true,
                confirmButtonText: 'ออกจากระบบ',
                cancelButtonText: 'ยกเลิก',
                icon: 'question',
            });
            if (confirm.isConfirmed) {
                try {
                    await Logout(userId);
                } finally {
                    // โหลดหน้าใหม่ทั้งหมด: ล้างข้อมูลที่แคชไว้ของบัญชีเดิม และไปหน้าเข้าสู่ระบบแน่นอน
                    window.location.replace('/auth/login');
                }
            }
            return;
        }

        const findPath = (items) => {
            for (const it of items) {
                if (it.key === key) return it.path;
                if (it.children) {
                    const found = findPath(it.children);
                    if (found) return found;
                }
            }
            return null;
        };
        const path = findPath(menuItemsUser);
        if (path) navigate(path);
    };

    const onOpenChange = (keys) => {
        const latest = keys[keys.length - 1];
        setOpenKeys(latest ? [latest] : []);
    };

    const sidebarProps = {
        handleMenuClick,
        menuItems: menuItemsUser,
        onOpenChange,
        openKeys,
        user,
        badges,
    };

    // มือถือ: แถบบน + แถบเมนูล่าง (fixed) → เว้นที่ให้เนื้อหาไม่โดนบัง
    if (isMobile) {
        return (
            <Box sx={{ minHeight: '100vh', background: '#F4F5F9' }}>
                <AppSidebar {...sidebarProps} collapsed={false} />
                <Box sx={{ pt: `${MOBILE_TOP}px`, pb: `${MOBILE_BOTTOM}px` }}>
                    <AnnouncementMarquee />
                    <AppContent colorBg={colorBgContainer} borderLG={borderRadiusLG} />
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
            <Box sx={{ display: 'flex', flexGrow: 1 }}>
                <Layout>
                    <AppSidebar {...sidebarProps} collapsed={collapsed} />
                    <Layout>
                        <AppHeader
                            setCollapsed={setCollapsed}
                            collapsed={collapsed}
                            colorBg={colorBgContainer}
                            apartmentData={apartmentData}
                            title={apartmentData?.result?.apartmentName || 'ระบบห้องเช่า'}
                        />
                        <AnnouncementMarquee />
                        <AppContent colorBg={colorBgContainer} borderLG={borderRadiusLG} />
                        <AppFooter />
                    </Layout>
                </Layout>
            </Box>
        </Box>
    );
};

export default FormMember;
