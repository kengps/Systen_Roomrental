import { BellOutlined, HistoryOutlined, MessageOutlined, RobotOutlined, SaveOutlined, SearchOutlined } from '@ant-design/icons';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Alert,
    Button,
    Card,
    Col,
    Empty,
    Input,
    InputNumber,
    Row,
    Select,
    Skeleton,
    Space,
    Switch,
    Tabs,
    Tag,
    Typography,
    message,
} from 'antd';
import Table from '../../../components/common/ResponsiveTable'; // มือถือ = รายการการ์ด
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import TelegramLinkContent from '../../../components/telegram/TelegramLinkCard.jsx';
import {
    getNotifySettings, getStaffTelegramLink, listNotifyLogs, unlinkStaffTelegram, updateNotifySettings,
} from '../../../service/api/notify.js';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import LineChannelTab from './components/LineChannelTab.jsx';
import BotTelegram from './BotTelegram';
import PageHeader from '../../../components/common/PageHeader';

const { Title, Text } = Typography;

export const KIND_LABEL = {
    bill_generated: 'บิลใหม่',
    bill_revised: 'บิลฉบับแก้ไข',
    payment_confirmed: 'ยืนยันการชำระ',
    payment_outstanding: 'ชำระบางส่วน',
    partial_payment: 'ชำระบางส่วน',
    payment_rejected: 'สลิปไม่ผ่าน',
    bill_recalled: 'ดึงบิลกลับ',
    bill_cancelled: 'ยกเลิกบิล',
    late_fee_adjusted: 'แก้ค่าปรับ',
    bill_due_reminder: 'เตือนครบกำหนด',
    bill_overdue: 'เตือนเลยกำหนด',
    announcement: 'ประกาศ',
    staff_payment_waiting: 'สลิปรอตรวจ (ถึงเจ้าของ)',
    staff_payment_confirmed: 'ยืนยันอัตโนมัติ (ถึงเจ้าของ)',
    repair_updated: 'แจ้งซ่อม: อัปเดต',
    repair_message: 'แจ้งซ่อม: ข้อความ',
    staff_repair_new: 'แจ้งซ่อมใหม่ (ถึงเจ้าของ)',
    staff_repair_message: 'แจ้งซ่อม: ข้อความ (ถึงเจ้าของ)',
};
const STATUS_TAG = {
    sent: { color: 'success', text: 'ส่งแล้ว' },
    failed: { color: 'error', text: 'ส่งไม่สำเร็จ' },
    skipped: { color: 'default', text: 'ข้าม' },
};
const DAY_OPTIONS = [1, 2, 3, 5, 7, 10, 14].map((d) => ({ value: d, label: `${d} วัน` }));
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({ value: h, label: `${String(h).padStart(2, '0')}:00 น.` }));
const stripHtml = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function SwitchRow({ checked, onChange, title, desc }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start', padding: '6px 0' }}>
            <div style={{ minWidth: 0 }}>
                <Text strong>{title}</Text>
                {desc && <div><Text type="secondary" style={{ fontSize: 13 }}>{desc}</Text></div>}
            </div>
            <Switch checked={!!checked} onChange={onChange} />
        </div>
    );
}

function SettingsTab({ apartmentId }) {
    const qc = useQueryClient();
    const { data, isLoading, error } = useQuery({
        queryKey: ['notify-settings', apartmentId],
        queryFn: () => getNotifySettings(apartmentId),
        enabled: !!apartmentId,
    });
    const [form, setForm] = useState(null);
    useEffect(() => { if (data?.settings) setForm(data.settings); }, [data]);
    const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
    const setChannel = (k) => (v) => setForm((f) => {
        const cur = f?.channels || {};
        const next = { ...cur, [k]: !!v };
        if (!next.line && !next.telegram) {
            message.warning('ต้องเปิดใช้งานอย่างน้อย 1 ช่องทาง');
            return f;
        }
        return { ...f, channels: next };
    });

    const save = useMutation({
        mutationFn: () => updateNotifySettings(apartmentId, form),
        onSuccess: (d) => {
            qc.setQueryData(['notify-settings', apartmentId], d);
            message.success('บันทึกการตั้งค่าแจ้งเตือนแล้ว');
        },
        onError: (e) => message.error(e.message || 'บันทึกไม่สำเร็จ'),
    });

    if (isLoading || (!form && !error)) return <Skeleton active />;
    if (error) return <Alert type="error" showIcon message={error.message} />;
    const dirty = JSON.stringify(form) !== JSON.stringify(data?.settings);

    return (
        <Row gutter={[16, 16]}>
            <Col xs={24} lg={14}>
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    <Card size="small" title="แจ้งผู้เช่า"
                        extra={<Text type="secondary" style={{ fontSize: 12 }}>มีผลทุกช่องทางที่เปิดใช้ (LINE / Telegram)</Text>}>
                        <SwitchRow checked={form.billIssued} onChange={set('billIssued')}
                            title="แจ้งบิลใหม่" desc="ส่งทันทีเมื่อออกบิล หรือส่งบิลฉบับแก้ไข พร้อมยอดและวันครบกำหนด" />
                        <SwitchRow checked={form.paymentResult} onChange={set('paymentResult')}
                            title="แจ้งผลการชำระ" desc="ยืนยันการชำระ ชำระบางส่วน หรือสลิปไม่ผ่าน (รวมที่ระบบตรวจสลิปผ่านอัตโนมัติ)" />
                        <SwitchRow checked={form.billChanges} onChange={set('billChanges')}
                            title="แจ้งเมื่อบิลเปลี่ยน" desc="ดึงบิลกลับเพื่อแก้ไข ยกเลิกบิล หรือแก้/ยกเว้นค่าปรับ" />
                        <SwitchRow checked={form.repairUpdates} onChange={set('repairUpdates')}
                            title="แจ้งความคืบหน้าแจ้งซ่อม" desc="รับเรื่อง นัดวันซ่อม ซ่อมเสร็จ ค่าซ่อม และข้อความจากเจ้าของหอ" />
                        <SwitchRow checked={form.announcements} onChange={set('announcements')}
                            title="แจ้งประกาศ" desc="เมื่อเจ้าของหอออกประกาศใหม่ ส่งให้ผู้เช่าทางช่องทางที่เปิดใช้" />
                    </Card>

                    <Card size="small" title="เตือนค่าเช่าอัตโนมัติ">
                        <Space direction="vertical" size={12} style={{ width: '100%' }}>
                            <div>
                                <Text strong>เตือนก่อนครบกำหนด</Text>
                                <Select
                                    mode="multiple"
                                    allowClear
                                    placeholder="ไม่เตือนล่วงหน้า"
                                    options={DAY_OPTIONS}
                                    value={form.remindBeforeDays}
                                    onChange={(v) => set('remindBeforeDays')([...v].sort((a, b) => b - a))}
                                    style={{ width: '100%', marginTop: 6 }}
                                />
                            </div>
                            <SwitchRow checked={form.remindOnDueDate} onChange={set('remindOnDueDate')} title="เตือนในวันครบกำหนด" />
                            <SwitchRow checked={form.overdueEnabled} onChange={set('overdueEnabled')}
                                title="เตือนหลังเลยกำหนด" desc="แจ้งยอดค้างพร้อมค่าปรับ เริ่มวันแรกที่เลยกำหนด" />
                            {form.overdueEnabled && (
                                <Space wrap>
                                    <span>เตือนซ้ำทุก</span>
                                    <InputNumber min={1} max={30} value={form.overdueEveryDays} onChange={set('overdueEveryDays')} style={{ width: 80 }} />
                                    <span>วัน สูงสุด</span>
                                    <InputNumber min={1} max={30} value={form.overdueMaxTimes} onChange={set('overdueMaxTimes')} style={{ width: 80 }} />
                                    <span>ครั้ง</span>
                                </Space>
                            )}
                            <div>
                                <Text strong>เวลาส่งเตือน</Text>
                                <Select options={HOUR_OPTIONS} value={form.sendHour} onChange={set('sendHour')} style={{ width: 160, marginLeft: 12 }} />
                            </div>
                            <Text type="secondary" style={{ fontSize: 13 }}>
                                บิลหนึ่งใบเตือนแต่ละครั้งได้ครั้งเดียว บิลที่ส่งสลิปแล้ว ชำระแล้ว หรือยกเลิกจะไม่ถูกเตือน
                            </Text>
                        </Space>
                    </Card>

                    <Card size="small" title="แจ้งเจ้าของหอ / staff">
                        <SwitchRow checked={form.ownerNewSlip} onChange={set('ownerNewSlip')}
                            title="มีสลิปรอตรวจ" desc="ผู้เช่าส่งสลิปที่ต้องตรวจเอง (รวมที่ระบบตรวจอัตโนมัติไม่ผ่าน)" />
                        <SwitchRow checked={form.ownerAutoConfirmed} onChange={set('ownerAutoConfirmed')}
                            title="ระบบยืนยันสลิปให้อัตโนมัติ" />
                        <SwitchRow checked={form.ownerRepair} onChange={set('ownerRepair')}
                            title="แจ้งซ่อม" desc="มีแจ้งซ่อมใหม่ ผู้เช่าตอบข้อความ หรือแจ้งว่ายังซ่อมไม่เรียบร้อย" />
                    </Card>

                    <Card size="small" title="ช่องทางที่เปิดใช้ (เลือกอย่างน้อย 1 ช่องทาง)">
                        <SwitchRow checked={form.channels?.line !== false} onChange={setChannel('line')}
                            title="LINE" desc="หอส่วนใหญ่ใช้ LINE เป็นหลัก แจ้งเตือนผ่าน LINE Official Account" />
                        <SwitchRow checked={form.channels?.telegram !== false} onChange={setChannel('telegram')}
                            title="Telegram" desc="ตัวเลือกเสริม เช่น ผู้เช่าต่างชาติ หรือเจ้าของหอที่ใช้ Telegram เอง" />
                        <Text type="secondary" style={{ fontSize: 13 }}>
                            ผู้เช่าเลือกได้ว่าจะรับช่องทางไหน ภายในช่องทางที่หอเปิดไว้
                        </Text>
                    </Card>

                    <div>
                        <Button type="primary" icon={<SaveOutlined />} disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
                            บันทึกการตั้งค่า
                        </Button>
                    </div>
                </Space>
            </Col>
            <Col xs={24} lg={10}>
                <Card size="small" title="Telegram ของฉัน (รับแจ้งเตือนเจ้าของหอ)">
                    <TelegramLinkContent
                        variant="staff"
                        queryKey={['telegram-staff-link', apartmentId]}
                        fetcher={(refresh) => getStaffTelegramLink(apartmentId, refresh)}
                        onUnlink={() => unlinkStaffTelegram(apartmentId)}
                    />
                </Card>
                <Card size="small" title="LINE ของฉัน (รับแจ้งเตือนเจ้าของหอ)" style={{ marginTop: 16 }}>
                    <TelegramLinkContent
                        variant="staff"
                        channel="line"
                        queryKey={['telegram-staff-link', apartmentId]}
                        fetcher={(refresh) => getStaffTelegramLink(apartmentId, refresh)}
                        onUnlink={() => unlinkStaffTelegram(apartmentId, 'line')}
                    />
                </Card>
                <Alert
                    style={{ marginTop: 16 }}
                    type="info"
                    showIcon
                    message="ผู้เช่าต้องเชื่อม Telegram หรือ LINE ก่อนจึงจะได้รับข้อความ"
                    description="ส่ง QR ให้ผู้เช่าได้จากหน้ารายละเอียดผู้เช่า หรือผู้เช่าเชื่อมเองจากหน้าข้อมูลหอพักของผู้เช่า"
                />
            </Col>
        </Row>
    );
}

function LogsTab({ apartmentId }) {
    const [page, setPage] = useState(1);
    const [status, setStatus] = useState();
    const [kind, setKind] = useState();
    const [q, setQ] = useState('');
    const [search, setSearch] = useState('');
    useEffect(() => { setPage(1); }, [status, kind, search]);

    const { data, isFetching, error } = useQuery({
        queryKey: ['notify-logs', apartmentId, page, status, kind, search],
        queryFn: () => listNotifyLogs(apartmentId, { page, limit: 20, status, kind, q: search || undefined }),
        enabled: !!apartmentId,
        placeholderData: keepPreviousData,
    });

    const columns = [
        { title: 'เวลา', dataIndex: 'createdAt', width: 140, render: (v) => dayjs(v).format('DD/MM/YY HH:mm') },
        { title: 'ประเภท', dataIndex: 'kind', width: 150, render: (v) => KIND_LABEL[v] || v },
        {
            title: 'ผู้รับ', key: 'to', width: 180,
            render: (_, r) => (
                <span>
                    {r.recipientName || '-'}
                    {r.roomNumber ? <Text type="secondary"> · ห้อง {r.roomNumber}</Text> : null}
                    {r.recipientType === 'staff' ? <Tag style={{ marginLeft: 6 }}>เจ้าของ/staff</Tag> : null}
                </span>
            ),
        },
        {
            title: 'ช่องทาง', dataIndex: 'channel', width: 90,
            render: (v) => <Tag color={v === 'line' ? 'green' : 'blue'}>{v === 'line' ? 'LINE' : 'Telegram'}</Tag>,
        },
        {
            title: 'สถานะ', dataIndex: 'status', width: 110,
            render: (v, r) => (
                <Space direction="vertical" size={0}>
                    <Tag color={STATUS_TAG[v]?.color}>{STATUS_TAG[v]?.text || v}</Tag>
                    {r.error && <Text type="danger" style={{ fontSize: 12 }}>{r.error}</Text>}
                </Space>
            ),
        },
        {
            title: 'ข้อความ', dataIndex: 'text',
            render: (v) => (
                <Typography.Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-line', fontSize: 13 }}
                    ellipsis={{ rows: 2, expandable: true, symbol: 'ดูทั้งหมด' }}>
                    {stripHtml(v)}
                </Typography.Paragraph>
            ),
        },
    ];

    return (
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
            {data?.failedLast7Days > 0 && (
                <Alert type="warning" showIcon
                    message={`7 วันที่ผ่านมาส่งไม่สำเร็จ ${data.failedLast7Days} ข้อความ`}
                    description="ส่วนใหญ่เกิดจากผู้รับบล็อกบอทหรือลบแชท ให้ผู้รับกด Start ในแชทบอทอีกครั้ง" />
            )}
            <Space wrap>
                <Select allowClear placeholder="ทุกสถานะ" style={{ width: 150 }} value={status} onChange={setStatus}
                    options={Object.entries(STATUS_TAG).map(([value, s]) => ({ value, label: s.text }))} />
                <Select allowClear placeholder="ทุกประเภท" style={{ width: 200 }} value={kind} onChange={setKind}
                    options={[
                        ...Object.entries(KIND_LABEL).filter(([k]) => !k.startsWith('staff_') && k !== 'partial_payment').map(([value, label]) => ({ value, label })),
                        { value: 'staff', label: 'ถึงเจ้าของหอ/staff' },
                    ]} />
                <Input.Search allowClear placeholder="ค้นหาชื่อ ห้อง หรือข้อความ" style={{ width: 260 }}
                    value={q} onChange={(e) => setQ(e.target.value)} onSearch={(v) => setSearch(v.trim())} enterButton={<SearchOutlined />} />
            </Space>
            {error ? <Alert type="error" showIcon message={error.message} /> : (
                <Table
                    rowKey="_id"
                    size="small"
                    loading={isFetching}
                    columns={columns}
                    dataSource={data?.items || []}
                    scroll={{ x: 800 }}
                    locale={{ emptyText: <Empty description="ยังไม่มีการส่งแจ้งเตือน" /> }}
                    pagination={{ current: page, pageSize: 20, total: data?.total || 0, onChange: setPage, showSizeChanger: false }}
                />
            )}
        </Space>
    );
}

export default function NotificationsPage() {
    const { currentApartmentId } = persistMiddleware();
    // ?tab=bot&view=log → เปิดแท็บ Telegram ส่วนบันทึกข้อความ (ลิงก์เดิมของหน้า บันทึก Telegram)
    const params = new URLSearchParams(window.location.search);
    const [tab, setTab] = useState(params.get('tab') || 'settings');
    const telegramView = params.get('view') === 'log' ? 'log' : 'bot';

    return (
        <div style={{ padding: 'clamp(12px, 3vw, 32px)' }}>
            <PageHeader
                icon={<BellOutlined />}
                title="แจ้งเตือน (Telegram / LINE)"
                subtitle="ตั้งค่าการแจ้งเตือนผู้เช่าและเจ้าของหอ เชื่อม LINE OA และดูประวัติการส่ง"
            />
            {!currentApartmentId ? <Alert type="info" showIcon message="กรุณาเลือกหอพักก่อน" /> : (
                <Tabs
                    activeKey={tab}
                    onChange={setTab}
                    items={[
                        { key: 'settings', label: <span><BellOutlined /> ตั้งค่า</span>, children: <SettingsTab apartmentId={currentApartmentId} /> },
                        { key: 'line', label: <span><MessageOutlined /> LINE OA</span>, children: tab === 'line' ? <LineChannelTab apartmentId={currentApartmentId} /> : null },
                        { key: 'bot', label: <span><RobotOutlined /> Telegram</span>, children: tab === 'bot' ? <BotTelegram apartmentId={currentApartmentId} showHeader={false} initialView={telegramView} /> : null },
                        { key: 'logs', label: <span><HistoryOutlined /> ประวัติการส่ง</span>, children: tab === 'logs' ? <LogsTab apartmentId={currentApartmentId} /> : null },
                    ]}
                />
            )}
        </div>
    );
}
