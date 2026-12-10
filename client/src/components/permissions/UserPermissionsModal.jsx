import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Modal, Skeleton, Space } from 'antd';
import PermissionEditor from './PermissionEditor';
import { PRESETS, fromPreset } from './presets';
import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { getUserPermissions, saveUserPermissions } from '../../service/api/permissions';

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
    const applyPreset = (key) => setDraft(fromPreset(key, menus));

    return (
        <Modal open={open} onCancel={onClose} width="min(680px, calc(100vw - 24px))" centered
            title={`สิทธิ์การใช้งาน · ${user?.username || ''}`}
            styles={{ body: { maxHeight: 'calc(100vh - 220px)', overflowY: 'auto', overflowX: 'hidden', paddingRight: 4 } }}
            okText="บันทึก" cancelText="ยกเลิก" onOk={() => save.mutate()} confirmLoading={save.isPending} destroyOnClose>
            {isLoading ? <Skeleton active /> : error ? <Alert type="error" showIcon message={error.message} /> : (
                <>
                    <Space wrap style={{ marginBottom: 12 }}>
                        <span style={{ color: '#5B6478' }}>ชุดสำเร็จรูป:</span>
                        {Object.entries(PRESETS).map(([k, p]) => <Button key={k} size="small" onClick={() => applyPreset(k)}>{p.label}</Button>)}
                    </Space>
                    <PermissionEditor menus={menus} value={draft} onChange={setDraft} />
                    <div style={{ marginTop: 12, fontSize: 13, color: '#5B6478', lineHeight: 1.7 }}>
                        <b>ไม่เห็น</b> = ซ่อนเมนูและเข้าหน้านั้นไม่ได้ · <b>ดูอย่างเดียว</b> = เปิดดูได้ แต่บันทึก/แก้ไข/ยืนยันไม่ได้ · <b>แก้ไขได้</b> = ใช้ได้เต็มที่
                        <br />มีผลทันทีกับคำสั่งที่บันทึกข้อมูล ส่วนเมนูที่ซ่อนจะเปลี่ยนเมื่อพนักงานรีเฟรชหน้า
                    </div>
                </>
            )}
        </Modal>
    );
}
