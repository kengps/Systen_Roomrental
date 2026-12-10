import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Modal, Segmented, Skeleton, Space, Table } from 'antd';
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
        <Modal open={open} onCancel={onClose} width={720} title={`สิทธิ์การใช้งาน · ${user?.username || ''}`}
            okText="บันทึก" cancelText="ยกเลิก" onOk={() => save.mutate()} confirmLoading={save.isPending} destroyOnClose>
            {isLoading ? <Skeleton active /> : error ? <Alert type="error" showIcon message={error.message} /> : (
                <>
                    <Space wrap style={{ marginBottom: 12 }}>
                        <span style={{ color: '#5B6478' }}>ชุดสำเร็จรูป:</span>
                        {Object.entries(PRESETS).map(([k, p]) => <Button key={k} size="small" onClick={() => applyPreset(k)}>{p.label}</Button>)}
                    </Space>
                    <Table
                        rowKey="key"
                        size="small"
                        pagination={false}
                        dataSource={menus}
                        scroll={{ x: 520 }}
                        columns={[
                            { title: 'เมนู', dataIndex: 'label', render: (v, m) => <>{v}<div style={{ fontSize: 12, color: '#94A3B8' }}>{m.group}</div></> },
                            {
                                title: 'สิทธิ์', key: 'lv', width: 300,
                                render: (_, m) => (
                                    <Segmented size="small" value={draft[m.key] || 'edit'}
                                        onChange={(v) => setDraft((d) => ({ ...d, [m.key]: v }))}
                                        options={LEVEL_OPTIONS.map((o) => ({ ...o, disabled: m.noEdit && o.value === 'edit' }))} />
                                ),
                            },
                        ]}
                    />
                    <div style={{ marginTop: 12, fontSize: 13, color: '#5B6478', lineHeight: 1.7 }}>
                        <b>ไม่เห็น</b> = ซ่อนเมนูและเข้าหน้านั้นไม่ได้ · <b>ดูอย่างเดียว</b> = เปิดดูได้ แต่บันทึก/แก้ไข/ยืนยันไม่ได้ · <b>แก้ไขได้</b> = ใช้ได้เต็มที่
                        <br />มีผลทันทีกับคำสั่งที่บันทึกข้อมูล ส่วนเมนูที่ซ่อนจะเปลี่ยนเมื่อพนักงานรีเฟรชหน้า
                    </div>
                </>
            )}
        </Modal>
    );
}
