import { BgColorsOutlined, CheckOutlined } from '@ant-design/icons';
import { Dropdown, Tooltip } from 'antd';
import { useEffect, useState } from 'react';
import { THEMES, applyTheme, getTheme } from '../../theme/themeEngine';

/** ปุ่มเลือกธีมสี (เก็บในเครื่องนี้) */
export default function ThemePicker({ className = 'ah-btn ah-btn--plain', style }) {
    const [current, setCurrent] = useState(getTheme());
    useEffect(() => {
        const on = (e) => setCurrent(e.detail);
        window.addEventListener('app-theme-change', on);
        return () => window.removeEventListener('app-theme-change', on);
    }, []);

    const items = Object.entries(THEMES).map(([id, t]) => ({
        key: id,
        label: (
            <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 190 }}>
                <span aria-hidden="true" style={{ display: 'inline-flex', borderRadius: 8, overflow: 'hidden', border: '1px solid #E6E8F0' }}>
                    {t.swatch.map((c) => <span key={c} style={{ width: 14, height: 22, background: c }} />)}
                </span>
                <span style={{ flex: 1 }}>{t.name}{t.note ? <span style={{ color: '#5B6478', fontSize: 12 }}> · {t.note}</span> : null}</span>
                {current === id && <CheckOutlined />}
            </span>
        ),
    }));

    return (
        <Dropdown
            trigger={['click']}
            placement="bottomRight"
            menu={{ items, selectable: true, selectedKeys: [current], onClick: ({ key }) => { applyTheme(key); setCurrent(key); } }}
        >
            <Tooltip title="ธีมสี">
                <button type="button" className={className} style={style} aria-label="เลือกธีมสี">
                    <BgColorsOutlined style={{ fontSize: 20 }} />
                </button>
            </Tooltip>
        </Dropdown>
    );
}
