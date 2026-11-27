import React from 'react';

/**
 * แบนเนอร์หัวหน้า ตาม STYLE_GUIDE.md
 * พื้น #0F172A มุม 20 ไอคอนในกรอบ 52px พื้น #1E2A4A, h1 26px/700 สีขาว, คำอธิบาย #A5B0C6
 * - action: ปุ่มหรือป้ายด้านขวา (wrap ลงบรรทัดใหม่บนจอเล็ก)
 * - children: เนื้อหาเพิ่มเติมใต้หัวข้อ (เช่น ตัวเลขสรุป)
 * (props เดิม backgroundColor/titleColor/subtitleColor/style ยังรับได้ แต่ใช้แค่ style)
 */
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

const css = `
.ph-banner { background: #0F172A; border-radius: 20px; padding: 24px 28px; margin-bottom: 24px; font-family: ${FONT};
  display: flex; flex-direction: column; gap: 16px; }
.ph-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }
.ph-icon { width: 52px; height: 52px; border-radius: 14px; background: #1E2A4A; color: #A5B4FC; font-size: 24px;
  display: flex; align-items: center; justify-content: center; flex: none; }
.ph-title { margin: 0; font-size: 26px; font-weight: 700; color: #FFFFFF; line-height: 1.3; }
.ph-sub { margin: 4px 0 0; font-size: 14px; color: #A5B0C6; }
@media (max-width: 640px) { .ph-banner { padding: 20px; margin-bottom: 16px; } .ph-title { font-size: 22px; } }
`;

const PageHeader = ({ title, subtitle, icon, action, style = {}, children }) => (
    <header className="ph-banner" style={style}>
        <style>{css}</style>
        <div className="ph-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                {icon && <span className="ph-icon" aria-hidden="true">{icon}</span>}
                <div style={{ minWidth: 0 }}>
                    <h1 className="ph-title">{title}</h1>
                    {subtitle && <p className="ph-sub">{subtitle}</p>}
                </div>
            </div>
            {action && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{action}</div>}
        </div>
        {children}
    </header>
);

export default PageHeader;
