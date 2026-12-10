import { ArrowDownOutlined, ArrowUpOutlined, MinusOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import { changeOf } from '../../utilities/change';

/**
 * ป้ายเปลี่ยนแปลงเทียบเดือนก่อน เช่น ▲ 20% (+2 หน่วย)
 * kind: 'cost' (ขึ้น = ส้ม, ลง = เขียว) | 'income' (ขึ้น = เขียว, ลง = แดง) | 'neutral'
 */
export default function ChangeTag({ cur, prev, kind = 'cost', unit = '', showDiff = true, label = 'เทียบเดือนก่อน', size = 12 }) {
    const ch = changeOf(cur, prev);
    if (!ch) return null;
    const good = kind === 'income' ? ch.dir === 'up' : ch.dir === 'down';
    const bad = kind === 'income' ? ch.dir === 'down' : ch.dir === 'up';
    const color = kind === 'neutral' || ch.dir === 'same' ? '#64748B' : good ? '#15803D' : bad ? (kind === 'income' ? '#BE123C' : '#B45309') : '#64748B';
    const bg = kind === 'neutral' || ch.dir === 'same' ? '#F1F5F9' : good ? '#E7F7EE' : kind === 'income' ? '#FFE4E9' : '#FEF1DC';
    const Icon = ch.dir === 'up' ? ArrowUpOutlined : ch.dir === 'down' ? ArrowDownOutlined : MinusOutlined;
    const fmt = (n) => Math.abs(n).toLocaleString('th-TH', { maximumFractionDigits: 2 });
    const text = ch.dir === 'same' ? 'เท่าเดิม'
        : ch.pct === null ? `${ch.diff > 0 ? '+' : '−'}${fmt(ch.diff)}${unit ? ` ${unit}` : ''}`
            : `${fmt(ch.pct)}%${showDiff ? ` (${ch.diff > 0 ? '+' : '−'}${fmt(ch.diff)}${unit ? ` ${unit}` : ''})` : ''}`;
    return (
        <Tooltip title={`${label}: ${Number(prev).toLocaleString('th-TH')}${unit ? ` ${unit}` : ''} → ${Number(cur).toLocaleString('th-TH')}${unit ? ` ${unit}` : ''}`}>
            <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: size, fontWeight: 600, lineHeight: 1.6,
                color, background: bg, borderRadius: 999, padding: '0 8px', whiteSpace: 'nowrap',
            }}>
                <Icon style={{ fontSize: size - 2 }} />{text}
            </span>
        </Tooltip>
    );
}
