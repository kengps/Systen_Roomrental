import {Box} from "@mui/material";
import {Button, Layout, Modal, Space, theme, Typography} from 'antd';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {useLocation, useNavigate} from 'react-router-dom';
import {useMobile} from '../../../contexts/MobileContext';


import routes, {prefetchPages} from '../../../routes';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import AppContent from './elements/antd/AppContent';
import AppFooter from './elements/antd/AppFooter';
import AppHeader from './elements/antd/AppHeader';
import AppSidebar from './elements/antd/AppSidebar';

import {toast} from 'react-toastify';
import sweetalert from 'sweetalert2';
import {developerMenuGroup, findActiveItem, menuItems as baseMenuItems} from './utilities/menuItems';
import TrialBanner from './elements/antd/TrialBanner';
import LoadingComponent from '../../LoadingSpinner/LoadingComponent';
import usePermissions from '../../permissions/usePermissions';
import {useQuery} from '@tanstack/react-query';
import {getDashboardSummary} from '../../../service/api/dashboard';
import {getRepairCounts} from '../../../service/api/repairs.js';
import {ExclamationCircleFilled, SettingOutlined} from "@ant-design/icons";

const {Sider, Content, Header, Footer} = Layout;

const FormAdmin = () => {
    const {isMobile, mobileMenuOpen, setMobileMenuOpen} = useMobile();

    const navigate = useNavigate(); // ใช้ useNavigate เพื่อเปลี่ยนเส้นทาง
    const location = useLocation();
    const {Logout, user, apartmentData, apartments, currentApartmentId, LoadApartments, SetCurrentApartment, GetDataApartment} = persistMiddleware()
    // Developer เห็นเมนูจัดการหอทดลองเพิ่ม
    const allMenuItems = String(user?.userPayLoad?.user?.role || '').trim() === 'Developer' ? [...baseMenuItems, developerMenuGroup] : baseMenuItems
    // พนักงาน: ซ่อนเมนูที่ไม่มีสิทธิ์ (ตั้งที่ จัดการผู้ใช้งาน → สิทธิ์)
    const {level: permLevel, perms} = usePermissions()
    const menuItems = useMemo(() => {
        if (!perms) return allMenuItems
        const keep = (items) => items
            .map((it) => (it.children ? {...it, children: keep(it.children)} : it))
            .filter((it) => (it.children ? it.children.length > 0 : permLevel(it.key) !== 'none'))
        return keep(allMenuItems)
    }, [allMenuItems, perms]) // eslint-disable-line react-hooks/exhaustive-deps


    // โหลดไฟล์หน้าอื่น ๆ ล่วงหน้าตอนเครื่องว่าง → กดเมนูครั้งแรกขึ้นทันที
    useEffect(() => { const t = setTimeout(prefetchPages, 1500); return () => clearTimeout(t); }, []);

    // ตรวจสอบและนำทางไปยัง /admin/home เมื่ออยู่ที่ /admin
    useEffect(() => {
        if (location.pathname === '/admin') {
            navigate('/admin/dashboard'); // เปลี่ยนไปยังหน้า Home
        }
    }, [navigate, location.pathname]);

    const userId = user?.userPayLoad?.user?.id

    // สถานะโหลดหอ: loading → ready (มีหอ) / none (ยังไม่มีหอ)
    // ใช้ตัดสินว่า "ยังไม่ได้ตั้งค่าหอ" จริงหรือแค่ยังโหลดไม่เสร็จ (กันหน้าตั้งค่าหอเด้งแว้บหลังล็อกอิน)
    const [aptStatus, setAptStatus] = useState(apartmentData?.result ? 'ready' : 'loading')

    useEffect(() => {
        if (!userId) return;
        let alive = true;
        (async () => {
            const list = await LoadApartments(userId);
            if (alive && Array.isArray(list) && list.length === 0) setAptStatus('none');
        })();
        return () => { alive = false; };
    }, [userId])

    useEffect(() => {
        if (!userId || !currentApartmentId) return;
        let alive = true;
        Promise.resolve(GetDataApartment(userId, currentApartmentId))
            .catch(() => {})
            .finally(() => { if (alive) setAptStatus('ready'); });
        return () => { alive = false; };
    }, [userId, currentApartmentId])

    const [collapsed, setCollapsed] = useState(false);
    const [openKeys, setOpenKeys] = useState([]); // Initial open key for submenu

    const {
        token: {colorBgContainer, borderRadiusLG},
    } = theme.useToken();

    const handleMenuClick = async (e) => {
        try {
            // หาเมนูที่ถูกคลิก
            const key = e.key;

            // ปิด mobile menu เมื่อคลิกเมนู
            if (isMobile) {
                setMobileMenuOpen(false);
            }

            if (missingApartment && key !== 'apartment_setting' && key !== 'logout') {
                setOpenModal(true);
                navigate('/apartment/setting', {replace: true});
                return;
            }
            // ตรวจสอบ logout ก่อน
            if (key === 'logout') {
                const confirm = await sweetalert.fire({
                    title: 'ต้องการออกจากระบบ',
                    showCloseButton: true,
                    showCancelButton: true,
                    icon: "question"
                });
                if (confirm.isConfirmed) {
                    const userId = user?.userPayLoad?.user?.id

                    // เดิมเช็ค res.status === 201 แต่ server ตอบ 200 จึงไม่เคยพาไปหน้า login
                    try {
                        await Logout(userId);
                        toast.success('ออกจากระบบแล้ว');
                    } catch (err) {
                        console.warn('logout failed:', err?.message || err);
                    } finally {
                        // โหลดหน้าใหม่ทั้งหมด: ล้างข้อมูลที่แคชไว้ของบัญชีเดิม และไปหน้าเข้าสู่ระบบแน่นอน
                        window.location.replace('/auth/login');
                    }
                }
                return; // ออกจาก function ทันทีหลังจาก logout
            }

            // ฟังก์ชันค้นหาเส้นทางจาก menuItems (เฉพาะเมื่อไม่ใช่ logout)
            const findPath = (items) => {
                for (const item of items) {
                    if (item.key === key) {
                        return item.path; // คืนค่าเส้นทางหากเจอ
                    }
                    if (item.children) {
                        const foundPath = findPath(item.children);
                        if (foundPath) return foundPath; // คืนค่าเส้นทางจาก children
                    }
                }
                return null; // หากไม่เจอ
            };
            const path = findPath(menuItems);
            if (path) {
                navigate(path); // นำทางไปยังเส้นทางที่ค้นพบ
            }
        } catch (error) {

        }
    };

    // Only allow one submenu to be open at a time
    const onOpenChange = (keys) => {


        const latestOpenKey = keys[keys.length - 1]; // Find the last opened key

        setOpenKeys(latestOpenKey ? [latestOpenKey] : []); // Set only the latest key as open, closing others
    };


    const missingApartment = useMemo(
        () => aptStatus === 'none' || (aptStatus === 'ready' && !apartmentData?.result),
        [aptStatus, apartmentData]
    );
    const loadingApartment = aptStatus === 'loading' && !apartmentData?.result;

    // ตัวนับสลิปรอตรวจบนเมนู (ใช้ query เดียวกับหน้า "ภาพรวม")
    const {data: summary} = useQuery({
        queryKey: ['dashboardSummary', currentApartmentId],
        queryFn: () => getDashboardSummary(currentApartmentId),
        enabled: !!currentApartmentId && !missingApartment,
        refetchInterval: 60_000,
    });
    // ตัวนับแจ้งซ่อมที่รอรับเรื่อง
    const {data: repairCounts} = useQuery({
        queryKey: ['repair-counts', currentApartmentId],
        queryFn: () => getRepairCounts(currentApartmentId),
        enabled: !!currentApartmentId && !missingApartment,
        refetchInterval: 60_000,
    });
    const badges = {payments: summary?.result?.pendingSlips?.count || 0, repairs: repairCounts?.open || 0};

    // ชื่อหน้าปัจจุบันบน header (จากเมนูที่ตรงกับ URL)
    const pageTitle = findActiveItem(menuItems, location.pathname)?.label;

    const sidebarProps = {
        handleMenuClick,
        menuItems,
        onOpenChange,
        openKeys,
        user,
        apartments,
        currentApartmentId,
        onApartmentChange: SetCurrentApartment,
        badges,
    };

    // ✅ กัน modal เด้งซ้ำ / กัน data กระพริบ
    const shownRef = useRef(false);
    const [openModal, setOpenModal] = useState(false);

    useEffect(() => {
        if (missingApartment) {
            // ถ้าขาดจริง → เปิด (แต่กันเปิดซ้ำ)
            if (!shownRef.current) {
                shownRef.current = true;
                setOpenModal(true);
            } else {
                setOpenModal(true);
            }
        } else {
            // ถ้ามีค่าแล้ว → ปิด และรีเซ็ตให้พร้อมครั้งหน้า
            setOpenModal(false);
            shownRef.current = false;
        }
    }, [missingApartment]);

    const goSetting = () => {
        setOpenModal(false);
        navigate('/apartment/setting');
    };

    useEffect(() => {
        if (!missingApartment) return;

        // ✅ อนุญาตให้เข้าได้เฉพาะหน้า setting
        const allowPaths = ['/apartment/setting'];

        // (ถ้าจะ allow หน้าอื่นเพิ่ม ก็ใส่ตรงนี้ เช่น profile/help)
        // const allowPaths = ['/apartment/setting', '/admin/help'];

        const isAllowed = allowPaths.some((p) => location.pathname.startsWith(p));

        if (!isAllowed) {
            navigate('/apartment/setting', {replace: true});
        }
    }, [missingApartment, location.pathname, navigate]);


    // หลังล็อกอินครั้งแรก: รอข้อมูลหอก่อนค่อยแสดงหน้า (ไม่ให้เห็นหน้าตั้งค่าหอ/หน้าว่างแว้บ ๆ)
    if (loadingApartment) {
        return <LoadingComponent text="กำลังโหลดข้อมูลหอพัก" variant="spinner" size="md"/>;
    }

    return (
        <Box sx={{display: "flex", flexDirection: "column", minHeight: "100vh"}}>
            <TrialBanner/>

            <Modal
                open={openModal}
                centered
                closable={false}
                footer={null}
                width={520}
                maskClosable={false}
                className="apartment-modal"
                maskStyle={{
                    background: 'rgba(10, 10, 20, 0.45)',
                    backdropFilter: 'blur(8px)',
                }}
            >
                <div className="apartment-modal__wrap">
                    <div className="apartment-modal__top">
                        <div className="apartment-modal__icon">
                            <ExclamationCircleFilled style={{fontSize: 22, color: '#fff'}}/>
                        </div>

                        <div style={{flex: 1}}>
                            <Typography.Title level={4} style={{margin: 0, fontWeight: 900}}>
                                ยังไม่ได้ตั้งค่าอพาร์ทเมนต์
                            </Typography.Title>
                            <Typography.Text type="secondary" style={{fontSize: 14}}>
                                กรุณาตั้งค่าอพาร์ทเมนต์ของคุณก่อนใช้งานระบบ
                            </Typography.Text>
                        </div>
                    </div>

                    <div className="apartment-modal__divider"/>

                    <div className="apartment-modal__hint">
                        <Typography.Text style={{fontSize: 14}}>
                            หลังตั้งค่าเสร็จ คุณจะเห็นชื่ออพาร์ทเมนต์บนแถบด้านบน และใช้งานเมนูทั้งหมดได้ตามปกติ
                        </Typography.Text>
                    </div>

                    <Space style={{marginTop: 18, width: '100%', justifyContent: 'flex-end'}}>
                        <Button
                            type="primary"
                            size="large"
                            icon={<SettingOutlined/>}
                            className="apartment-modal__btn"
                            onClick={goSetting}
                        >
                            ไปตั้งค่า
                        </Button>
                    </Space>
                </div>
            </Modal>


            {isMobile ? (
                // Mobile Layout: Menu on top
                <Box sx={{display: "flex", flexDirection: "column", flexGrow: 1}}>
                    {/* Mobile Sidebar (renders its own sticky header + Drawer menu) */}
                    <AppSidebar {...sidebarProps} collapsed={false}/>

                    {/* Mobile Content — offset below the sticky header */}
                    <Box sx={{
                        marginTop: '64px',
                        // เว้นที่ให้แถบเมนูล่าง
                        paddingBottom: 'calc(72px + env(safe-area-inset-bottom))',
                        flexGrow: 1,
                        minHeight: 'calc(100vh - 64px)'
                    }}>
                        <AppContent
                            colorBg={colorBgContainer}
                            borderLG={borderRadiusLG}
                            routes={routes}
                        />
                    </Box>

                    <AppFooter/>
                </Box>
            ) : (
                // Desktop Layout: Sidebar on left
                <Box sx={{display: "flex", flexGrow: 1}}>
                    <Layout>
                        <AppSidebar {...sidebarProps} collapsed={collapsed}/>
                        <Layout>
                            <AppHeader
                                setCollapsed={setCollapsed}
                                collapsed={collapsed}
                                colorBg={colorBgContainer}
                                apartmentData={apartmentData}
                                title={missingApartment ? 'กรุณาตั้งค่าอพาร์ทเมนต์ของคุณ' : pageTitle}
                            />
                            <AppContent
                                colorBg={colorBgContainer}
                                borderLG={borderRadiusLG}
                                routes={routes}
                            />
                            <AppFooter/>
                        </Layout>
                    </Layout>
                </Box>
            )}
        </Box>
    )
}

export default FormAdmin;
