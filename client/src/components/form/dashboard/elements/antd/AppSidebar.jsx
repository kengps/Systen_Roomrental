import ThemePicker from '../../../../common/ThemePicker';
import {DownloadOutlined, LogoutOutlined, MenuOutlined, PlusOutlined} from '@ant-design/icons';
import {Button, ConfigProvider, Drawer, Layout, Menu, Select, Tooltip} from 'antd';
import React, {startTransition, useEffect, useMemo} from 'react';
import {useLocation} from 'react-router-dom';
import {useMobile} from '../../../../../contexts/MobileContext';
import {findActiveItem, flattenMenu} from '../../utilities/menuItems';
import {setManifestForRole} from '../../../../../pwa';
import {useInstallApp} from '../../../../common/InstallAppGuide';

const {Sider} = Layout;

const SIDEBAR_WIDTH = 264;
const SIDEBAR_COLLAPSED_WIDTH = 80;
const MOBILE_HEADER_HEIGHT = 64;

/* ------------------------------------------------------------------ */
/* Design tokens (ตาม STYLE_GUIDE.md)                                  */
/* ------------------------------------------------------------------ */
const C = {
    ink: '#0F172A',
    raised: '#1E2A4A',
    text: '#FFFFFF',
    muted: '#A5B0C6',
    primary: '#4F46E5',
    primaryTint: '#C7D2FE',
    icon: '#A5B4FC',
    danger: '#FB7185',
};

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

// ธีมเมนูเฉพาะใน sidebar — ไม่กระทบส่วนอื่นของแอป
// แถบล่างของเจ้าของหอบนมือถือ (เรียงตามความถี่ที่ใช้)
const OWNER_TAB_KEYS = ['dashboard', 'payments', 'billing', 'repairs'];
const OWNER_TAB_SHORT = {dashboard: 'ภาพรวม', payments: 'ตรวจชำระ', billing: 'ออกบิล', repairs: 'แจ้งซ่อม'};

const menuTheme = {
    token: {fontFamily: FONT, colorPrimary: C.primary},
    components: {
        Menu: {
            darkItemBg: 'transparent',
            darkSubMenuItemBg: 'transparent',
            darkPopupBg: C.ink,
            darkItemColor: C.muted,
            darkItemHoverBg: 'rgba(255,255,255,0.06)',
            darkItemHoverColor: C.text,
            darkItemSelectedBg: C.raised,
            darkItemSelectedColor: C.text,
            darkGroupTitleColor: C.muted,
            groupTitleFontSize: 12,
            itemBorderRadius: 12,
            itemHeight: 44,
            itemMarginInline: 12,
            itemMarginBlock: 2,
            iconSize: 18,
            collapsedIconSize: 20,
            fontSize: 15,
        },
        Select: {
            colorBgContainer: C.raised,
            colorBorder: C.raised,
            colorText: C.text,
            colorTextPlaceholder: C.muted,
            optionSelectedBg: '#EEF0FF',
        },
    },
};

const css = `
.as-scroll { scrollbar-width: thin; scrollbar-color: ${C.raised} transparent; }
.as-scroll::-webkit-scrollbar { width: 6px; }
.as-scroll::-webkit-scrollbar-thumb { background: ${C.raised}; border-radius: 3px; }
.as-root .ant-menu-item-group-title { padding: 16px 24px 6px !important; font-weight: 600; letter-spacing: .3px; }
.as-root .ant-menu-inline-collapsed .ant-menu-item-group-title { padding: 12px 0 4px !important; text-align: center; font-size: 0 !important; }
.as-root .ant-menu-inline-collapsed .ant-menu-item-group-title::after { content: ''; display: block; height: 1px; margin: 0 20px; background: ${C.raised}; }
.as-root .ant-menu-item-selected { font-weight: 600; }
.as-root .ant-menu-item-selected .anticon { color: ${C.icon}; }
.as-badge { margin-left: auto; min-width: 22px; height: 22px; padding: 0 6px; box-sizing: border-box; border-radius: 999px;
  background: ${C.danger}; color: ${C.ink}; font-size: 12px; font-weight: 700; line-height: 22px; text-align: center; }
.as-label { display: flex; align-items: center; gap: 8px; width: 100%; }
.as-apt .ant-select-selector { border-radius: 12px !important; height: 44px !important; align-items: center; }
.as-apt .ant-select-selection-item { font-weight: 600; }
.as-apt .ant-select-arrow { color: ${C.muted}; }
.as-icon-btn { transition: background .15s ease, color .15s ease; }
.as-icon-btn:hover { background: rgba(255,255,255,0.08) !important; color: #fff !important; }
.as-logout:hover { background: rgba(251,113,133,0.12) !important; color: ${C.danger} !important; }
.as-compact .ant-menu-item-group-title { padding-top: 10px !important; padding-bottom: 4px !important; }
.as-tab { flex: 1; min-height: 56px; border: 0; background: transparent; font: inherit; cursor: pointer;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  font-size: 12px; color: #5B6478; position: relative; border-radius: 12px; }
.as-tab[aria-current="page"] { color: ${C.primary}; font-weight: 600; }
.as-tab .anticon { font-size: 22px; }
.as-tab-badge { position: absolute; top: 4px; left: calc(50% + 6px); min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box;
  border-radius: 999px; background: #BE123C; color: #fff; font-size: 11px; font-weight: 700; line-height: 18px; text-align: center; }
.as-tabbar .as-tab:focus-visible { outline: 3px solid #C7D2FE; outline-offset: -3px; }
.as-root button:focus-visible, .as-root .ant-menu-item:focus-visible, .as-mobile-bar button:focus-visible {
  outline: 2px solid ${C.icon}; outline-offset: 2px; }
`;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
// ชื่อ role ภาษาไทยสำหรับแสดงผล
const ROLE_TH = {User: 'ผู้เช่า', Owner: 'เจ้าของหอพัก', Admin: 'ผู้ดูแล', Developer: 'Developer'};
const roleLabel = (role) => ROLE_TH[String(role || '').trim()] || role;

const resolveUserData = (user) => {
    if (user?.userPayLoad?.user) {
        return {username: user.userPayLoad.user.username, role: user.userPayLoad.user.role};
    }
    try {
        const store = JSON.parse(localStorage.getItem('auth-storage'));
        const u = store?.state?.user?.userPayLoad?.user;
        if (u) return {username: u.username, role: u.role};
    } catch {
        /* ignore */
    }
    return {username: '', role: ''};
};

/**
 * แปลง config เมนู (มี path, badge) → items ของ antd Menu
 * - ตัด field ที่ไม่ใช่ของ antd ออก (เดิมส่ง `path` ลง DOM)
 * - ใส่ตัวนับ badge ต่อท้าย label
 */
const toAntdItems = (items, badges, collapsed) =>
    items.map((it) => {
        const {path, badge, short, children, ...rest} = it;
        const count = badge ? Number(badges?.[badge] || 0) : 0;
        const label = count > 0
            ? (
                <span className="as-label">
                    <span style={{overflow: 'hidden', textOverflow: 'ellipsis'}}>{it.label}</span>
                    {!collapsed && <span className="as-badge" aria-label={`${count} รายการรอ`}>{count > 99 ? '99+' : count}</span>}
                </span>
            )
            : it.label;
        return {
            ...rest,
            label,
            ...(children ? {children: toAntdItems(children, badges, collapsed)} : {}),
        };
    });

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */
const BrandMark = ({size = 40}) => (
    <span
        aria-hidden="true"
        style={{
            flex: '0 0 auto', width: size, height: size, borderRadius: 12, background: C.primary,
            color: '#fff', fontSize: size * 0.45, fontWeight: 700, lineHeight: 1,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
    >
        ห
    </span>
);

const Brand = ({subtitle, collapsed}) => (
    <div
        style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: collapsed ? '16px 0' : '16px 20px 12px', justifyContent: collapsed ? 'center' : 'flex-start',
        }}
    >
        <BrandMark/>
        {!collapsed && (
            <div style={{display: 'flex', flexDirection: 'column', minWidth: 0}}>
                <span style={{color: C.text, fontSize: 15, fontWeight: 700, lineHeight: 1.3}}>ระบบห้องเช่า</span>
                <span style={{color: C.muted, fontSize: 12}}>{subtitle}</span>
            </div>
        )}
    </div>
);

const ApartmentSwitcher = ({apartments, currentApartmentId, onApartmentChange, onAdd}) => {
    const options = (apartments || []).map((a) => ({value: a._id, label: a.apartmentName || 'ยังไม่ตั้งชื่อ'}));
    return (
        <div style={{padding: '0 12px 8px'}}>
            <div style={{background: C.raised, borderRadius: 14, padding: '8px 4px 4px'}}>
                <label htmlFor="as-apt" style={{display: 'block', padding: '0 10px 2px', fontSize: 12, color: C.muted}}>
                    อพาร์ทเมนท์ที่กำลังจัดการ
                </label>
                <Select
                    id="as-apt"
                    className="as-apt"
                    variant="borderless"
                    value={currentApartmentId || undefined}
                    placeholder="ยังไม่มีอพาร์ทเมนท์"
                    options={options}
                    onChange={onApartmentChange}
                    style={{width: '100%'}}
                    popupMatchSelectWidth={false}
                    dropdownRender={(menu) => (
                        <>
                            {menu}
                            {onAdd && (
                                <Button type="text" icon={<PlusOutlined/>} onClick={onAdd} block style={{textAlign: 'left', marginTop: 4}}>
                                    เพิ่มอพาร์ทเมนท์
                                </Button>
                            )}
                        </>
                    )}
                />
            </div>
        </div>
    );
};

// ปุ่ม "ติดตั้งแอป" (PWA) — แสดงเมื่อเบราว์เซอร์อนุญาตให้ติดตั้งเท่านั้น
const InstallAppButton = ({collapsed, mobile = false}) => {
    // มือถือ: แสดงเสมอ (ถ้ายังไม่ได้ติดตั้ง) กดแล้วติดตั้งหรือบอกวิธี — คอม: แสดงเมื่อเบราว์เซอร์พร้อมติดตั้ง
    const {show, onClick: install, modal, canInstall} = useInstallApp();
    if (!(mobile ? show : canInstall)) return null;
    return (
        <div style={{padding: collapsed ? '0 12px 8px' : '0 16px 8px', flexShrink: 0}}>
            {modal}
            <Tooltip title={collapsed ? 'ติดตั้งแอป' : ''} placement="right">
                <Button
                    block
                    icon={<DownloadOutlined/>}
                    onClick={install}
                    aria-label="ติดตั้งแอปลงเครื่อง"
                    style={{height: 44, borderRadius: 12, background: C.raised, borderColor: C.raised, color: C.primaryTint, fontWeight: 600}}
                >
                    {!collapsed && 'ติดตั้งแอป'}
                </Button>
            </Tooltip>
        </div>
    );
};

const TenantInstallIcon = () => {
    const {show, onClick: install, modal} = useInstallApp();
    if (!show) return null;
    return (
        <>
        {modal}
        <Button
            type="text"
            aria-label="ติดตั้งแอปลงเครื่อง"
            icon={<DownloadOutlined/>}
            onClick={install}
            className="as-icon-btn"
            style={{width: 44, height: 44, borderRadius: 12, color: C.primaryTint, border: `1px solid ${C.raised}`}}
        />
        </>
    );
};

const ProfileRow = ({displayName, username, role, collapsed, onLogout}) => (
    <div
        style={{
            flexShrink: 0, borderTop: `1px solid ${C.raised}`, padding: collapsed ? '12px 0' : '12px 16px',
            display: 'flex', alignItems: 'center', gap: 10,
            flexDirection: collapsed ? 'column' : 'row', justifyContent: 'center',
        }}
    >
        <span
            aria-hidden="true"
            style={{
                width: 36, height: 36, borderRadius: 999, background: C.raised, color: C.primaryTint,
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, flex: 'none',
            }}
        >
            {(displayName || '?').charAt(0).toUpperCase()}
        </span>
        {!collapsed && (
            <div style={{display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0}}>
                <span
                    title={username}
                    style={{color: C.text, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}
                >
                    {username || displayName}
                </span>
                <span style={{color: C.primaryTint, fontSize: 12}}>{roleLabel(role)}</span>
            </div>
        )}
        <Tooltip title="ออกจากระบบ" placement={collapsed ? 'right' : 'top'}>
            <Button
                type="text"
                aria-label="ออกจากระบบ"
                icon={<LogoutOutlined/>}
                onClick={onLogout}
                className="as-logout"
                style={{width: 40, height: 40, borderRadius: 10, color: C.danger, border: `1px solid ${C.raised}`, flex: 'none'}}
            />
        </Tooltip>
    </div>
);

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */
/**
 * props เดิม: collapsed, handleMenuClick, menuItems, onOpenChange, openKeys, user
 * props ใหม่ (ไม่บังคับ):
 *  - apartments, currentApartmentId, onApartmentChange, onAddApartment → ตัวเลือกอพาร์ทเมนท์ (ฝั่งแอดมิน)
 *  - badges → ตัวนับบนเมนู เช่น { payments: 3 }
 */
const AppSidebar = ({
                        collapsed, handleMenuClick, menuItems, onOpenChange, openKeys, user,
                        apartments, currentApartmentId, onApartmentChange, onAddApartment, badges,
                    }) => {
    const {isMobile, mobileMenuOpen, setMobileMenuOpen} = useMobile();
    const location = useLocation();

    const userData = useMemo(() => resolveUserData(user), [user]);
    // PWA: ใช้ manifest ตาม role (shortcut ของผู้เช่า / เจ้าของ)
    useEffect(() => { setManifestForRole(userData.role); }, [userData.role]);
    const displayName = (userData.username || '').split('@')[0];
    const isTenant = userData.role === 'User';
    const subtitle = isTenant ? 'สำหรับผู้เช่า' : 'สำหรับเจ้าของหอพัก';
    const showSwitcher = !isTenant && Array.isArray(apartments) && typeof onApartmentChange === 'function';

    const active = useMemo(() => findActiveItem(menuItems, location.pathname), [menuItems, location.pathname]);
    const selectedKeys = active ? [active.key] : [];

    const handleLogoutClick = () => handleMenuClick({key: 'logout'});
    // ถ้าหน้าปลายทางเป็น lazy route ให้ React คงหน้าเดิมไว้จนกว่าจะพร้อม แทนการโชว์ fallback แวบหนึ่ง
    const handleItemClick = (e) => startTransition(() => handleMenuClick(e));

    const menu = (onClick, isCollapsed) => (
        <Menu
            mode="inline"
            theme="dark"
            onClick={onClick}
            items={toAntdItems(menuItems, badges, isCollapsed)}
            selectedKeys={selectedKeys}
            onOpenChange={onOpenChange}
            openKeys={openKeys}
            inlineCollapsed={isCollapsed}
            style={{border: 'none', background: 'transparent'}}
        />
    );

    const switcher = showSwitcher && (
        <ApartmentSwitcher
            apartments={apartments}
            currentApartmentId={currentApartmentId}
            onApartmentChange={onApartmentChange}
            onAdd={onAddApartment}
        />
    );

    /* ===================== Mobile (ผู้เช่า) ===================== */
    // ผู้เช่ามีเมนูแค่ 3 อย่าง → แถบเมนูด้านล่าง (กดด้วยนิ้วโป้งได้) แทน drawer
    if (isMobile && isTenant) {
        const tabs = flattenMenu(menuItems);
        return (
            <ConfigProvider theme={menuTheme}>
                <style>{css}</style>
                <div
                    className="as-mobile-bar"
                    style={{
                        position: 'fixed', top: 0, left: 0, right: 0, height: MOBILE_HEADER_HEIGHT, zIndex: 1000,
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                        padding: '0 12px 0 16px', background: C.ink, fontFamily: FONT,
                    }}
                >
                    <div style={{display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1}}>
                        <BrandMark size={36}/>
                        <div style={{display: 'flex', flexDirection: 'column', minWidth: 0}}>
                            <span style={{color: C.text, fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
                                {active?.label || 'ระบบห้องเช่า'}
                            </span>
                            <span style={{color: C.muted, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
                                {displayName}
                            </span>
                        </div>
                    </div>
                    <div style={{display: 'flex', gap: 8}}>
                        <ThemePicker className="as-icon-btn" style={{width: 44, height: 44, borderRadius: 12, color: C.text, border: `1px solid ${C.raised}`, background: 'transparent', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'}}/>
                        <TenantInstallIcon/>
                        <Button
                            type="text"
                            aria-label="ออกจากระบบ"
                            icon={<LogoutOutlined/>}
                            onClick={handleLogoutClick}
                            className="as-logout"
                            style={{width: 44, height: 44, borderRadius: 12, color: C.danger, border: `1px solid ${C.raised}`}}
                        />
                    </div>
                </div>

                <nav
                    aria-label="เมนูผู้เช่า"
                    className="as-tabbar"
                    style={{
                        position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1000, display: 'flex', gap: 4,
                        padding: '6px 8px calc(6px + env(safe-area-inset-bottom))', background: '#FFFFFF',
                        borderTop: '1px solid #E6E8F0', fontFamily: FONT,
                    }}
                >
                    {tabs.map((t) => {
                        const count = t.badge ? Number(badges?.[t.badge] || 0) : 0;
                        const current = active?.key === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                className="as-tab"
                                aria-current={current ? 'page' : undefined}
                                onClick={() => handleItemClick({key: t.key})}
                            >
                                {t.icon}
                                <span>{t.short || t.label}</span>
                                {count > 0 && <span className="as-tab-badge" aria-label={`${count} รายการรอ`}>{count > 99 ? '99+' : count}</span>}
                            </button>
                        );
                    })}
                </nav>
            </ConfigProvider>
        );
    }

    /* ============================ Mobile ============================ */
    // เจ้าของหอ/พนักงาน: แถบล่าง 4 เมนูที่ใช้บ่อย (เฉพาะที่มีสิทธิ์เห็น) + ปุ่ม "เมนู"
    const flatItems = flattenMenu(menuItems);
    const ownerTabs = OWNER_TAB_KEYS.map((k) => flatItems.find((it) => it.key === k)).filter(Boolean);
    const otherBadges = flatItems
        .filter((it) => it.badge && !ownerTabs.some((t) => t.key === it.key))
        .reduce((n, it) => n + Number(badges?.[it.badge] || 0), 0);

    if (isMobile) {
        return (
            <ConfigProvider theme={menuTheme}>
                <style>{css}</style>

                <div
                    className="as-mobile-bar"
                    style={{
                        position: 'fixed', top: 0, left: 0, right: 0, height: MOBILE_HEADER_HEIGHT, zIndex: 1000,
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                        padding: '0 12px 0 16px', background: C.ink, fontFamily: FONT,
                    }}
                >
                    <div style={{display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1}}>
                        <BrandMark size={36}/>
                        <div style={{display: 'flex', flexDirection: 'column', minWidth: 0}}>
                            <span style={{color: C.text, fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
                                {active?.label || 'ระบบห้องเช่า'}
                            </span>
                            <span style={{color: C.muted, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
                                {displayName}
                            </span>
                        </div>
                    </div>
                    <div style={{display: 'flex', gap: 8}}>
                    <ThemePicker className="as-icon-btn" style={{width: 44, height: 44, borderRadius: 12, color: C.text, border: `1px solid ${C.raised}`, background: 'transparent', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'}}/>
                    </div>
                </div>

                {/* แถบเมนูล่าง: งานประจำกดได้ครั้งเดียว + เห็นตัวเลขงานรอ — "เมนู" เปิดเมนูทั้งหมด */}
                <nav
                    aria-label="เมนูลัด"
                    className="as-tabbar"
                    style={{
                        position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1000, display: 'flex', gap: 4,
                        padding: '6px 8px calc(6px + env(safe-area-inset-bottom))', background: '#FFFFFF',
                        borderTop: '1px solid #E6E8F0', fontFamily: FONT,
                    }}
                >
                    {ownerTabs.map((t) => {
                        const count = t.badge ? Number(badges?.[t.badge] || 0) : 0;
                        const current = active?.key === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                className="as-tab"
                                aria-current={current ? 'page' : undefined}
                                onClick={() => handleItemClick({key: t.key})}
                            >
                                {t.icon}
                                <span>{OWNER_TAB_SHORT[t.key] || t.label}</span>
                                {count > 0 && <span className="as-tab-badge" aria-label={`${count} รายการรอ`}>{count > 99 ? '99+' : count}</span>}
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        className="as-tab"
                        aria-label="เปิดเมนูทั้งหมด"
                        aria-expanded={mobileMenuOpen}
                        aria-current={active && !ownerTabs.some((t) => t.key === active.key) ? 'page' : undefined}
                        onClick={() => setMobileMenuOpen(true)}
                    >
                        <MenuOutlined/>
                        <span>เมนู</span>
                        {otherBadges > 0 && <span className="as-tab-badge">{otherBadges > 99 ? '99+' : otherBadges}</span>}
                    </button>
                </nav>

                <Drawer
                    open={mobileMenuOpen}
                    onClose={() => setMobileMenuOpen(false)}
                    placement="left"
                    closeIcon={false}
                    width={SIDEBAR_WIDTH + 16}
                    styles={{
                        body: {padding: 0, background: C.ink},
                        header: {display: 'none'},
                        mask: {backgroundColor: 'rgba(15,23,42,0.5)'},
                    }}
                >
                    <div className="as-root" style={{height: '100%', display: 'flex', flexDirection: 'column', background: C.ink, fontFamily: FONT}}>
                        <Brand subtitle={subtitle}/>
                        {switcher}
                        <div className="as-scroll as-compact" style={{flex: 1, overflowY: 'auto', overflowX: 'hidden'}}>
                            {/* มือถือ: แถวเตี้ยลงให้เมนูทั้งหมดพอดีจอมากขึ้น */}
                            <ConfigProvider theme={{components: {Menu: {itemHeight: 40, itemMarginBlock: 0, fontSize: 15}}}}>
                                {menu((e) => {
                                    handleItemClick(e);
                                    setMobileMenuOpen(false);
                                }, false)}
                            </ConfigProvider>
                        </div>
                        <InstallAppButton mobile/>
                        <ProfileRow
                            displayName={displayName}
                            username={userData.username}
                            role={userData.role}
                            onLogout={handleLogoutClick}
                        />
                    </div>
                </Drawer>
            </ConfigProvider>
        );
    }

    /* ============================ Desktop =========================== */
    return (
        <ConfigProvider theme={menuTheme}>
            <style>{css}</style>

            <Sider
                className="as-root"
                theme="dark"
                trigger={null}
                collapsible
                collapsed={collapsed}
                width={SIDEBAR_WIDTH}
                collapsedWidth={SIDEBAR_COLLAPSED_WIDTH}
                style={{height: '100vh', position: 'sticky', top: 0, left: 0, background: C.ink, fontFamily: FONT}}
            >
                <nav aria-label="เมนูหลัก" style={{display: 'flex', flexDirection: 'column', height: '100%'}}>
                    <Brand subtitle={subtitle} collapsed={collapsed}/>
                    {!collapsed && switcher}
                    <div className="as-scroll" style={{flex: 1, overflowY: 'auto', overflowX: 'hidden', paddingBottom: 8}}>
                        {menu(handleItemClick, collapsed)}
                    </div>
                    <InstallAppButton collapsed={collapsed}/>
                    <ProfileRow
                        displayName={displayName}
                        username={userData.username}
                        role={userData.role}
                        collapsed={collapsed}
                        onLogout={handleLogoutClick}
                    />
                </nav>
            </Sider>
        </ConfigProvider>
    );
};

export default AppSidebar;
