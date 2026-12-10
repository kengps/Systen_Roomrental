import { SaveOutlined, ToolOutlined } from '@ant-design/icons';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Alert,
    Button,
    Card,
    DatePicker,
    Divider,
    Drawer,
    Empty,
    Form,
    Input,
    InputNumber,
    Segmented,
    Select,
    Space,
    Switch,
    Tag,
    Typography,
    message,
} from 'antd';
import Table from '../../../components/common/ResponsiveTable'; // มือถือ = รายการการ์ด
import dayjs from 'dayjs';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMobile } from '../../../contexts/MobileContext';
import { CategoryTag, Images, MessageThread, StatusTag, Timeline, thDateTime } from '../../../components/repairs/RepairParts.jsx';
import { STATUS, listRepairs, sendStaffRepairMessage, updateRepair } from '../../../service/api/repairs.js';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import PageHeader from '../../../components/common/PageHeader';

const { Title, Text } = Typography;

const FILTERS = [
    { value: 'active', label: 'ยังไม่เสร็จ' },
    { value: 'open', label: 'รอรับเรื่อง' },
    { value: 'done', label: 'รอผู้เช่ายืนยัน' },
    { value: 'closed', label: 'เรียบร้อย' },
    { value: 'rejected', label: 'ไม่รับเรื่อง' },
    { value: 'cancelled', label: 'ยกเลิก' },
    { value: 'all', label: 'ทั้งหมด' },
];
const STATUS_OPTIONS = ['open', 'accepted', 'in_progress', 'done', 'closed', 'rejected'].map((value) => ({ value, label: STATUS[value].text }));

function ManageForm({ r, apartmentId }) {
    const qc = useQueryClient();
    const [form] = Form.useForm();
    const status = Form.useWatch('status', form);
    const charge = Form.useWatch(['cost', 'chargeTenant'], form);
    const billed = !!r.cost?.billId;

    useEffect(() => {
        form.setFieldsValue({
            status: r.status,
            scheduledAt: r.scheduledAt ? dayjs(r.scheduledAt) : null,
            technician: r.technician || '',
            rejectReason: r.rejectReason || '',
            cost: { amount: r.cost?.amount || 0, chargeTenant: !!r.cost?.chargeTenant, note: r.cost?.note || '' },
        });
    }, [r, form]);

    const save = useMutation({
        mutationFn: (v) => updateRepair(r._id, {
            status: v.status,
            scheduledAt: v.scheduledAt ? v.scheduledAt.toISOString() : null,
            technician: v.technician,
            rejectReason: v.rejectReason,
            cost: v.cost,
        }),
        onSuccess: () => {
            message.success('บันทึกแล้ว ผู้เช่าจะได้รับแจ้งเตือน');
            qc.invalidateQueries({ queryKey: ['repairs', apartmentId] });
            qc.invalidateQueries({ queryKey: ['repair-counts', apartmentId] });
        },
        onError: (e) => message.error(e.message || 'บันทึกไม่สำเร็จ'),
    });

    if (r.status === 'cancelled') return <Alert type="info" showIcon message="ผู้เช่ายกเลิกเรื่องนี้แล้ว" />;

    return (
        <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v)}>
            <Space wrap size={12} style={{ width: '100%' }}>
                <Form.Item name="status" label="สถานะ" style={{ minWidth: 200, marginBottom: 12 }}>
                    <Select options={STATUS_OPTIONS} />
                </Form.Item>
                <Form.Item name="scheduledAt" label="นัดเข้าซ่อม" style={{ marginBottom: 12 }}>
                    <DatePicker showTime={{ format: 'HH:mm', minuteStep: 15 }} format="DD/MM/YYYY HH:mm" placeholder="เลือกวัน-เวลา" />
                </Form.Item>
                <Form.Item name="technician" label="ช่าง / ผู้รับผิดชอบ" style={{ marginBottom: 12 }}>
                    <Input maxLength={120} placeholder="เช่น ช่างสมชาย 08x-xxx-xxxx" />
                </Form.Item>
            </Space>
            {status === 'rejected' && (
                <Form.Item name="rejectReason" label="เหตุผลที่ไม่รับเรื่อง" rules={[{ required: true, whitespace: true, message: 'กรุณาระบุเหตุผล' }]}>
                    <Input.TextArea rows={2} maxLength={500} />
                </Form.Item>
            )}
            <Card size="small" title="ค่าใช้จ่าย" style={{ marginBottom: 12 }}>
                {billed && <Alert type="info" showIcon style={{ marginBottom: 12 }} message="ค่าซ่อมนี้รวมในบิลค่าเช่าแล้ว แก้ไขไม่ได้" />}
                <Space wrap size={16} align="start">
                    <Form.Item name={['cost', 'amount']} label="ค่าซ่อม (บาท)" style={{ marginBottom: 8 }}>
                        <InputNumber min={0} step={50} disabled={billed} style={{ width: 140 }} />
                    </Form.Item>
                    <Form.Item name={['cost', 'chargeTenant']} label="เรียกเก็บจากผู้เช่า" valuePropName="checked" style={{ marginBottom: 8 }}>
                        <Switch disabled={billed} />
                    </Form.Item>
                </Space>
                <Form.Item name={['cost', 'note']} label="หมายเหตุค่าใช้จ่าย" style={{ marginBottom: 0 }}>
                    <Input maxLength={300} placeholder="เช่น ผู้เช่าทำเสียหายเอง / หอออกให้" />
                </Form.Item>
                <Text type="secondary" style={{ fontSize: 13, display: 'block', marginTop: 8 }}>
                    {charge
                        ? 'เรียกเก็บ: เมื่อเรื่องเป็น "ซ่อมเสร็จ" หรือ "เรียบร้อย" หน้าออกบิลรอบถัดไปจะเติมค่าซ่อมเป็นรายการอื่นๆ ให้ (ลบออกได้ก่อนออกบิล)'
                        : 'ไม่เรียกเก็บ: บันทึกไว้เป็นค่าใช้จ่ายของหอ'}
                </Text>
            </Card>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={save.isPending}>บันทึกและแจ้งผู้เช่า</Button>
        </Form>
    );
}

function RepairDetail({ r, apartmentId }) {
    const qc = useQueryClient();
    const send = useMutation({
        mutationFn: (body) => sendStaffRepairMessage(r._id, body),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['repairs', apartmentId] }),
        onError: (e) => message.error(e.message || 'ส่งไม่สำเร็จ'),
    });
    return (
        <Space direction="vertical" size={14} style={{ width: '100%' }}>
            <Space wrap><StatusTag status={r.status} /><CategoryTag category={r.category} urgency={r.urgency} />
                {r.reopenCount ? <Tag color="orange">เปิดใหม่ {r.reopenCount} ครั้ง</Tag> : null}</Space>
            <Title level={4} style={{ margin: 0 }}>#{r.number} {r.title}</Title>
            <Text type="secondary">ห้อง {r.roomNumber || '-'} · {r.tenantName} · แจ้งเมื่อ {thDateTime(r.createdAt)}</Text>
            {r.detail && <div style={{ whiteSpace: 'pre-line' }}>{r.detail}</div>}
            <Images images={r.images} />
            {r.availableTime && <Text>เวลาที่ผู้เช่าสะดวก: <b>{r.availableTime}</b></Text>}

            <Divider style={{ margin: '4px 0' }}>จัดการ</Divider>
            <ManageForm r={r} apartmentId={apartmentId} />

            <Divider style={{ margin: '4px 0' }}>ข้อความกับผู้เช่า</Divider>
            <MessageThread messages={r.messages} me="staff" disabled={r.status === 'cancelled'} sending={send.isPending} onSend={(b) => send.mutateAsync(b)} />

            <Divider style={{ margin: '4px 0' }}>ความคืบหน้า</Divider>
            <Timeline items={r.timeline} />
        </Space>
    );
}

export default function RepairsPage() {
    const { isMobile } = useMobile();
    const { currentApartmentId: apartmentId } = persistMiddleware();
    const [params, setParams] = useSearchParams();
    const [status, setStatus] = useState('active');
    const [q, setQ] = useState('');
    const [search, setSearch] = useState('');
    const openId = params.get('id');

    const { data = [], isFetching, error } = useQuery({
        queryKey: ['repairs', apartmentId, status, search],
        queryFn: () => listRepairs(apartmentId, { status, q: search || undefined }),
        enabled: !!apartmentId,
        placeholderData: keepPreviousData,
        refetchInterval: 60_000,
    });
    // เปิดจากลิงก์แจ้งเตือน (?id=) ที่ไม่อยู่ในตัวกรองปัจจุบัน → ดึงจาก "ทั้งหมด"
    const { data: all = [] } = useQuery({
        queryKey: ['repairs', apartmentId, 'all', ''],
        queryFn: () => listRepairs(apartmentId, { status: 'all' }),
        enabled: !!apartmentId && !!openId && !data.some((r) => r._id === openId),
    });
    const current = useMemo(() => data.find((r) => r._id === openId) || all.find((r) => r._id === openId), [data, all, openId]);

    const columns = [
        { title: '#', dataIndex: 'number', width: 60 },
        { title: 'ห้อง', dataIndex: 'roomNumber', width: 80 },
        {
            title: 'เรื่อง', key: 'title',
            render: (_, r) => (
                <Space direction="vertical" size={2}>
                    <Text strong>{r.title}</Text>
                    <Space size={4} wrap>
                        <CategoryTag category={r.category} urgency={r.urgency} />
                        {r.messages?.length ? <Text type="secondary" style={{ fontSize: 12 }}>ข้อความ {r.messages.length}</Text> : null}
                    </Space>
                </Space>
            ),
        },
        { title: 'สถานะ', dataIndex: 'status', width: 150, render: (v) => <StatusTag status={v} /> },
        { title: 'นัดซ่อม', dataIndex: 'scheduledAt', width: 160, render: (v) => (v ? thDateTime(v) : '-') },
        { title: 'แจ้งเมื่อ', dataIndex: 'createdAt', width: 160, render: (v) => thDateTime(v) },
    ];

    return (
        <div style={{ padding: 'clamp(12px, 3vw, 32px)' }}>
            <PageHeader
                icon={<ToolOutlined />}
                title="แจ้งซ่อม"
                subtitle="รับเรื่อง นัดวันซ่อม และติดตามงานซ่อมที่ผู้เช่าแจ้งเข้ามา"
            />
            {!apartmentId ? <Alert type="info" showIcon message="กรุณาเลือกหอพักก่อน" /> : (
                <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    <div style={{ overflowX: 'auto' }}>
                        <Segmented block options={FILTERS} value={status} onChange={setStatus} />
                    </div>
                    <Input.Search allowClear placeholder="ค้นหาห้อง ชื่อ หรือเรื่อง" style={{ maxWidth: 320 }}
                        value={q} onChange={(e) => setQ(e.target.value)} onSearch={(v) => setSearch(v.trim())} />
                    {error ? <Alert type="error" showIcon message={error.message} /> : (
                        <Table
                            rowKey="_id"
                            size="middle"
                            loading={isFetching}
                            columns={columns}
                            dataSource={data}
                            scroll={{ x: 760 }}
                            pagination={{ pageSize: 20, hideOnSinglePage: true }}
                            locale={{ emptyText: <Empty description="ไม่มีเรื่องแจ้งซ่อม" /> }}
                            onRow={(r) => ({
                                onClick: () => setParams({ id: r._id }),
                                style: { cursor: 'pointer', background: r.status === 'open' && r.urgency === 'urgent' ? '#FFF5F5' : undefined },
                            })}
                        />
                    )}
                </Space>
            )}
            <Drawer open={!!current} onClose={() => setParams({})} width={isMobile ? '100%' : 640} title="เรื่องแจ้งซ่อม" destroyOnClose>
                {current && <RepairDetail r={current} apartmentId={apartmentId} />}
            </Drawer>
        </div>
    );
}
