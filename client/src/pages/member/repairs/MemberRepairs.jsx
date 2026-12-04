import { CalendarOutlined, PlusOutlined, ToolOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Alert, Button, ConfigProvider, Divider, Drawer, Empty, Form, Input, Modal, Popconfirm, Radio, Skeleton, Space, Typography, message,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMobile } from '../../../contexts/MobileContext';
import RepairImageUpload from '../../../components/repairs/RepairImageUpload.jsx';
import { CategoryTag, Images, MessageThread, StatusTag, Timeline, baht, thDateTime } from '../../../components/repairs/RepairParts.jsx';
import {
    CATEGORY, cancelMyRepair, confirmMyRepair, createRepair, getMyRepairs, sendMyRepairMessage,
} from '../../../service/api/repairs.js';

const { Text, Title } = Typography;
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const css = `
.mr-wrap { max-width: 860px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; font-family: ${FONT}; }
.mr-card { background: #fff; border: 1px solid #E6E8F0; border-radius: 16px; padding: 14px 16px; display: flex; flex-direction: column; gap: 6px;
  cursor: pointer; text-align: left; width: 100%; font: inherit; color: inherit; }
.mr-card:hover { border-color: #C7CCF5; }
.mr-card:focus-visible { outline: 2px solid #4F46E5; outline-offset: 2px; }
.mr-card h3 { margin: 0; font-size: 16px; font-weight: 700; word-break: break-word; }
.mr-meta { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 13px; color: #5B6478; }
`;

function NewRepairModal({ open, onClose }) {
    const qc = useQueryClient();
    const [form] = Form.useForm();
    const create = useMutation({
        mutationFn: (v) => createRepair(v),
        onSuccess: () => {
            message.success('ส่งเรื่องแจ้งซ่อมแล้ว');
            qc.invalidateQueries({ queryKey: ['my-repairs'] });
            onClose();
        },
        onError: (e) => message.error(e.message || 'ส่งไม่สำเร็จ'),
    });
    return (
        <Modal open={open} title="แจ้งซ่อม" onCancel={onClose} okText="ส่งเรื่อง" cancelText="ยกเลิก"
            confirmLoading={create.isPending} onOk={() => form.submit()} destroyOnClose>
            <Form form={form} layout="vertical" preserve={false} onFinish={(v) => create.mutate(v)}
                initialValues={{ category: 'other', urgency: 'normal', images: [] }}>
                <Form.Item name="category" label="หมวด">
                    <Radio.Group optionType="button" options={Object.entries(CATEGORY).map(([value, label]) => ({ value, label }))} />
                </Form.Item>
                <Form.Item name="title" label="เกิดอะไรขึ้น" rules={[{ required: true, whitespace: true, message: 'กรุณากรอกหัวข้อ' }]}>
                    <Input maxLength={120} placeholder="เช่น ก๊อกน้ำในห้องน้ำรั่ว" />
                </Form.Item>
                <Form.Item name="detail" label="รายละเอียด">
                    <Input.TextArea rows={3} maxLength={2000} placeholder="อาการ ตำแหน่ง เริ่มเป็นเมื่อไร (ไม่บังคับ)" />
                </Form.Item>
                <Form.Item name="images" label="รูปประกอบ (ไม่เกิน 3 รูป)">
                    <RepairImageUpload max={3} />
                </Form.Item>
                <Form.Item name="urgency" label="ความเร่งด่วน">
                    <Radio.Group options={[{ value: 'normal', label: 'ปกติ' }, { value: 'urgent', label: 'ด่วน (เช่น น้ำรั่วมาก ไฟดับทั้งห้อง)' }]} />
                </Form.Item>
                <Form.Item name="availableTime" label="ช่วงเวลาที่สะดวกให้เข้าห้อง" style={{ marginBottom: 0 }}>
                    <Input maxLength={200} placeholder="เช่น เสาร์-อาทิตย์ช่วงเช้า / เข้าได้เลยไม่ต้องรอ" />
                </Form.Item>
            </Form>
        </Modal>
    );
}

function RepairDetail({ r }) {
    const qc = useQueryClient();
    const [notOk, setNotOk] = useState(false);
    const [note, setNote] = useState('');
    const setData = (d) => qc.setQueryData(['my-repairs'], (list = []) => list.map((x) => (x._id === d._id ? d : x)));
    const onErr = (e) => message.error(e.message || 'ทำรายการไม่สำเร็จ');

    const send = useMutation({ mutationFn: (body) => sendMyRepairMessage(r._id, body), onSuccess: setData, onError: onErr });
    const cancel = useMutation({ mutationFn: () => cancelMyRepair(r._id), onSuccess: (d) => { setData(d); message.success('ยกเลิกเรื่องแล้ว'); }, onError: onErr });
    const confirm = useMutation({
        mutationFn: ({ ok, note: n }) => confirmMyRepair(r._id, ok, n),
        onSuccess: (d, v) => { setData(d); setNotOk(false); setNote(''); message.success(v.ok ? 'ขอบคุณที่ยืนยัน' : 'แจ้งเจ้าของหอแล้ว'); },
        onError: onErr,
    });

    return (
        <Space direction="vertical" size={14} style={{ width: '100%' }}>
            <Space wrap><StatusTag status={r.status} /><CategoryTag category={r.category} urgency={r.urgency} /></Space>
            <Title level={4} style={{ margin: 0 }}>#{r.number} {r.title}</Title>
            <Text type="secondary">แจ้งเมื่อ {thDateTime(r.createdAt)}</Text>
            {r.detail && <div style={{ whiteSpace: 'pre-line' }}>{r.detail}</div>}
            <Images images={r.images} />
            {r.availableTime && <Text>เวลาที่สะดวก: {r.availableTime}</Text>}

            {r.scheduledAt && ['accepted', 'in_progress'].includes(r.status) && (
                <Alert type="info" showIcon icon={<CalendarOutlined />}
                    message={`นัดเข้าซ่อม ${thDateTime(r.scheduledAt)}`} description={r.technician ? `ช่าง: ${r.technician}` : undefined} />
            )}
            {r.status === 'rejected' && <Alert type="error" showIcon message="ไม่รับเรื่อง" description={r.rejectReason} />}
            {r.cost?.chargeTenant && r.cost?.amount > 0 && (
                <Alert type="warning" showIcon
                    message={`ค่าซ่อม ${baht(r.cost.amount)} บาท`}
                    description={`${r.cost.billId ? 'รวมในบิลค่าเช่าแล้ว' : 'จะรวมในบิลค่าเช่ารอบถัดไป'}${r.cost.note ? ` · ${r.cost.note}` : ''}`} />
            )}

            {r.status === 'done' && (
                <Alert
                    type="success"
                    message="เจ้าของหอแจ้งว่าซ่อมเสร็จแล้ว"
                    description={
                        <Space direction="vertical" style={{ width: '100%' }}>
                            <span>กรุณาตรวจดู ถ้าไม่ยืนยันภายใน 7 วัน ระบบจะปิดเรื่องให้</span>
                            {!notOk ? (
                                <Space wrap>
                                    <Button type="primary" loading={confirm.isPending} onClick={() => confirm.mutate({ ok: true, note: '' })}>เรียบร้อย</Button>
                                    <Button onClick={() => setNotOk(true)}>ยังไม่เรียบร้อย</Button>
                                </Space>
                            ) : (
                                <>
                                    <Input.TextArea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="ยังไม่เรียบร้อยตรงไหน" />
                                    <Space>
                                        <Button type="primary" danger disabled={!note.trim()} loading={confirm.isPending}
                                            onClick={() => confirm.mutate({ ok: false, note: note.trim() })}>แจ้งเจ้าของหอ</Button>
                                        <Button onClick={() => setNotOk(false)}>ยกเลิก</Button>
                                    </Space>
                                </>
                            )}
                        </Space>
                    }
                />
            )}
            {r.status === 'open' && (
                <Popconfirm title="ยกเลิกเรื่องแจ้งซ่อมนี้?" okText="ยกเลิกเรื่อง" cancelText="ไม่" okButtonProps={{ danger: true }} onConfirm={() => cancel.mutateAsync()}>
                    <Button danger loading={cancel.isPending}>ยกเลิกเรื่องนี้</Button>
                </Popconfirm>
            )}

            <Divider style={{ margin: '4px 0' }}>ข้อความ</Divider>
            <MessageThread messages={r.messages} me="tenant" disabled={r.status === 'cancelled'} sending={send.isPending} onSend={(b) => send.mutateAsync(b)} />

            <Divider style={{ margin: '4px 0' }}>ความคืบหน้า</Divider>
            <Timeline items={r.timeline} />
        </Space>
    );
}

export default function MemberRepairs() {
    const { isMobile } = useMobile();
    const [params, setParams] = useSearchParams();
    const [creating, setCreating] = useState(false);
    const { data = [], isLoading, error } = useQuery({ queryKey: ['my-repairs'], queryFn: getMyRepairs, refetchInterval: 60_000 });
    const openId = params.get('id');
    const current = useMemo(() => data.find((r) => r._id === openId), [data, openId]);
    useEffect(() => { if (openId && !isLoading && !current) setParams({}, { replace: true }); }, [openId, isLoading, current, setParams]);

    return (
        <ConfigProvider theme={{ token: { fontFamily: FONT, colorPrimary: '#4F46E5' } }}>
            <style>{css}</style>
            <div className="mr-wrap">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, display: 'flex', gap: 10, alignItems: 'center' }}>
                        <ToolOutlined style={{ color: '#4F46E5' }} aria-hidden="true" /> แจ้งซ่อม
                    </h1>
                    <Button type="primary" size="large" icon={<PlusOutlined />} onClick={() => setCreating(true)}>แจ้งซ่อมใหม่</Button>
                </div>
                {isLoading ? <Skeleton active /> : error ? <Alert type="error" showIcon message={error.message} /> : data.length === 0 ? (
                    <div className="mr-card" style={{ cursor: 'default' }}><Empty description="ยังไม่มีเรื่องแจ้งซ่อม" /></div>
                ) : data.map((r) => (
                    <button key={r._id} type="button" className="mr-card" onClick={() => setParams({ id: r._id })}
                        style={r.status === 'done' ? { borderColor: '#5EEAD4' } : undefined}>
                        <div className="mr-meta">
                            <StatusTag status={r.status} />
                            <CategoryTag category={r.category} urgency={r.urgency} />
                            <span>#{r.number} · {thDateTime(r.createdAt)}</span>
                        </div>
                        <h3>{r.title}</h3>
                        {r.status === 'done' && <Text type="success">ซ่อมเสร็จแล้ว กดเพื่อยืนยัน</Text>}
                        {r.scheduledAt && ['accepted', 'in_progress'].includes(r.status) && <Text type="secondary">นัดเข้าซ่อม {thDateTime(r.scheduledAt)}</Text>}
                        {r.messages?.length ? <Text type="secondary" style={{ fontSize: 13 }}>ข้อความ {r.messages.length} รายการ</Text> : null}
                    </button>
                ))}
            </div>
            <NewRepairModal open={creating} onClose={() => setCreating(false)} />
            <Drawer open={!!current} onClose={() => setParams({})} width={isMobile ? '100%' : 560} title="รายละเอียดแจ้งซ่อม" destroyOnClose>
                {current && <RepairDetail r={current} />}
            </Drawer>
        </ConfigProvider>
    );
}
