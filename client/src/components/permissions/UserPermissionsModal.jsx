import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Modal, Segmented, Skeleton, Space } from 'antd';
import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { getUserPermissions, saveUserPermissions } from '../../service/api/permissions';

const LEVEL_OPTIONS = [
    { value: 'none', label: 'ไม่เห็น' },
    { value: 'view', label: 'ดูอย่างเดียว' },
    { value: 'edit', label: 'แก้ไขได้' },
];

// ชุดสิทธิ์สำเร็จรูป (กดแล้วปรับต่อได้)
const PRESETS = {
    manager: { label: 'ผู้จัดการ (ทำได้ทุกอย่าง)', fill: () => 'edit' },
    cashier: {
        label: 'พนักงานการเงิน',
        fill: (k) => ({ billing: 'edit', payments: 'edit', unitMeter: 'edit', tenants: 'view', rooms: 'view', contract: 'view', dashboard: 'view' }[k] || 'none'),
    },
    caretaker: {
        label: 'พนักงานดูแลหอ',
        fill: (k) => ({ repairs: 'edit', announcements: 'edit', unitMeter: 'edit', tenants: 'view', rooms: 'view', dashboard: 'view' }[k] || 'none'),
    },
    viewer: { label: 'ดูอย่างเดียวทุกเมนู', fill: () => 'view' },
};

export default function UserPermissionsModal({ user, open, onClose }) {
    const qc = useQueryClient();
    const [draft, setDraft] = useState({});
    const { data, isLoading, error } = useQuery({
        queryKey: ['user-permissions', user?._id],
        queryFn: () => getUserPermissions(user._id),
        enabled: !!open && !!user?._id,
    });
    useEffect(() => { if (data?.perms) setDraft(data.perms); }, [data]);

    const save = useMutation({
        mutationFn: () => saveUserPermissions(user._id, draft),
        onSuccess: (r) => {
            toast.success(r?.message || 'บันทึกสิทธิ์แล้ว');
            qc.invalidateQueries({ queryKey: ['user-permissions', user._id] });
            onClose?.();
        },
        onError: (e) => toast.error(e.message),
    });

    const menus = data?.menus || [];
    const applyPreset = (key) => {
        const p = PRESETS[key];
        setDraft(Object.fromEntries(menus.map((m) => {
            let v = p.fill(m.key);
            if (m.noEdit && v === 'edit') v = 'view';
            return [m.key, v];
        })));
    };

    return (
        <Modal open={open} onCancel={onClose} width="min(680px, calc(100vw - 24px))" centered
            title={`สิทธิ์การใช้งาน · ${user?.username || ''}`}
            styles={{ body: { maxHeight: 'calc(100vh - 220px)', overflowY: 'auto', overflowX: 'hidden', paddingRight: 4 } }}
            okText="บันทึก" cancelText="ยกเลิก" onOk={() => save.mutate()} confirmLoading={save.isPending} destroyOnClose>
            <style>{`
.up-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 10px 0; border-bottom: 1px solid #EEF0F5; }
.up-row:last-child { border-bottom: 0; }
.up-name { min-width: 0; flex: 1 1 200px; }
.up-row .ant-segmented { max-width: 100%; }
@media (max-width: 520px) { .up-row .ant-segmented { width: 100%; } .up-row .ant-segmented-group { display: flex; } .up-row .ant-segmented-item { flex: 1; text-align: center; } }
`}</style>
            {isLoading ? <Skeleton active /> : error ? <Alert type="error" showIcon message={error.message} /> : (
                <>
                    <Space wrap style={{ marginBottom: 12 }}>
                        <span style={{ color: '#5B6478' }}>ชุดสำเร็จรูป:</span>
                        {Object.entries(PRESETS).map(([k, p]) => <Button key={k} size="small" onClick={() => applyPreset(k)}>{p.label}</Button>)}
                    </Space>
                    <div>
                        {menus.map((m) => (
                            <div className="up-row" key={m.key}>
                                <div className="up-name">
                                    <div style={{ fontWeight: 600 }}>{m.label}</div>
                                    <div style={{ fontSize: 12, color: '#94A3B8' }}>{m.group}</div>
                                </div>
                                <Segmented size="small" value={draft[m.key] || 'edit'}
                                    onChange={(v) => setDraft((d) => ({ ...d, [m.key]: v }))}
                                    options={LEVEL_OPTIONS.map((o) => ({ ...o, disabled: m.noEdit && o.value === 'edit' }))} />
                            </div>
                        ))}
                    </div>
                    <div style={{ marginTop: 12, fontSize: 13, color: '#5B6478', lineHeight: 1.7 }}>
                        <b>ไม่เห็น</b> = ซ่อนเมนูและเข้าหน้านั้นไม่ได้ · <b>ดูอย่างเดียว</b> = เปิดดูได้ แต่บันทึก/แก้ไข/ยืนยันไม่ได้ · <b>แก้ไขได้</b> = ใช้ได้เต็มที่
                        <br />มีผลทันทีกับคำสั่งที่บันทึกข้อมูล ส่วนเมนูที่ซ่อนจะเปลี่ยนเมื่อพนักงานรีเฟรชหน้า
                    </div>
                </>
            )}
        </Modal>
    );
}
