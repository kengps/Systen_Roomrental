// ชุดสิทธิ์สำเร็จรูปของพนักงาน (เลือกตอนสร้างบัญชี หรือกดในหน้าต่างสิทธิ์แล้วปรับต่อ)
export const PRESETS = {
    manager: { label: 'ผู้จัดการ (ทำได้ทุกอย่าง)', fill: () => 'edit' },
    cashier: {
        label: 'พนักงานการเงิน',
        hint: 'ออกบิล ตรวจการชำระ จดมิเตอร์ · ดูผู้เช่า/ห้อง/สัญญา',
        fill: (k) => ({ billing: 'edit', payments: 'edit', unitMeter: 'edit', tenants: 'view', rooms: 'view', contract: 'view', dashboard: 'view' }[k] || 'none'),
    },
    caretaker: {
        label: 'พนักงานดูแลหอ',
        hint: 'แจ้งซ่อม ประกาศ จดมิเตอร์ · ดูผู้เช่า/ห้อง',
        fill: (k) => ({ repairs: 'edit', announcements: 'edit', unitMeter: 'edit', tenants: 'view', rooms: 'view', dashboard: 'view' }[k] || 'none'),
    },
    viewer: { label: 'ดูอย่างเดียวทุกเมนู', fill: () => 'view' },
};

export const LEVEL_OPTIONS = [
    { value: 'none', label: 'ไม่เห็น' },
    { value: 'view', label: 'ดูอย่างเดียว' },
    { value: 'edit', label: 'แก้ไขได้' },
];

/** สร้างสิทธิ์ทุกเมนูจากชุดสำเร็จรูป */
export const fromPreset = (key, menus) => Object.fromEntries((menus || []).map((m) => {
    let v = PRESETS[key].fill(m.key);
    if (m.noEdit && v === 'edit') v = 'view';
    return [m.key, v];
}));
