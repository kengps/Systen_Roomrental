import { DeleteOutlined, EditOutlined, PlusOutlined, PushpinFilled, SendOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Alert,
    Button,
    Checkbox,
    DatePicker,
    Empty,
    Form,
    Input,
    Modal,
    Popconfirm,
    Select,
    Space,
    Switch,
    Tag,
    Tooltip,
    Typography,
    message,
} from 'antd';
import Table from '../../../components/common/ResponsiveTable'; // มือถือ = รายการการ์ด
import dayjs from 'dayjs';
import { useState } from 'react';
import {
    createAnnouncement, deleteAnnouncement, listAnnouncements, sendAnnouncementTelegram, updateAnnouncement,
} from '../../../service/api/notify.js';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import PageHeader from '../../../components/common/PageHeader';
import { NotificationOutlined } from '@ant-design/icons';

const { Title, Text, Paragraph } = Typography;

export const LEVELS = {
    info: { label: 'ทั่วไป', color: 'blue' },
    important: { label: 'สำคัญ', color: 'orange' },
    urgent: { label: 'ด่วน', color: 'red' },
};

/** สถานะข้อความวิ่ง ณ ตอนนี้ */
export const marqueeState = (a, now = dayjs()) => {
    if (!a?.marquee || !a.marqueeEnd) return { color: 'default', text: 'ไม่แสดงเป็นข้อความวิ่ง' };
    if (a.marqueeStart && dayjs(a.marqueeStart).isAfter(now)) return { color: 'gold', text: `เริ่มวิ่ง ${dayjs(a.marqueeStart).format('DD/MM HH:mm')}` };
    if (dayjs(a.marqueeEnd).isAfter(now)) return { color: 'green', text: `กำลังวิ่ง ถึง ${dayjs(a.marqueeEnd).format('DD/MM HH:mm')}` };
    return { color: 'default', text: 'ข้อความวิ่งหมดเวลาแล้ว' };
};

function AnnouncementForm({ open, initial, onClose, apartmentId }) {
    const qc = useQueryClient();
    const [form] = Form.useForm();
    const isEdit = !!initial?._id;
    const marquee = Form.useWatch('marquee', form);

    const save = useMutation({
        mutationFn: (v) => {
            const payload = {
                title: v.title, body: v.body || '', level: v.level, pinned: !!v.pinned,
                marquee: !!v.marquee,
                marqueeStart: v.marquee ? v.range?.[0]?.toISOString() : null,
                marqueeEnd: v.marquee ? v.range?.[1]?.toISOString() : null,
            };
            return isEdit
                ? updateAnnouncement(initial._id, payload)
                : createAnnouncement({ ...payload, apartmentId, sendTelegram: !!v.sendTelegram });
        },
        onSuccess: (_, v) => {
            message.success(isEdit ? 'บันทึกประกาศแล้ว' : v.sendTelegram ? 'สร้างประกาศแล้ว กำลังส่งทาง Telegram' : 'สร้างประกาศแล้ว');
            qc.invalidateQueries({ queryKey: ['announcements', apartmentId] });
            if (v.sendTelegram) setTimeout(() => qc.invalidateQueries({ queryKey: ['announcements', apartmentId] }), 6000);
            onClose();
        },
        onError: (e) => message.error(e.message || 'บันทึกไม่สำเร็จ'),
    });

    const initialValues = initial?._id ? {
        title: initial.title, body: initial.body, level: initial.level || 'info', pinned: !!initial.pinned,
        marquee: !!initial.marquee,
        range: initial.marquee ? [initial.marqueeStart ? dayjs(initial.marqueeStart) : dayjs(), initial.marqueeEnd ? dayjs(initial.marqueeEnd) : null] : [dayjs(), dayjs().add(3, 'day').endOf('day')],
    } : { level: 'info', marquee: true, pinned: false, sendTelegram: false, range: [dayjs(), dayjs().add(3, 'day').endOf('day')] };

    return (
        <Modal
            open={open}
            title={isEdit ? 'แก้ไขประกาศ' : 'สร้างประกาศ'}
            onCancel={onClose}
            okText={isEdit ? 'บันทึก' : 'สร้างประกาศ'}
            cancelText="ยกเลิก"
            confirmLoading={save.isPending}
            onOk={() => form.submit()}
            destroyOnClose
            width={620}
        >
            <Form form={form} layout="vertical" initialValues={initialValues} onFinish={(v) => save.mutate(v)} preserve={false}>
                <Form.Item name="title" label="หัวข้อ" rules={[{ required: true, whitespace: true, message: 'กรุณากรอกหัวข้อ' }, { max: 150 }]}>
                    <Input placeholder="เช่น ปิดน้ำซ่อมท่อ วันเสาร์ 9:00–12:00" maxLength={150} showCount />
                </Form.Item>
                <Form.Item name="body" label="รายละเอียด" rules={[{ max: 3000 }]}>
                    <Input.TextArea rows={4} maxLength={3000} showCount placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)" />
                </Form.Item>
                <Space size={24} wrap>
                    <Form.Item name="level" label="ระดับ">
                        <Select style={{ width: 140 }} options={Object.entries(LEVELS).map(([value, l]) => ({ value, label: l.label }))} />
                    </Form.Item>
                    <Form.Item name="pinned" label="ปักหมุดไว้บนสุด" valuePropName="checked">
                        <Switch />
                    </Form.Item>
                    <Form.Item name="marquee" label="แสดงเป็นข้อความวิ่ง" valuePropName="checked">
                        <Switch />
                    </Form.Item>
                </Space>
                {marquee && (
                    <Form.Item
                        name="range"
                        label="ช่วงเวลาที่ข้อความวิ่ง (เริ่ม – สิ้นสุด)"
                        rules={[{
                            validator: (_, v) => (v?.[0] && v?.[1] && v[1].isAfter(v[0]))
                                ? Promise.resolve() : Promise.reject(new Error('กรุณาเลือกวัน-เวลาเริ่มและสิ้นสุด')),
                        }]}
                        extra="ข้อความจะวิ่งบนหน้าของผู้เช่าเฉพาะช่วงเวลานี้ หลังจากนั้นยังดูได้ในหน้าประกาศ"
                    >
                        <DatePicker.RangePicker showTime={{ format: 'HH:mm' }} format="DD/MM/YYYY HH:mm" style={{ width: '100%' }} />
                    </Form.Item>
                )}
                {!isEdit && (
                    <Form.Item name="sendTelegram" valuePropName="checked" style={{ marginBottom: 0 }}>
                        <Checkbox>ส่งแจ้งเตือน (Telegram / LINE) ถึงผู้เช่าทุกคนที่เชื่อมไว้ทันที</Checkbox>
                    </Form.Item>
                )}
            </Form>
        </Modal>
    );
}

export default function AnnouncementsPage() {
    const qc = useQueryClient();
    const { currentApartmentId: apartmentId } = persistMiddleware();
    const [editing, setEditing] = useState(null); // null = ปิด, {} = สร้าง, ann = แก้

    const { data = [], isLoading, error } = useQuery({
        queryKey: ['announcements', apartmentId],
        queryFn: () => listAnnouncements(apartmentId),
        enabled: !!apartmentId,
    });

    const remove = useMutation({
        mutationFn: (id) => deleteAnnouncement(id),
        onSuccess: () => { message.success('ลบประกาศแล้ว'); qc.invalidateQueries({ queryKey: ['announcements', apartmentId] }); },
        onError: (e) => message.error(e.message || 'ลบไม่สำเร็จ'),
    });
    const send = useMutation({
        mutationFn: (id) => sendAnnouncementTelegram(id),
        onSuccess: () => {
            message.success('กำลังส่งทาง Telegram');
            setTimeout(() => qc.invalidateQueries({ queryKey: ['announcements', apartmentId] }), 6000);
        },
        onError: (e) => message.error(e.message || 'ส่งไม่สำเร็จ'),
    });

    const columns = [
        {
            title: 'ประกาศ', key: 'title',
            render: (_, a) => (
                <Space direction="vertical" size={2} style={{ minWidth: 0 }}>
                    <Space size={6} wrap>
                        {a.pinned && <PushpinFilled style={{ color: '#4F46E5' }} />}
                        <Tag color={LEVELS[a.level]?.color} style={{ marginInlineEnd: 0 }}>{LEVELS[a.level]?.label || 'ทั่วไป'}</Tag>
                        <Text strong>{a.title}</Text>
                    </Space>
                    {a.body && <Paragraph type="secondary" style={{ marginBottom: 0, whiteSpace: 'pre-line' }} ellipsis={{ rows: 2, expandable: true, symbol: 'ดูทั้งหมด' }}>{a.body}</Paragraph>}
                    {marqueeState(a) && <Tag color={marqueeState(a).color}>{marqueeState(a).text}</Tag>}
                </Space>
            ),
        },
        {
            title: 'Telegram / LINE', key: 'tg', width: 190,
            render: (_, a) => (
                <Space direction="vertical" size={4}>
                    {a.telegramSentAt ? (
                        <Tooltip title={`ข้าม = ผู้เช่าที่ยังไม่เชื่อม Telegram/LINE (${a.telegramResult?.skipped || 0} คน)`}>
                            <Text style={{ fontSize: 13 }}>
                                ส่งแล้ว {a.telegramResult?.sent || 0} คน
                                {a.telegramResult?.failed ? <Text type="danger"> · ไม่สำเร็จ {a.telegramResult.failed}</Text> : null}
                            </Text>
                        </Tooltip>
                    ) : a.sendTelegram ? <Text type="secondary" style={{ fontSize: 13 }}>กำลังส่ง…</Text> : <Text type="secondary" style={{ fontSize: 13 }}>ยังไม่ได้ส่ง</Text>}
                    <Popconfirm title={a.telegramSentAt ? 'ส่งประกาศนี้ซ้ำ?' : 'ส่งประกาศนี้ทาง Telegram / LINE?'}
                        description="ส่งถึงผู้เช่าทุกคนที่เชื่อม Telegram หรือ LINE ไว้" okText="ส่ง" cancelText="ยกเลิก" onConfirm={() => send.mutateAsync(a._id)}>
                        <Button size="small" icon={<SendOutlined />}>{a.telegramSentAt ? 'ส่งซ้ำ' : 'ส่งแจ้งเตือน'}</Button>
                    </Popconfirm>
                </Space>
            ),
        },
        { title: 'สร้างเมื่อ', dataIndex: 'createdAt', width: 130, render: (v) => dayjs(v).format('DD/MM/YY HH:mm') },
        {
            title: '', key: 'act', width: 110,
            render: (_, a) => (
                <Space>
                    <Button size="small" icon={<EditOutlined />} onClick={() => setEditing(a)} aria-label="แก้ไข" />
                    <Popconfirm title="ลบประกาศนี้?" description="ผู้เช่าจะไม่เห็นประกาศนี้อีก" okText="ลบ" cancelText="ยกเลิก"
                        okButtonProps={{ danger: true }} onConfirm={() => remove.mutateAsync(a._id)}>
                        <Button size="small" danger icon={<DeleteOutlined />} aria-label="ลบ" />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    return (
        <div style={{ padding: 'clamp(12px, 3vw, 32px)' }}>
            <PageHeader
                icon={<NotificationOutlined />}
                title="ประกาศ"
                subtitle="แจ้งข่าวถึงผู้เช่า แสดงเป็นข้อความวิ่ง และส่งแจ้งเตือนทาง Telegram / LINE"
                action={<Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing({})} disabled={!apartmentId} style={{ fontWeight: 600 }}>สร้างประกาศ</Button>}
            />
            {!apartmentId ? <Alert type="info" showIcon message="กรุณาเลือกหอพักก่อน" /> : error ? <Alert type="error" showIcon message={error.message} /> : (
                <Table
                    rowKey="_id"
                    loading={isLoading}
                    columns={columns}
                    dataSource={data}
                    scroll={{ x: 760 }}
                    pagination={{ pageSize: 20, hideOnSinglePage: true }}
                    locale={{ emptyText: <Empty description="ยังไม่มีประกาศ" /> }}
                />
            )}
            {editing && <AnnouncementForm open initial={editing} apartmentId={apartmentId} onClose={() => setEditing(null)} />}
        </div>
    );
}
