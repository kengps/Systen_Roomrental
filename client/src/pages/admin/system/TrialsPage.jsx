/**
 * Developer: รายชื่อหอที่สมัครทดลองใช้ — ต่ออายุ / เปลี่ยนเป็นลูกค้าจริง
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, ConfigProvider, InputNumber, Popconfirm, Space, Tag, message } from 'antd';
import Table from '../../../components/common/ResponsiveTable'; // มือถือ = รายการการ์ด
import { useState } from 'react';
import { listTrials, updateTrial } from '../../../service/api/trial';
import PageHeader from '../../../components/common/PageHeader';
import { ExperimentOutlined } from '@ant-design/icons';

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const fmt = (d) => (d ? new Date(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '-');

export default function TrialsPage() {
    const qc = useQueryClient();
    const [days, setDays] = useState(30);
    const { data = [], isLoading } = useQuery({ queryKey: ['trials'], queryFn: listTrials });

    const act = async (id, action) => {
        try {
            await updateTrial(id, action, days);
            message.success(action === 'paid' ? 'เปลี่ยนเป็นลูกค้าจริงแล้ว' : `ต่ออายุ ${days} วันแล้ว`);
            qc.invalidateQueries({ queryKey: ['trials'] });
        } catch (e) {
            message.error(e?.message || 'ทำรายการไม่สำเร็จ');
        }
    };

    const columns = [
        {
            title: 'หอ / ลิงก์', key: 'apt', render: (_, r) => (
                <div>
                    {(r.apartments || []).map((a) => (
                        <div key={a.slug || a.name}><strong>{a.name}</strong> <span style={{ color: '#5B6478' }}>{a.slug ? `?h=${a.slug}` : ''} · {a.rooms} ห้อง</span></div>
                    ))}
                    <div style={{ fontSize: 12, color: '#5B6478' }}>สมัคร {fmt(r.createdAt)} · เข้าล่าสุด {fmt(r.lastLogin)}</div>
                </div>
            ),
        },
        {
            title: 'ผู้ติดต่อ', key: 'contact', render: (_, r) => (
                <div>
                    <div>{r.name || '-'} <span style={{ color: '#5B6478' }}>({r.username})</span></div>
                    <div style={{ fontSize: 12 }}>{r.phone}{r.email ? ` · ${r.email}` : ''}</div>
                </div>
            ),
        },
        {
            title: 'สถานะ', key: 'st', width: 170, render: (_, r) => r.plan === 'paid'
                ? <Tag color="green">ลูกค้าจริง</Tag>
                : r.expired
                    ? <Tag color="red">หมดอายุ {fmt(r.endsAt)}</Tag>
                    : <Tag color="orange">เหลือ {r.daysLeft} วัน (ถึง {fmt(r.endsAt)})</Tag>,
        },
        {
            title: '', key: 'act', width: 220, render: (_, r) => (
                <Space wrap>
                    <Button size="small" onClick={() => act(r._id, 'extend')}>ต่อ {days} วัน</Button>
                    {r.plan !== 'paid' && (
                        <Popconfirm title="เปลี่ยนเป็นลูกค้าจริง (ไม่มีวันหมดอายุ)?" okText="ยืนยัน" cancelText="ยกเลิก" onConfirm={() => act(r._id, 'paid')}>
                            <Button size="small" type="primary">เป็นลูกค้าจริง</Button>
                        </Popconfirm>
                    )}
                </Space>
            ),
        },
    ];

    return (
        <ConfigProvider theme={{ token: { colorPrimary: '#4F46E5', borderRadius: 12, fontFamily: FONT } }}>
            <div style={{ padding: 'clamp(12px, 3vw, 32px)', fontFamily: FONT }}>
                <div>
                    <PageHeader icon={<ExperimentOutlined />} title="หอทดลองใช้" subtitle="รายชื่อหอที่สมัครทดลองใช้ฟรี ต่ออายุ หรือเปลี่ยนเป็นลูกค้าจริง" />
                </div>
                <div style={{ background: '#fff', border: '1px solid #E6E8F0', borderRadius: 20, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 600 }}>รายชื่อหอทดลองใช้</span>
                        <span>ต่ออายุครั้งละ <InputNumber min={1} max={365} value={days} onChange={(v) => setDays(v || 30)} style={{ width: 80 }} /> วัน</span>
                    </div>
                    <Table rowKey="_id" loading={isLoading} columns={columns} dataSource={data} size="small" scroll={{ x: 760 }} pagination={{ pageSize: 50 }} />
                </div>
            </div>
        </ConfigProvider>
    );
}
