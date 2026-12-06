import { Segmented } from 'antd';
import { startTransition } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * แถบแท็บของเมนูที่รวมหลายหน้าไว้ด้วยกัน
 * แต่ละแท็บคือหน้าเดิม (path ส่วนท้าย) — ลิงก์เดิมยังเปิดได้ และเปิดแท็บที่ตรงกันให้
 * also: path อื่นที่นับว่าอยู่ในแท็บนี้ (เช่น addroom อยู่ในแท็บรายการห้อง)
 */
export const HUBS = {
    rooms: [
        { key: 'listroom', label: 'รายการห้อง', also: ['addroom'] },
        { key: 'roomHistory', label: 'ประวัติห้อง' },
    ],
    meterRead: [
        { key: 'unitMeter', label: 'จดมิเตอร์' },
        { key: 'meterImport', label: 'นำเข้าจาก Excel / รูป' },
    ],
    receive: [
        { key: 'bank', label: 'บัญชีธนาคาร' },
        { key: 'paymentMethods', label: 'วิธีรับชำระเงิน', also: ['paymentGateway'] },
    ],
    rates: [
        { key: 'meters', label: 'อัตราค่าน้ำ-ไฟ' },
        { key: 'sevices', label: 'ค่าบริการเพิ่มเติม' },
    ],
    notify: [
        { key: 'notifications', label: 'ตั้งค่าแจ้งเตือน' },
        { key: 'botTelegram', label: 'บอท Telegram' },
        { key: 'log', label: 'บันทึก Telegram' },
    ],
};

/** path ส่วนท้ายทั้งหมดของ hub (ใช้ไฮไลต์เมนู) */
export const hubSegments = (hub) => (HUBS[hub] || []).flatMap((t) => [t.key, ...(t.also || [])]);

const css = `
.hub-wrap { display: flex; flex-direction: column; }
.hub-bar { padding: clamp(12px, 3vw, 32px) clamp(12px, 3vw, 32px) 0; overflow-x: auto; }
.hub-bar .ant-segmented { font-weight: 600; }
.hub-bar .ant-segmented-item-label { min-height: 36px; line-height: 36px; padding: 0 16px; }
.hub-body > div:first-of-type { padding-top: 16px !important; }
`;

export function HubTabs({ hub }) {
    const tabs = HUBS[hub] || [];
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const parts = pathname.replace(/\/+$/, '').split('/');
    const seg = parts[parts.length - 1];
    const prefix = parts.slice(0, -1).join('/');
    const current = tabs.find((t) => t.key === seg || t.also?.includes(seg))?.key || tabs[0]?.key;

    return (
        <div className="hub-bar">
            <Segmented
                value={current}
                options={tabs.map((t) => ({ value: t.key, label: t.label }))}
                onChange={(key) => startTransition(() => navigate(`${prefix}/${key}`))}
            />
        </div>
    );
}

/** ห่อหน้าเดิมด้วยแถบแท็บ */
export function withHub(hub, Page) {
    function HubPage(props) {
        return (
            <div className="hub-wrap">
                <style>{css}</style>
                <HubTabs hub={hub} />
                <div className="hub-body"><Page {...props} /></div>
            </div>
        );
    }
    HubPage.displayName = `Hub(${hub})`;
    return HubPage;
}
