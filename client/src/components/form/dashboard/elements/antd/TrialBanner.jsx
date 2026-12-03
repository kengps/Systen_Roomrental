/**
 * แถบแจ้งสถานะทดลองใช้ (แสดงเฉพาะหอที่อยู่ในช่วงทดลอง/หมดอายุ)
 */
import { useQuery } from '@tanstack/react-query';
import { getTrialStatus } from '../../../../../service/api/trial';

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

export default function TrialBanner() {
    const { data } = useQuery({ queryKey: ['trialStatus'], queryFn: getTrialStatus, staleTime: 10 * 60 * 1000, retry: false });
    if (!data || data.plan !== 'trial') return null;
    const end = data.endsAt ? new Date(data.endsAt).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const expired = !!data.expired;
    return (
        <div role="status" style={{
            fontFamily: FONT, fontSize: 14, padding: '8px 16px', textAlign: 'center', lineHeight: 1.5,
            background: expired ? '#FFE4E9' : '#FEF1DC', color: expired ? '#9F1239' : '#92400E',
        }}>
            {expired
                ? <>หมดระยะทดลองใช้แล้ว ({end}) — ดูข้อมูลได้อย่างเดียว ออกบิล/แก้ไขไม่ได้ · ต้องการใช้ต่อกรุณาติดต่อเพื่อซื้อแพ็กเกจ</>
                : <>ทดลองใช้ฟรี เหลือ <strong>{data.daysLeft} วัน</strong> (ถึง {end}) · ข้อมูลทั้งหมดใช้ต่อได้เมื่อซื้อแพ็กเกจ</>}
        </div>
    );
}
