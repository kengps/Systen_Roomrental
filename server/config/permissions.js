/**
 * สิทธิ์ของบัญชีพนักงาน (role Admin) แยกตามเมนู — เจ้าของหอ/Developer ใช้ได้ทุกอย่างเสมอ
 *   none = ไม่เห็นเมนู · view = ดูได้อย่างเดียว · edit = แก้ไขได้
 * ค่าเริ่มต้นของพนักงาน = edit ทุกเมนู (เหมือนก่อนมีระบบสิทธิ์) เจ้าของหอจำกัดเองได้
 * key ต้องตรงกับ key ของเมนูใน client/src/components/form/dashboard/utilities/menuItems.jsx
 */
const MENUS = [
    { key: 'dashboard', label: 'ภาพรวม', group: 'ทั่วไป', noEdit: true },
    { key: 'rooms', label: 'ห้องพัก (รวมประวัติห้อง)', group: 'ห้องพักและผู้เช่า' },
    { key: 'tenants', label: 'ผู้เช่า', group: 'ห้องพักและผู้เช่า' },
    { key: 'contract', label: 'สัญญาเช่า', group: 'ห้องพักและผู้เช่า' },
    { key: 'repairs', label: 'แจ้งซ่อม', group: 'ห้องพักและผู้เช่า' },
    { key: 'announcements', label: 'ประกาศ', group: 'ห้องพักและผู้เช่า' },
    { key: 'billing', label: 'ออกบิล', group: 'การเงิน' },
    { key: 'payments', label: 'ตรวจการชำระเงิน', group: 'การเงิน' },
    { key: 'unitMeter', label: 'มิเตอร์น้ำ-ไฟ (จด/นำเข้า)', group: 'การเงิน' },
    { key: 'apartment_setting', label: 'ข้อมูลหอพัก', group: 'ตั้งค่าหอพัก' },
    { key: 'bank', label: 'การรับเงิน (บัญชีธนาคาร/วิธีรับชำระ)', group: 'ตั้งค่าหอพัก' },
    { key: 'meters', label: 'ค่าน้ำ-ไฟและบริการ', group: 'ตั้งค่าหอพัก' },
    { key: 'notifications', label: 'แจ้งเตือน (Telegram/LINE)', group: 'ตั้งค่าหอพัก' },
    { key: 'users', label: 'จัดการผู้ใช้งาน', group: 'ตั้งค่าหอพัก' },
    { key: 'subscription', label: 'แพ็กเกจ', group: 'ตั้งค่าหอพัก', noEdit: true },
];
const LEVELS = ['none', 'view', 'edit'];
const MENU_KEYS = MENUS.map((m) => m.key);

/** คำสั่งที่เปลี่ยนข้อมูล (POST/PUT/PATCH/DELETE) → เมนูที่ต้องมีสิทธิ์ "แก้ไขได้" — เรียงจากเฉพาะเจาะจงไปทั่วไป */
const WRITE_RULES = [
    [/\/tenants\/[^/]+\/contracts$/, 'contract'],
    [/\/contracts\//, 'contract'],
    [/\/contract-settings$/, 'contract'],
    [/\/add-tenant$|\/edit-tenant$|\/update-tenancy\/|\/tenants\/[^/]+\/(services|serviceUsage|telegram-link)|\/users\/reset-password$/, 'tenants'],
    [/\/create-rooms$|\/update-price$|\/update$|\/rooms\/[^/]+\/history$|\/collect(rent)?$/, 'rooms'],
    [/\/repairs\//, 'repairs'],
    [/\/announcements/, 'announcements'],
    [/\/billing$|\/bills\//, 'billing'],
    [/\/payments\/|\/checkslip$/, 'payments'],
    [/\/meter-readings$|\/update-unit-meter$/, 'unitMeter'],
    [/\/apartment-address$|\/apartments$|\/image-logo$/, 'apartment_setting'],
    [/\/bank-account|\/payment-methods$|\/payment-gateway$/, 'bank'],
    [/\/add-meter$|\/add-services$|\/services\//, 'meters'],
    [/\/notify-settings$|\/line-channel$|\/bots|\/checkBotUpdate$|\/add-social-account$|\/send-message$/, 'notifications'],
    [/\/users(\/|$)/, 'users'],
];

const writeKeyFor = (path) => {
    const p = String(path || '').replace(/\/+$/, '');
    const hit = WRITE_RULES.find(([re]) => re.test(p));
    return hit ? hit[1] : null;
};

/** สิทธิ์ที่ใช้จริงของบัญชี: Owner/Developer = edit ทุกเมนู, Admin = ตามที่ตั้ง (ไม่ตั้ง = edit) */
function resolvePermissions(account) {
    const role = String(account?.role?.name || account?.role || '').trim();
    const full = role === 'Owner' || role === 'Developer';
    const saved = account?.permissions instanceof Map ? Object.fromEntries(account.permissions) : (account?.permissions || {});
    const perms = {};
    for (const m of MENUS) {
        let lv = full ? 'edit' : (LEVELS.includes(saved[m.key]) ? saved[m.key] : 'edit');
        if (m.noEdit && lv === 'edit') lv = 'view';
        perms[m.key] = lv;
    }
    if (!full) perms.subscription = saved.subscription === 'none' ? 'none' : 'view';
    return { role, full, perms };
}

module.exports = { MENUS, LEVELS, MENU_KEYS, WRITE_RULES, writeKeyFor, resolvePermissions };
