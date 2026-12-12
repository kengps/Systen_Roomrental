import { Segmented } from 'antd';
import { AppstoreOutlined, HistoryOutlined, FormOutlined, FileTextOutlined, BankOutlined, CreditCardOutlined, ThunderboltOutlined, AppstoreAddOutlined, BellOutlined } from '@ant-design/icons';
import { startTransition, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * แถบแท็บของเมนูที่รวมหลายหน้าไว้ด้วยกัน
 * แต่ละแท็บคือหน้าเดิม (path ส่วนท้าย) — ลิงก์เดิมยังเปิดได้ และเปิดแท็บที่ตรงกันให้
 * also: path อื่นที่นับว่าอยู่ในแท็บนี้ (เช่น addroom อยู่ในแท็บรายการห้อง)
 */
export const HUBS = {
    rooms: [
        { key: 'listroom', label: 'รายการห้อง', icon: <AppstoreOutlined />, also: ['addroom'] },
        { key: 'roomHistory', label: 'ประวัติห้อง', icon: <HistoryOutlined /> },
    ],
    meterRead: [
        { key: 'unitMeter', label: 'จดมิเตอร์', icon: <FormOutlined /> },
        { key: 'meterImport', label: 'นำเข้าจาก Excel / รูป', icon: <FileTextOutlined /> },
    ],
    receive: [
        { key: 'bank', label: 'บัญชีธนาคาร', icon: <BankOutlined /> },
        { key: 'paymentMethods', label: 'วิธีรับชำระเงิน', icon: <CreditCardOutlined />, also: ['paymentGateway'] },
    ],
    rates: [
        { key: 'meters', label: 'อัตราค่าน้ำ-ไฟ', icon: <ThunderboltOutlined /> },
        { key: 'sevices', label: 'ค่าบริการเพิ่มเติม', icon: <AppstoreAddOutlined /> },
    ],
    notify: [
        // บันทึก Telegram ย้ายไปอยู่ในแท็บ Telegram ของหน้าตั้งค่าแจ้งเตือน (/log เดิมพาไปที่นั่น)
        { key: 'notifications', label: 'ตั้งค่าแจ้งเตือน', icon: <BellOutlined />, also: ['log', 'botTelegram'] },
        { key: 'lineMenu', label: 'เมนู LINE', icon: <AppstoreOutlined /> },
    ],
};

/** path ส่วนท้ายทั้งหมดของ hub (ใช้ไฮไลต์เมนู) */
export const hubSegments = (hub) => (HUBS[hub] || []).flatMap((t) => [t.key, ...(t.also || [])]);

const css = `
.hub-slot { margin: 18px 0; overflow-x: auto; }
.hub-slot.in-gap { margin: 0; }
.hub-top { padding: clamp(12px, 3vw, 32px) clamp(12px, 3vw, 32px) 0; overflow-x: auto; }
`;

// หัวข้อของหน้า (แบนเนอร์) — แท็บจะไปอยู่ใต้หัวข้อนี้
const HEADER_SELECTOR = 'header, .ph-banner, .lu-banner';

export function HubTabs({ hub }) {
    const tabs = HUBS[hub] || [];
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const parts = pathname.replace(/\/+$/, '').split('/');
    const seg = parts[parts.length - 1];
    const prefix = parts.slice(0, -1).join('/');
    const current = tabs.find((t) => t.key === seg || t.also?.includes(seg))?.key || tabs[0]?.key;

    return (
        <Segmented
            block
            className="hub-seg"
            value={current}
            options={tabs.map((t) => ({ value: t.key, label: t.label, icon: t.icon }))}
            onChange={(key) => startTransition(() => navigate(`${prefix}/${key}`))}
        />
    );
}

/** ห่อหน้าเดิมด้วยแถบแท็บ */
export function withHub(hub, Page) {
    function HubPage(props) {
        const bodyRef = useRef(null);
        const [slot, setSlot] = useState(null);
        const [fallback, setFallback] = useState(false);

        // วางแท็บไว้ใต้หัวข้อของหน้า (หาแบนเนอร์ตัวแรก แล้วแทรกช่องว่างไว้ถัดจากมัน)
        useLayoutEffect(() => {
            const body = bodyRef.current;
            if (!body) return undefined;
            const el = document.createElement('div');
            el.className = 'hub-slot';
            const place = () => {
                const h = body.querySelector(HEADER_SELECTOR);
                if (!h) return;
                if (h.nextElementSibling !== el) h.insertAdjacentElement('afterend', el);
                // ระยะห่างจากหัวข้อเท่ากันทุกหน้า: ถ้าหน้านั้นเว้นช่องไฟ (gap) ให้อยู่แล้ว ไม่ต้องเพิ่มระยะซ้ำ
                const ps = el.parentElement && getComputedStyle(el.parentElement);
                el.classList.toggle('in-gap', !!ps && /flex|grid/.test(ps.display) && parseFloat(ps.rowGap) >= 12);
                setSlot(el);
                setFallback(false);
            };
            place();
            const mo = new MutationObserver(place);
            mo.observe(body, { childList: true, subtree: true });
            // หน้าไม่มีแบนเนอร์ → แสดงแท็บไว้บนสุดแทน
            const t = setTimeout(() => { if (!el.isConnected) setFallback(true); }, 400);
            return () => { mo.disconnect(); clearTimeout(t); el.remove(); };
        }, []);

        return (
            <div className="hub-wrap">
                <style>{css}</style>
                {fallback && <div className="hub-top"><HubTabs hub={hub} /></div>}
                <div className="hub-body" ref={bodyRef}><Page {...props} /></div>
                {slot && !fallback && createPortal(<HubTabs hub={hub} />, slot)}
            </div>
        );
    }
    HubPage.displayName = `Hub(${hub})`;
    return HubPage;
}
