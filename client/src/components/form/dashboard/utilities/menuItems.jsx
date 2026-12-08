import {
    BankOutlined, BellOutlined, CheckSquareOutlined, CreditCardOutlined, NotificationOutlined, DashboardOutlined, ExperimentOutlined, FileTextOutlined, HistoryOutlined,
    HomeOutlined, PlusSquareOutlined, ProfileOutlined, SendOutlined, SettingOutlined, TagsOutlined, TeamOutlined,
    ThunderboltOutlined, ToolOutlined, UserOutlined, WalletOutlined, CrownOutlined,
} from '@ant-design/icons';
import { hubSegments } from "../../../common/HubTabs.jsx";

/*
 * เมนูแอดมิน (Owner / Admin / Developer)
 * - type: 'group' = หัวข้อกลุ่ม (ไม่พับ)
 * - path ต้องตรงกับ route ใน routes.js
 * - badge: ชื่อตัวนับที่ AppSidebar รับผ่าน prop `badges` (เช่น { payments: 3 })
 */
export const menuItems = [
    { key: 'dashboard', icon: <DashboardOutlined />, label: 'ภาพรวม', path: '/admin/dashboard' },
    {
        key: 'grp-rooms', type: 'group', label: 'ห้องพักและผู้เช่า',
        children: [
            { key: 'rooms', icon: <HomeOutlined />, label: 'ห้องพัก', path: '/admin/dashboard/listroom', match: hubSegments('rooms') },
            { key: 'tenants', icon: <TeamOutlined />, label: 'ผู้เช่า', path: '/admin/dashboard/tenantManagement' },
            { key: 'contract', icon: <FileTextOutlined />, label: 'สัญญาเช่า', path: '/setting/leaseAgreement' },
            { key: 'repairs', icon: <ToolOutlined />, label: 'แจ้งซ่อม', path: '/apartment/repairs', badge: 'repairs' },
            { key: 'announcements', icon: <NotificationOutlined />, label: 'ประกาศ', path: '/apartment/announcements' },
        ],
    },
    {
        key: 'grp-money', type: 'group', label: 'การเงิน',
        children: [
            { key: 'billing', icon: <ProfileOutlined />, label: 'ออกบิล', path: '/apartment/billing' },
            { key: 'payments', icon: <CheckSquareOutlined />, label: 'ตรวจการชำระเงิน', path: '/apartment/payment', badge: 'payments' },
            { key: 'unitMeter', icon: <ThunderboltOutlined />, label: 'มิเตอร์น้ำ-ไฟ', path: '/setting/unitMeter', match: hubSegments('meterRead') },
        ],
    },
    {
        key: 'grp-apartment', type: 'group', label: 'ตั้งค่าหอพัก',
        children: [
            { key: 'apartment_setting', icon: <SettingOutlined />, label: 'ข้อมูลหอพัก', path: '/apartment/setting' },
            { key: 'bank', icon: <BankOutlined />, label: 'การรับเงิน', path: '/apartment/bank', match: hubSegments('receive') },
            { key: 'meters', icon: <ExperimentOutlined />, label: 'ค่าน้ำ-ไฟและบริการ', path: '/apartment/meters', match: hubSegments('rates') },
            { key: 'notifications', icon: <BellOutlined />, label: 'แจ้งเตือน', path: '/apartment/notifications', match: hubSegments('notify') },
            { key: 'users', icon: <UserOutlined />, label: 'จัดการผู้ใช้งาน', path: '/setting/manageUser' },
            { key: 'subscription', icon: <CrownOutlined />, label: 'แพ็กเกจ', path: '/apartment/subscription' },
        ],
    },
];

// เมนูเพิ่มเฉพาะ Developer (FormAdmin ต่อท้ายให้เมื่อ role = Developer)
export const developerMenuGroup = {
    key: 'grp-dev', type: 'group', label: 'Developer',
    children: [
        { key: 'trials', icon: <UserOutlined />, label: 'หอทดลองใช้', path: '/system/trials' },
        { key: 'billIntegrity', icon: <SettingOutlined />, label: 'ตรวจความถูกต้องของบิล', path: '/system/billIntegrity' },
        { key: 'subscriptions', icon: <CrownOutlined />, label: 'แพ็กเกจลูกค้า', path: '/system/subscriptions' },
    ],
};

// เมนูของผู้เช่า — path ต้องตรงกับ route ใน routes.js (/member/homepage, /member/listbills/*)
export const menuItemsUser = [
    { key: 'home', icon: <HomeOutlined />, label: 'ข้อมูลหอพัก', short: 'หอพัก', path: '/member/homepage' },
    {
        key: 'grp-pay', type: 'group', label: 'การชำระเงิน',
        children: [
            // badge 'bills' = จำนวนบิลที่ยังต้องชำระ (FormMember ส่งมาทาง prop badges)
            { key: 'bill', icon: <WalletOutlined />, label: 'ชำระค่าเช่า', short: 'ชำระค่าเช่า', path: '/member/listbills/bills', badge: 'bills' },
            { key: 'history', icon: <HistoryOutlined />, label: 'ประวัติการชำระเงิน', short: 'ประวัติ', path: '/member/listbills/history' },
        ],
    },
    { key: 'repairs', icon: <ToolOutlined />, label: 'แจ้งซ่อม', short: 'แจ้งซ่อม', path: '/member/repairs' },
    { key: 'announcements', icon: <NotificationOutlined />, label: 'ประกาศ', short: 'ประกาศ', path: '/member/announcements' },
];






/** คืน item ทั้งหมดแบบแบน (ข้ามหัวข้อกลุ่ม) */
export const flattenMenu = (items) =>
    items.flatMap((it) => (it.children ? flattenMenu(it.children) : [it])).filter((it) => it.path);

/** หาเมนูที่ตรงกับ URL ปัจจุบัน (path ที่ยาวที่สุดที่เป็น prefix) */
export const findActiveItem = (items, pathname) => {
    let best = null;
    const flat = flattenMenu(items);
    const clean = pathname.replace(/\/+$/, '');
    const exact = flat.find((it) => it.path.replace(/\/+$/, '') === clean);
    if (exact) return exact;
    // หน้าย่อยของเมนูที่รวมเป็นแท็บ (เช่น /apartment/roomHistory อยู่ใต้ "ห้องพัก")
    const seg = clean.split('/').pop();
    const byTab = flat.find((it) => it.match?.includes(seg));
    if (byTab) return byTab;
    for (const it of flat) {
        const p = it.path.replace(/\/+$/, '');
        if (pathname === p || pathname.startsWith(p + '/')) {
            if (!best || p.length > best.path.replace(/\/+$/, '').length) best = it;
        }
    }
    return best;
};
