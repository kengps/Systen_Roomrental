/**
 * สไตล์รวมทั้งแอป — ใส่เป็น <style> (ไม่ใช่ไฟล์ .css) เพื่อให้ themeEngine หมุนสีตามธีมที่เลือกได้
 * ใช้สีแบรนด์เดิม (#4F46E5 / #EEF0FF / #C7CCF5 / #3730A3) แล้วธีมอื่นจะเปลี่ยนเฉดให้เอง
 */
const css = `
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
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-label { min-height: 34px; line-height: 34px; padding: 0 14px; }
.ant-segmented.ant-segmented.ant-segmented-sm .ant-segmented-item-label { min-height: 26px; line-height: 26px; padding: 0 10px; }
/* ตัวเลข/ข้อความย่อยที่หน้าต่าง ๆ ใส่สีเอง ให้อ่านออกบนพื้นเข้มของแท็บที่เลือก */
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-selected .ant-segmented-item-label * { color: inherit; }
.ant-segmented.ant-segmented.ant-segmented .ant-segmented-item-selected .ant-tag { background: rgba(255,255,255,.2); color: #FFFFFF; border-color: transparent; }
`;

export default function GlobalStyles() {
    return <style data-global-styles>{css}</style>;
}
