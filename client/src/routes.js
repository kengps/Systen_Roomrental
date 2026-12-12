import React from "react";
import { Navigate } from "react-router-dom";
import { withHub } from "./components/common/HubTabs.jsx";
import { isChunkError, reloadOnceForNewVersion } from "./utilities/chunkReload";



// Route Constants
export const ROUTES = {
    AUTH: '/auth',
    ADMIN: '/admin',
    MEMBER: '/member',
    HOME: '/homepage',
    LOGIN: '/auth/login',
    NOT_FOUND: '/404'
};

// Lazy load all components for better performance
// เก็บตัวโหลดของทุกหน้าไว้ → prefetchPages() โหลดไฟล์หน้าที่เหลือตอนเครื่องว่าง
// กดเมนูครั้งแรกจึงขึ้นทันที ไม่ต้องรอโหลดไฟล์
const pageLoaders = [];
const lazyPage = (load) => {
    pageLoaders.push(load);
    // ไฟล์หน้าหาย (เพิ่ง deploy เวอร์ชันใหม่) → รีโหลดให้เอง แทนที่จะค้างเป็นจอขาว
    return React.lazy(() => load().catch((err) => {
        if (isChunkError(err) && reloadOnceForNewVersion()) return new Promise(() => {});
        throw err;
    }));
};
let prefetched = false;
export const prefetchPages = () => {
    if (prefetched) return;
    prefetched = true;
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
    const queue = [...pageLoaders];
    const next = () => {
        const load = queue.shift();
        if (!load) return;
        load().catch(() => {}).finally(() => idle(next));
    };
    idle(next);
};
const HomePage = lazyPage(() => import("./pages/HomePage"));
const PageNotFound = lazyPage(() => import("./pages/404/PageNotFound"));
const AdminPages = lazyPage(() => import("./pages/admin/Admin"));
const MemberPage = lazyPage(() => import('./pages/member/Member'));

// Auth components
const IndexForm = lazyPage(() => import("./pages/login/Index"));

// Admin components
const BankAccountPage = lazyPage(() => import("./pages/admin/apartment/BankAccountPage"));
const MetersPages = lazyPage(() => import("./pages/admin/apartment/Meters"));
const MeterImportPage = lazyPage(() => import("./pages/admin/apartment/MeterImportPage"));
const SignupPage = lazyPage(() => import("./pages/signup/SignupPage"));
const TrialsPage = lazyPage(() => import("./pages/admin/system/TrialsPage"));
const NotificationsPage = lazyPage(() => import("./pages/admin/apartment/NotificationsPage"));
const AnnouncementsPage = lazyPage(() => import("./pages/admin/apartment/AnnouncementsPage"));
const MemberAnnouncements = lazyPage(() => import("./pages/member/announcements/MemberAnnouncements"));
const BillIntegrityPage = lazyPage(() => import("./pages/admin/system/BillIntegrityPage"));
const RepairsPage = lazyPage(() => import("./pages/admin/apartment/RepairsPage"));
const RoomHistoryPage = lazyPage(() => import("./pages/admin/apartment/RoomHistoryPage"));
const SubscriptionPage = lazyPage(() => import("./pages/admin/apartment/SubscriptionPage"));
const SubscriptionsAdminPage = lazyPage(() => import("./pages/admin/system/SubscriptionsAdminPage"));
const PaymentMethodsPage = lazyPage(() => import("./pages/admin/apartment/PaymentMethodsPage"));
const MemberRepairs = lazyPage(() => import("./pages/member/repairs/MemberRepairs"));
const SettingApartment = lazyPage(() => import("./pages/admin/apartment/SettingApartment"));
const ManageServicesPage = lazyPage(() => import("./pages/admin/apartment/SevicesPage"));
const TenantManagementPage = lazyPage(() => import("./pages/admin/apartment/TenantManagementPage"));
const BillingSystem = lazyPage(() => import("./pages/admin/bill/BillingPage"));
const PaymentsPage = lazyPage(() => import("./pages/admin/bill/PaymentsPage"));
const CreateRoom = lazyPage(() => import("./pages/admin/CreateRoom"));
const ListRoom = lazyPage(() => import("./pages/admin/ListRoom"));
const StepperForm = lazyPage(() => import("./pages/admin/StepperForm/StepperForm"));
const AddUserPage = lazyPage(() => import("./pages/admin/setting/AddUser"));
const ListRoomChangeUnitPage = lazyPage(() => import("./pages/admin/setting/ListRoomChangeUnit"));
const ManageUserPage = lazyPage(() => import("./pages/admin/setting/ManageUser"));
const RentalContractPage = lazyPage(() => import("./pages/admin/apartment/RentalContractPage"));

// Member components
const History = lazyPage(() => import("./pages/member/history/History"));
const ApartmentInformations = lazyPage(() => import("./pages/member/informations/InformationsPage"));
const PayMent = lazyPage(() => import("./pages/member/payments/PayMent"));

// Utility components
const LoadingSpinner = lazyPage(() => import("./components/LoadingSpinner/LoadingSpinner"));
const ProtectedRoutes = lazyPage(() => import("./routes/ProtectedRoutes"));
const AdminRoutes = lazyPage(() => import("./routes/AdminRoutes"));
const MemberRoutes = lazyPage(() => import("./routes/MemberRoutes"));
const NavigateToDb = lazyPage(() => import("./utilities/Navigate/NavigateToDb"));
const Dashboard = lazyPage(() => import("./pages/admin/Dashboard"));
// const RedirectToDashboard = () => {
//     return <Navigate to="/admin/dashboard" replace />;
// };



// LINE (LIFF + Rich Menu) — โค้ดอยู่ใน src/line
const LiffEntry = lazyPage(() => import("./line/LiffEntry"));
const LineMenuPage = lazyPage(() => import("./line/admin/LineMenuPage"));


// Route configuration objects
const adminRouteConfig = [
    { path: 'leaseAgreement', title: 'RentalContract', element: RentalContractPage },
    { path: 'addroom', title: 'CreateRoom', element: withHub('rooms', CreateRoom) },
    { path: 'listroom', title: 'ListRoom', element: withHub('rooms', ListRoom) },
    { path: 'tenantManagement', title: 'TenantManagement', element: TenantManagementPage },
    { path: 'stepper', title: 'stepper', element: StepperForm },
    { path: 'setting', title: 'Setting', element: SettingApartment },
    { path: 'billing', title: 'Billing', element: BillingSystem },
    { path: 'payment', title: 'Payment', element: PaymentsPage },
    { path: 'payment/:id', title: 'Payment', element: PaymentsPage },
    { path: 'unitMeter', title: 'meters', element: withHub('meterRead', ListRoomChangeUnitPage) },
    { path: 'meters', title: 'meters', element: withHub('rates', MetersPages) },
    { path: 'meterImport', title: 'meterImport', element: withHub('meterRead', MeterImportPage) },
    { path: 'trials', title: 'trials', element: TrialsPage },
    { path: 'billIntegrity', title: 'billIntegrity', element: BillIntegrityPage },
    { path: 'subscription', title: 'subscription', element: SubscriptionPage },
    { path: 'subscriptions', title: 'subscriptions', element: SubscriptionsAdminPage },
    { path: 'notifications', title: 'notifications', element: withHub('notify', NotificationsPage) },
    { path: 'announcements', title: 'announcements', element: AnnouncementsPage },
    { path: 'repairs', title: 'repairs', element: RepairsPage },
    { path: 'roomHistory', title: 'roomHistory', element: withHub('rooms', RoomHistoryPage) },
    { path: 'paymentMethods', title: 'paymentMethods', element: withHub('receive', PaymentMethodsPage) },
    { path: 'paymentGateway', title: 'paymentMethods', element: withHub('receive', PaymentMethodsPage) },
    { path: 'manageUser', title: 'manageUser', element: ManageUserPage },
    { path: 'sevices', title: 'sevices', element: withHub('rates', ManageServicesPage) },
    { path: 'bank', title: 'bank', element: withHub('receive', BankAccountPage) },
    { path: 'addUser', title: 'addUser', element: AddUserPage },
    // บันทึก Telegram อยู่ในแท็บ Telegram ของหน้าแจ้งเตือนแล้ว — ลิงก์เดิมพาไปที่นั่น
    { path: 'log', title: 'log', element: () => React.createElement(Navigate, { to: '/apartment/notifications?tab=bot&view=log', replace: true }) },
    { path: 'botTelegram', title: 'botTelegram', element: () => React.createElement(Navigate, { to: '/apartment/notifications?tab=bot', replace: true }) },
    { path: 'lineMenu', title: 'lineMenu', element: withHub('notify', LineMenuPage) },
    { path: '*', element: PageNotFound },
];

const memberRouteConfig = [
    { path: 'bills', title: 'bills', element: PayMent },
    { path: 'bills/:id', title: 'bills', element: PayMent },
    { path: 'history', title: 'History', element: History },
    { path: 'stepper2', title: 'stepper2', element: StepperForm },
    { path: 'apartmentInformations', title: 'apartmentInformations', element: ApartmentInformations },
    { path: '*', element: PageNotFound },
];

// Unified route creator function
const createRoute = (path, title, element, children) => ({
    path,
    title,
    element,
    children: children || []
});

// Route creators
const createAdminRoute = (path, title) => createRoute(path, title, AdminPages, adminRouteConfig);
const createUserRoute = (path, title) => createRoute(path, title, MemberPage, memberRouteConfig);

// Main routes configuration
const routes = [
    // Auth routes
    { path: ROUTES.LOGIN, element: IndexForm },
    // สมัครทดลองใช้ฟรี 30 วัน (สาธารณะ)
    { path: '/signup', element: SignupPage },
    // เปิดจาก LINE (Rich Menu → LIFF) — เข้าระบบอัตโนมัติแล้วไปหน้าที่ปุ่มกำหนด
    { path: '/liff/:apartmentId', element: LiffEntry },
    { path: '/test/loading', element: LoadingSpinner },

    // Protected routes
    {
        element: ProtectedRoutes,
        children: [
            { path: ROUTES.HOME, element: HomePage },
            { path: ROUTES.NOT_FOUND, element: PageNotFound },
        ],
    },

    // หน้าแรก "/" → ส่งไปหน้าตาม role ของผู้ใช้ (ลูกค้าไป /member, แอดมินไป /admin)
    { path: '/', element: NavigateToDb },

    // Admin routes
    // หมายเหตุ: ห้ามใส่ index / '*' ไว้ใน layout นี้ ไม่งั้น URL ที่ไม่ตรง (เช่นของลูกค้า)
    // จะตกมาที่ AdminRoutes แล้วไปเรียก /current-admin ทำให้ลูกค้าโดนเด้งออก
    {
        element: AdminRoutes,
        children: [
            // /admin/dashboard = หน้า "ภาพรวม" (เดิมเป็นหน้าว่าง)
            createRoute('/admin/dashboard', 'Dashboard', AdminPages, [
                { index: true, element: Dashboard },
                ...adminRouteConfig,
            ]),
            createAdminRoute('/setting', 'Setting'),
            createAdminRoute('/system', 'System'),
            createAdminRoute('/apartment', 'Apartment'),
        ],
    },

    // Member routes (ผู้เช่า)
    {
        element: MemberRoutes,
        children: [
            // หน้าแรกของผู้เช่า = ข้อมูลหอพัก
            createRoute('/member/homepage', 'HomePage', MemberPage, [
                { index: true, element: ApartmentInformations },
            ]),
            // /member/listbills/bills, /member/listbills/history, ...
            createRoute('/member/listbills', 'Payments', MemberPage, [
                { index: true, element: PayMent },
                ...memberRouteConfig,
            ]),
            createRoute('/member/announcements', 'Announcements', MemberPage, [
                { index: true, element: MemberAnnouncements },
            ]),
            createRoute('/member/repairs', 'Repairs', MemberPage, [
                { index: true, element: MemberRepairs },
            ]),
            // URL เก่าในเมนูเดิม /member/payments/* → ใช้หน้าเดียวกัน
            createUserRoute('/member/payments', 'Payments'),
        ],
    },

    // Catch-all route: URL ที่ไม่มีอยู่จริง → ส่งกลับหน้าตาม role
    { path: '*', element: NavigateToDb },
];

export default routes;