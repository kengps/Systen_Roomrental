import { Segmented } from 'antd';
import { LEVEL_OPTIONS } from './presets';

const css = `
.up-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 10px 0; border-bottom: 1px solid #EEF0F5; }
.up-row:last-child { border-bottom: 0; }
.up-name { min-width: 0; flex: 1 1 200px; }
.up-row .ant-segmented { max-width: 100%; }
@media (max-width: 520px) { .up-row .ant-segmented { width: 100%; } .up-row .ant-segmented-group { display: flex; } .up-row .ant-segmented-item { flex: 1; text-align: center; } }
`;

/** รายการเมนู + ตัวเลือก ไม่เห็น/ดูอย่างเดียว/แก้ไขได้ (value = { menuKey: level }) */
export default function PermissionEditor({ menus = [], value = {}, onChange }) {
    return (
        <div>
            <style>{css}</style>
            {menus.map((m) => (
                <div className="up-row" key={m.key}>
                    <div className="up-name">
                        <div style={{ fontWeight: 600 }}>{m.label}</div>
                        <div style={{ fontSize: 12, color: '#94A3B8' }}>{m.group}</div>
                    </div>
                    <Segmented size="small" value={value[m.key] || 'edit'}
                        onChange={(v) => onChange?.({ ...value, [m.key]: v })}
                        options={LEVEL_OPTIONS.map((o) => ({ ...o, disabled: m.noEdit && o.value === 'edit' }))} />
                </div>
            ))}
        </div>
    );
}
