import { EyeOutlined, LockOutlined } from '@ant-design/icons';
import { Alert, Button, Result } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { findActiveItem, menuItems } from '../form/dashboard/utilities/menuItems';
import usePermissions from './usePermissions';

/** ครอบเนื้อหาหน้าแอดมิน: ไม่มีสิทธิ์ → แจ้งเตือนแทนหน้า, ดูได้อย่างเดียว → แถบแจ้งด้านบน */
export default function PermissionGate({ children }) {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const { isStaff, level, perms } = usePermissions();
    if (!isStaff || !perms) return children;

    const item = findActiveItem(menuItems, pathname);
    const lv = level(item?.key);
    if (item && item.key !== 'dashboard' && lv === 'none') {
        return (
            <Result
                icon={<LockOutlined style={{ color: '#94A3B8' }} />}
                title="ไม่มีสิทธิ์เข้าถึงหน้านี้"
                subTitle="บัญชีของคุณไม่ได้รับสิทธิ์ให้ใช้เมนูนี้ กรุณาติดต่อเจ้าของหอ"
                extra={<Button type="primary" onClick={() => navigate('/admin/dashboard')}>กลับหน้าภาพรวม</Button>}
            />
        );
    }
    return (
        <>
            {item && lv === 'view' && item.key !== 'dashboard' && item.key !== 'subscription' && (
                <Alert type="info" showIcon icon={<EyeOutlined />} style={{ margin: '12px 0' }}
                    message="ดูได้อย่างเดียว — บัญชีของคุณไม่มีสิทธิ์แก้ไขในเมนูนี้ การบันทึก/แก้ไขจะถูกปฏิเสธ" />
            )}
            {children}
        </>
    );
}
