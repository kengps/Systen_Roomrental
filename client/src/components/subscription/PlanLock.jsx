import { CrownOutlined } from '@ant-design/icons';
import { Alert, Button } from 'antd';
import { useNavigate } from 'react-router-dom';
import useSubscription from './useSubscription';

/**
 * แจ้งเตือนเมื่อแพ็กเกจปัจจุบันไม่มีฟีเจอร์นี้ (ไม่แสดงอะไรถ้ามี)
 * ใช้: <PlanLock feature="slipAutoCheck" />  หรือ  <PlanLock feature="lineOA">{เนื้อหาที่ต้องปิด}</PlanLock>
 */
export default function PlanLock({ feature, children, compact = false }) {
    const { data } = useSubscription();
    const navigate = useNavigate();
    const allowed = !data || data.features?.[feature];
    if (allowed) return children || null;

    const label = data.featureLabels?.[feature] || 'ฟีเจอร์นี้';
    const plansWith = (data.plans || []).filter((p) => p.purchasable && p.features?.[feature]).map((p) => p.name);
    const alert = (
        <Alert
            type="warning"
            showIcon
            icon={<CrownOutlined />}
            style={{ marginBottom: 16 }}
            message={`${label} ไม่มีในแพ็กเกจ${data.name}`}
            description={compact ? undefined : (plansWith.length ? `ใช้ได้ในแพ็กเกจ ${plansWith.join(', ')}` : undefined)}
            action={<Button size="small" type="primary" onClick={() => navigate('/apartment/subscription')}>ดูแพ็กเกจ</Button>}
        />
    );
    return children ? (
        <>
            {alert}
            <div style={{ opacity: 0.5, pointerEvents: 'none' }} aria-disabled="true">{children}</div>
        </>
    ) : alert;
}
