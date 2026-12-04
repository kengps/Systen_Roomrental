import { SendOutlined } from '@ant-design/icons';
import { Button, Empty, Image, Input, Space, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { CATEGORY, STATUS } from '../../service/api/repairs.js';
import RepairImageUpload from './RepairImageUpload.jsx';

const { Text } = Typography;
const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const thDateTime = (d) => {
    if (!d) return '';
    const x = dayjs(d);
    return `${x.date()} ${THAI_MONTHS[x.month()]} ${x.year() + 543} ${x.format('HH:mm')} น.`;
};
export const baht = (n) => (Number(n) || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });

export function StatusTag({ status }) {
    const s = STATUS[status] || { text: status, color: 'default' };
    return <Tag color={s.color} style={{ marginInlineEnd: 0 }}>{s.text}</Tag>;
}

export function CategoryTag({ category, urgency }) {
    return (
        <Space size={4} wrap>
            <Tag style={{ marginInlineEnd: 0 }}>{CATEGORY[category] || 'อื่นๆ'}</Tag>
            {urgency === 'urgent' && <Tag color="red" style={{ marginInlineEnd: 0 }}>ด่วน</Tag>}
        </Space>
    );
}

export function Images({ images = [], size = 84 }) {
    if (!images.length) return null;
    return (
        <Image.PreviewGroup>
            <Space wrap size={8}>
                {images.map((img) => (
                    <Image key={img.key} src={img.url} width={size} height={size} style={{ objectFit: 'cover', borderRadius: 8 }} alt="รูปประกอบ" />
                ))}
            </Space>
        </Image.PreviewGroup>
    );
}

const TL_LABEL = { ...Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.text])), open: 'แจ้งเรื่อง / รอรับเรื่อง' };
const BY = { tenant: 'ผู้เช่า', staff: 'เจ้าของหอ', system: 'ระบบ' };

export function Timeline({ items = [] }) {
    if (!items.length) return null;
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {items.map((t, i) => (
                <div key={i} style={{ display: 'flex', gap: 10, fontSize: 13 }}>
                    <Text type="secondary" style={{ flex: 'none', width: 150 }}>{thDateTime(t.at)}</Text>
                    <span>
                        <b>{TL_LABEL[t.status] || t.status}</b>
                        <Text type="secondary"> · {BY[t.by] || ''}</Text>
                        {t.note ? <div style={{ whiteSpace: 'pre-line' }}>{t.note}</div> : null}
                    </span>
                </div>
            ))}
        </div>
    );
}

/**
 * ข้อความในเรื่องแจ้งซ่อม — me = 'tenant' | 'staff' (ฝั่งที่เปิดดูอยู่ แสดงทางขวา)
 * onSend({ text, images }) → Promise
 */
export function MessageThread({ messages = [], me, onSend, disabled, sending }) {
    const [text, setText] = useState('');
    const [images, setImages] = useState([]);
    const [showUpload, setShowUpload] = useState(false);

    const send = async () => {
        if (!text.trim() && !images.length) return;
        await onSend({ text: text.trim(), images });
        setText('');
        setImages([]);
        setShowUpload(false);
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {messages.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีข้อความ" style={{ margin: '8px 0' }} />
            ) : messages.map((m) => {
                const mine = m.by === me;
                return (
                    <div key={m._id || m.at} style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start' }}>
                        <div style={{
                            maxWidth: '85%', padding: '8px 12px', borderRadius: 14,
                            background: mine ? '#4F46E5' : '#F1F3F9', color: mine ? '#fff' : '#0F172A',
                        }}>
                            <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 2 }}>
                                {m.by === 'staff' ? 'เจ้าของหอ' : (m.name || 'ผู้เช่า')} · {thDateTime(m.at)}
                            </div>
                            {m.text && <div style={{ whiteSpace: 'pre-line', wordBreak: 'break-word', lineHeight: 1.6 }}>{m.text}</div>}
                            {m.images?.length ? <div style={{ marginTop: 6 }}><Images images={m.images} size={72} /></div> : null}
                        </div>
                    </div>
                );
            })}
            {!disabled && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                    {showUpload && <RepairImageUpload value={images} onChange={setImages} max={3} />}
                    <Space.Compact style={{ width: '100%' }}>
                        <Input.TextArea
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder="พิมพ์ข้อความ…"
                            autoSize={{ minRows: 1, maxRows: 4 }}
                            maxLength={1000}
                            onPressEnter={(e) => { if (!e.shiftKey) { e.preventDefault(); send(); } }}
                        />
                        <Button type="primary" icon={<SendOutlined />} loading={sending} onClick={send} aria-label="ส่งข้อความ" />
                    </Space.Compact>
                    <div>
                        <Button size="small" type="link" style={{ padding: 0 }} onClick={() => setShowUpload((v) => !v)}>
                            {showUpload ? 'ซ่อนการแนบรูป' : 'แนบรูป'}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
