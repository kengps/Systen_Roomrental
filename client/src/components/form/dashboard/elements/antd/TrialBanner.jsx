/**
 * แถบแจ้งสถานะแพ็กเกจ: ทดลองใช้ / ใกล้หมด (≤7 วัน) / ช่วงผ่อนผัน / หมดอายุ (ดูได้อย่างเดียว)
 */
import { Link } from 'react-router-dom';
import useSubscription from '../../../../subscription/useSubscription';

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const thDate = (d) => (d ? new Date(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export default function TrialBanner() {
    const { data } = useSubscription();
    if (!data || data.plan === 'legacy') return null;
    const trial = data.plan === 'trial';
    const soon = data.state === 'active' && data.daysLeft != null && data.daysLeft <= 7;
    if (!trial && !soon && data.state === 'active') return null;

    const bad = data.state === 'expired';
    const warn = bad || data.state === 'grace' || soon;
    const link = <Link to="/apartment/subscription" style={{ fontWeight: 600, textDecoration: 'underline', color: 'inherit' }}>{trial ? 'เลือกแพ็กเกจ' : 'ต่ออายุ'}</Link>;

    let text;
    if (bad) text = <>{trial ? 'หมดระยะทดลองใช้แล้ว' : `แพ็กเกจ${data.name}หมดอายุแล้ว`} ({thDate(data.endsAt)}) — ดูข้อมูลได้อย่างเดียว · {link}</>;
    else if (data.state === 'grace') text = <>แพ็กเกจ{data.name}หมดอายุแล้ว ใช้งานต่อได้ถึง {thDate(data.graceEndsAt)} · {link}</>;
    else if (trial) text = <>ทดลองใช้ฟรี เหลือ <strong>{data.daysLeft} วัน</strong> (ถึง {thDate(data.endsAt)}) · ข้อมูลทั้งหมดใช้ต่อได้เมื่อ {link}</>;
    else text = <>แพ็กเกจ{data.name}จะหมดในอีก <strong>{data.daysLeft} วัน</strong> ({thDate(data.endsAt)}) · {link}</>;

    return (
        <div role="status" style={{
            fontFamily: FONT, fontSize: 14, padding: '8px 16px', textAlign: 'center', lineHeight: 1.5,
            background: bad ? '#FFE4E9' : warn ? '#FEF1DC' : '#EEF0FF', color: bad ? '#9F1239' : warn ? '#92400E' : '#3730A3',
        }}>
            {text}
        </div>
    );
}
