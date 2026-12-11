import React from 'react';
import { useLocation } from 'react-router-dom';
import { developerMenuGroup, findActiveItem, menuItems, menuItemsUser } from '../form/dashboard/utilities/menuItems';

/**
 * ตัวแทนหน้าระหว่างโหลดไฟล์ของหน้า (Suspense fallback)
 * - หัวข้อของหน้า (ชื่อ + ไอคอนจากเมนู) แสดงทันที เพราะไม่ต้องรอข้อมูล
 * - โครงเนื้อหาค่อย ๆ จางเข้ามาหลัง 180ms → ถ้าโหลดเร็วจะไม่เห็นกระพริบ
 */
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const ALL = [...menuItems, developerMenuGroup, ...menuItemsUser];

const css = `
.psk { padding: clamp(12px, 3vw, 32px); font-family: ${FONT}; display: flex; flex-direction: column; gap: 24px; }
.psk-banner { background: #0F172A; border-radius: 20px; padding: 24px 28px; display: flex; align-items: center; gap: 14px; }
.psk-icon { width: 52px; height: 52px; border-radius: 14px; background: #1E2A4A; color: #A5B4FC; font-size: 24px;
  display: flex; align-items: center; justify-content: center; flex: none; }
.psk-title { margin: 0; font-size: 26px; font-weight: 700; color: #fff; line-height: 1.3; }
.psk-body { display: flex; flex-direction: column; gap: 16px; opacity: 0; animation: psk-in .35s ease .18s forwards; }
.psk-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(160px, 100%), 1fr)); gap: 16px; }
.psk-card { background: #fff; border: 1px solid #E6E8F0; border-radius: 16px; padding: 18px; }
.psk-line { height: 12px; border-radius: 99px; margin: 10px 0;
  background: linear-gradient(90deg, #EEF0F5 0%, #F7F8FB 40%, #EEF0F5 80%); background-size: 200% 100%; animation: psk-sh 1.4s ease-in-out infinite; }
@keyframes psk-in { to { opacity: 1; } }
@keyframes psk-sh { from { background-position: 100% 0; } to { background-position: -100% 0; } }
@media (max-width: 640px) { .psk { gap: 16px; } .psk-banner { padding: 20px; } .psk-title { font-size: 22px; } }
@media (prefers-reduced-motion: reduce) { .psk-line { animation: none; } .psk-body { animation-duration: 0s; } }
`;

const Line = ({ w = '100%', h }) => <div className="psk-line" style={{ width: w, height: h }} />;

export default function PageSkeleton() {
    const { pathname } = useLocation();
    const item = findActiveItem(ALL, pathname);
    // ไม่รู้ว่าเป็นหน้าอะไร (เช่น ตอนเปิดแอปครั้งแรก) → แสดงแค่โครง ไม่มีหัวข้อ

    return (
        <div className="psk" aria-busy="true">
            <style>{css}</style>
            {item && (
                <header className="psk-banner">
                    {item.icon && <span className="psk-icon" aria-hidden="true">{item.icon}</span>}
                    <h1 className="psk-title">{item.label}</h1>
                </header>
            )}
            <div className="psk-body" aria-hidden="true">
                <div className="psk-stats">
                    {[0, 1, 2].map((i) => (
                        <div className="psk-card" key={i}><Line w="45%" /><Line w="70%" h={22} /></div>
                    ))}
                </div>
                <div className="psk-card">
                    <Line w="30%" h={16} />
                    <Line /><Line /><Line w="85%" /><Line w="92%" /><Line w="60%" />
                </div>
            </div>
        </div>
    );
}
