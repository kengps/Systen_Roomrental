/**
 * สไตล์รวมทั้งแอป — ใส่เป็น <style> (ไม่ใช่ไฟล์ .css) เพื่อให้ themeEngine หมุนสีตามธีมที่เลือกได้
 * ใช้สีแบรนด์เดิม (#4F46E5 / #EEF0FF / #C7CCF5 / #3730A3) แล้วธีมอื่นจะเปลี่ยนเฉดให้เอง
 */
const css = `
/* ---------- การแจ้งเตือนแบบป๊อปอัป (react-toastify) — การ์ดขาว แถบสีด้านซ้ายตามประเภท ---------- */
:root {
  --toastify-color-success: #16A34A; --toastify-color-error: #DC2626; --toastify-color-warning: #D97706; --toastify-color-info: #4F46E5;
  --toastify-icon-color-success: #16A34A; --toastify-icon-color-error: #DC2626; --toastify-icon-color-warning: #D97706; --toastify-icon-color-info: #4F46E5;
  --toastify-font-family: 'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif;
  --toastify-toast-min-height: 56px;
}
.Toastify__toast-container { padding: 4px; }
.Toastify .Toastify__toast {
  --rt-accent: #4F46E5;
  background: #FFFFFF !important; color: #0F172A !important;
  border: 1px solid #E6E8F0; border-radius: 14px; overflow: hidden; position: relative;
  box-shadow: 0 12px 32px rgba(15, 23, 42, .14), 0 2px 6px rgba(15, 23, 42, .06);
  padding: 12px 12px 12px 18px; margin-bottom: 10px; font-family: var(--toastify-font-family);
}
.Toastify .Toastify__toast::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 5px; background: var(--rt-accent); }
.Toastify .Toastify__toast--success { --rt-accent: #16A34A; }
.Toastify .Toastify__toast--error { --rt-accent: #DC2626; }
.Toastify .Toastify__toast--warning { --rt-accent: #D97706; }
.Toastify .Toastify__toast--info, .Toastify .Toastify__toast--default { --rt-accent: #4F46E5; }
.Toastify .Toastify__toast-body { font-size: 14.5px; font-weight: 500; line-height: 1.5; padding: 2px 4px; gap: 4px; }
.Toastify .Toastify__toast-icon { width: 22px; margin-inline-end: 10px; }
.Toastify .Toastify__toast-icon svg { fill: var(--rt-accent) !important; }
.Toastify .Toastify__close-button { color: #94A3B8 !important; opacity: 1; align-self: center; }
.Toastify .Toastify__close-button:hover { color: #0F172A !important; }
.Toastify .Toastify__progress-bar { background: var(--rt-accent) !important; height: 3px; opacity: .55 !important; }
.Toastify .Toastify__progress-bar--bg { background: transparent !important; }
@media (max-width: 480px) {
  .Toastify__toast-container { padding: 8px; }
  .Toastify .Toastify__toast { margin-bottom: 8px; }
}
/* ---------- แท็บแบบปุ่มเลือก (antd Segmented) ---------- */
.ant-segmented.ant-segmented.ant-segmented {
  background: #EEF0FF;
  border: 1px solid #C7CCF5;
  padding: 4px;
  border-radius: 12px;
}
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item {
  color: #3730A3;
  font-weight: 600;
  border-radius: 9px;
  transition: background-color .15s, color .15s;
}
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item:hover:not(.ant-segmented-item-selected):not(.ant-segmented-item-disabled) {
  color: #4F46E5;
  background: rgba(79, 70, 229, .10);
}
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-selected,
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-thumb {
  background: #4F46E5;
  color: #FFFFFF;
  box-shadow: 0 2px 8px rgba(79, 70, 229, .35);
}
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-selected .ant-segmented-item-label,
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-selected .anticon {
  color: #FFFFFF;
}
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-disabled { color: #94A3B8; }
/* ขนาดพอดีเนื้อหา ไม่ยืดเต็มแถว (รวมที่ตั้ง block หรือหน้าที่ตั้ง width: 100% ไว้) — ยาวเกินจอเลื่อนซ้ายขวาได้ */
.ant-segmented.ant-segmented.ant-segmented { display: inline-flex !important; width: fit-content !important; max-width: 100%; overflow-x: auto; scrollbar-width: none; vertical-align: middle; }
.ant-segmented.ant-segmented.ant-segmented::-webkit-scrollbar { display: none; }
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-group { display: flex !important; width: auto !important; }
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item { flex: 0 0 auto !important; text-align: center; }
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-label {
  display: flex !important; align-items: center; justify-content: center; gap: 6px;
  min-height: 32px !important; line-height: 32px !important; padding: 0 14px !important; font-size: 14px; white-space: nowrap;
}
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-icon + * { margin-inline-start: 0; }
.ant-segmented.ant-segmented.ant-segmented-sm .ant-segmented-item-label { min-height: 26px !important; line-height: 26px !important; padding: 0 10px !important; font-size: 13px; }
.ant-segmented.ant-segmented.ant-segmented-lg .ant-segmented-item-label { min-height: 38px !important; line-height: 38px !important; padding: 0 16px !important; }
/* ตัวเลข/ข้อความย่อยที่หน้าต่าง ๆ ใส่สีเอง ให้อ่านออกบนพื้นเข้มของแท็บที่เลือก */
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-selected .ant-segmented-item-label * { color: inherit !important; }
/* แบบเต็มแถว (block) — แบ่งช่องเท่ากัน ข้อความอยู่กึ่งกลาง; ยาวเกินจอเลื่อนได้ */
.ant-segmented.ant-segmented.ant-segmented.ant-segmented-block { display: flex !important; width: 100% !important; min-width: 0; box-sizing: border-box; }
.ant-segmented.ant-segmented.ant-segmented.ant-segmented-block .ant-segmented-group { width: 100% !important; }
.ant-segmented.ant-segmented.ant-segmented.ant-segmented-block .ant-segmented-item { flex: 1 1 0 !important; min-width: max-content; }
/* แท็บของเมนูที่รวมหลายหน้า — พื้นเทา แท็บที่เลือกเป็นการ์ดขาวยกขึ้น ตัวอักษรสีธีม */
.ant-segmented.ant-segmented.ant-segmented.hub-seg { background: #E9EDF4; border: 1px solid #DCE2EC; padding: 5px; border-radius: 14px; }
.ant-segmented.ant-segmented.ant-segmented.hub-seg .ant-segmented-item { color: #475569; border-radius: 10px; }
.ant-segmented.ant-segmented.ant-segmented.hub-seg .ant-segmented-item:hover:not(.ant-segmented-item-selected) { color: #4F46E5; background: rgba(255,255,255,.55); }
.ant-segmented.ant-segmented.ant-segmented.hub-seg .ant-segmented-item-selected,
.ant-segmented.ant-segmented.ant-segmented.hub-seg .ant-segmented-thumb { background: #FFFFFF; color: #4F46E5; box-shadow: 0 1px 2px rgba(15,23,42,.08), 0 4px 12px rgba(15,23,42,.08); }
.ant-segmented.ant-segmented.ant-segmented.hub-seg .ant-segmented-item-selected .ant-segmented-item-label,
.ant-segmented.ant-segmented.ant-segmented.hub-seg .ant-segmented-item-selected .anticon { color: #4F46E5 !important; }
.ant-segmented.ant-segmented.ant-segmented.hub-seg .ant-segmented-item-label { min-height: 38px !important; line-height: 38px !important; font-weight: 700; }
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-label span > svg { vertical-align: -0.125em; }
@media (max-width: 480px) {
  .ant-segmented.ant-segmented.ant-segmented.ant-segmented-block .ant-segmented-item-label { padding: 0 9px !important; font-size: 13px; gap: 5px; }
  .ant-segmented.ant-segmented.ant-segmented.hub-seg { padding: 4px; }
}
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-selected .ant-tag { background: rgba(255,255,255,.2); color: #FFFFFF; border-color: transparent; }
`;

export default function GlobalStyles() {
    return <style data-global-styles>{css}</style>;
}
