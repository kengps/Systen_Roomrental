import PlanLock from '../../../../components/subscription/PlanLock';
import { CheckCircleFilled, DeleteOutlined, LinkOutlined, SaveOutlined, WarningFilled } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Avatar, Button, Card, Form, Input, Popconfirm, Progress, Skeleton, Space, Steps, Typography, message } from 'antd';
import { deleteLineChannel, getLineChannel, getLineQuota, saveLineChannel } from '../../../../service/api/notify.js';

const { Text, Paragraph } = Typography;

function Quota({ apartmentId }) {
    const { data, isLoading, error } = useQuery({
        queryKey: ['line-quota', apartmentId],
        queryFn: () => getLineQuota(apartmentId),
        staleTime: 60_000,
    });
    if (isLoading) return <Skeleton.Input active size="small" />;
    if (error) return <Text type="danger">{error.message}</Text>;
    if (!data) return null;
    if (data.limit == null) return <Text>ใช้ไปเดือนนี้ {data.used ?? '-'} ข้อความ (แพ็กเกจไม่จำกัดจำนวน)</Text>;
    const pct = data.limit ? Math.min(100, Math.round(((data.used || 0) / data.limit) * 100)) : 0;
    return (
        <Space direction="vertical" size={2} style={{ width: '100%' }}>
            <Text>ใช้ไปเดือนนี้ <b>{(data.used || 0).toLocaleString()}</b> / {data.limit.toLocaleString()} ข้อความ</Text>
            <Progress percent={pct} status={pct >= 90 ? 'exception' : 'normal'} strokeColor={pct >= 90 ? undefined : '#06C755'} />
            {pct >= 80 && <Text type="danger" style={{ fontSize: 13 }}>ใกล้เต็มโควตาแล้ว ข้อความที่เกินจะส่งไม่ออกจนถึงต้นเดือนหน้า</Text>}
        </Space>
    );
}

export default function LineChannelTab({ apartmentId }) {
    const qc = useQueryClient();
    const [form] = Form.useForm();
    const { data, isLoading, error } = useQuery({
        queryKey: ['line-channel', apartmentId],
        queryFn: () => getLineChannel(apartmentId),
        enabled: !!apartmentId,
    });
    const after = (d) => {
        qc.setQueryData(['line-channel', apartmentId], d);
        qc.invalidateQueries({ queryKey: ['line-quota', apartmentId] });
        qc.invalidateQueries({ queryKey: ['telegram-staff-link', apartmentId] });
        form.resetFields();
    };
    const save = useMutation({
        mutationFn: (v) => saveLineChannel(apartmentId, { channelSecret: v.channelSecret?.trim(), accessToken: v.accessToken?.trim() }),
        onSuccess: (d) => {
            after(d);
            if (d.webhookSet === true) message.success('เชื่อม LINE OA และตั้ง Webhook ให้แล้ว');
            else if (typeof d.webhookSet === 'string') message.warning(`เชื่อม LINE OA แล้ว แต่ตั้ง Webhook ไม่สำเร็จ: ${d.webhookSet}`);
            else message.success('เชื่อม LINE OA แล้ว');
        },
        onError: (e) => message.error(e.message || 'บันทึกไม่สำเร็จ'),
    });
    const remove = useMutation({
        mutationFn: () => deleteLineChannel(apartmentId),
        onSuccess: (d) => { after(d); message.success('ยกเลิกการเชื่อม LINE OA แล้ว'); },
        onError: (e) => message.error(e.message || 'ทำรายการไม่สำเร็จ'),
    });

    if (isLoading) return <Skeleton active />;
    if (error) return <Alert type="error" showIcon message={error.message} />;
    const connected = !!data?.connected;

    const webhookBox = (
        <Space direction="vertical" size={6} style={{ width: '100%' }}>
            <Text strong>Webhook URL</Text>
            <Paragraph copyable={{ text: data?.webhookUrl, tooltips: ['คัดลอก', 'คัดลอกแล้ว'] }} style={{ marginBottom: 0, wordBreak: 'break-all' }} code>
                {data?.webhookUrl}
            </Paragraph>
            {!data?.webhookIsPublic && (
                <Alert type="warning" showIcon
                    message="server ยังไม่มี URL สาธารณะแบบ https"
                    description="LINE ส่งข้อความเข้า localhost ไม่ได้ ตั้ง PUBLIC_API_URL ใน .env ของ server เป็นโดเมนจริง (เช่น https://api.example.com/api) หรือระหว่างทดสอบใช้ ngrok แล้ววาง URL ของ ngrok แทนส่วนต้นของ Webhook URL นี้" />
            )}
        </Space>
    );

    return (
        <Space direction="vertical" size={16} style={{ width: '100%', maxWidth: 820 }}>
            <PlanLock feature="lineOA" />
            {connected ? (
                <Card size="small">
                    <Space align="start" size={16} wrap style={{ width: '100%', justifyContent: 'space-between' }}>
                        <Space size={12}>
                            <Avatar src={data.pictureUrl} size={56} style={{ background: '#06C755' }}>LINE</Avatar>
                            <Space direction="vertical" size={0}>
                                <Text strong style={{ fontSize: 16 }}>{data.displayName}</Text>
                                <Text type="secondary">{data.basicId}</Text>
                                {data.addFriendUrl && <a href={data.addFriendUrl} target="_blank" rel="noopener noreferrer"><LinkOutlined /> ลิงก์เพิ่มเพื่อน</a>}
                            </Space>
                        </Space>
                        <Popconfirm title="ยกเลิกการเชื่อม LINE OA?" description="จะหยุดส่งแจ้งเตือนทาง LINE ทั้งหมด (การผูกบัญชีของผู้เช่ายังเก็บไว้ เชื่อม OA เดิมกลับมาใช้ต่อได้)"
                            okText="ยกเลิกการเชื่อม" cancelText="ไม่" okButtonProps={{ danger: true }} onConfirm={() => remove.mutateAsync()}>
                            <Button danger icon={<DeleteOutlined />} loading={remove.isPending}>ยกเลิกการเชื่อม</Button>
                        </Popconfirm>
                    </Space>
                    <div style={{ marginTop: 16 }}>
                        {data.webhookMatches && data.webhookActive ? (
                            <Alert type="success" showIcon icon={<CheckCircleFilled />} message="Webhook พร้อมใช้งาน ผู้เช่าผูกบัญชีผ่าน LINE ได้แล้ว" />
                        ) : (
                            <Alert type="warning" showIcon icon={<WarningFilled />}
                                message={data.webhookEndpoint && !data.webhookMatches ? 'Webhook URL ใน LINE ไม่ตรงกับของระบบ' : 'ยังไม่ได้เปิดใช้ Webhook'}
                                description={'ไปที่ LINE Developers → channel ของ OA นี้ → แท็บ Messaging API → วาง Webhook URL ด้านล่าง กด Verify แล้วเปิด "Use webhook"'} />
                        )}
                    </div>
                    <div style={{ marginTop: 12 }}>{webhookBox}</div>
                    <div style={{ marginTop: 16 }}>
                        <Text strong>โควตาข้อความ</Text>
                        <div style={{ marginTop: 6 }}><Quota apartmentId={apartmentId} /></div>
                    </div>
                </Card>
            ) : (
                <Card size="small" title="วิธีเชื่อม LINE OA ของหอ">
                    <Steps
                        direction="vertical"
                        size="small"
                        current={-1}
                        items={[
                            { title: 'สร้าง LINE OA', description: <>สร้างบัญชีทางการที่ <a href="https://manager.line.biz" target="_blank" rel="noopener noreferrer">manager.line.biz</a> ใช้ชื่อหอพัก (แพ็กเกจฟรีส่งได้ 300 ข้อความต่อเดือน)</> },
                            { title: 'เปิดใช้ Messaging API', description: 'ใน LINE OA Manager → ตั้งค่า → Messaging API → กด "เปิดใช้ Messaging API" แล้วเลือก/สร้าง Provider' },
                            { title: 'คัดลอกรหัส 2 ค่า', description: <>ที่ <a href="https://developers.line.biz/console/" target="_blank" rel="noopener noreferrer">LINE Developers</a> → เลือก channel → แท็บ Basic settings คัดลอก <b>Channel secret</b> / แท็บ Messaging API กด Issue แล้วคัดลอก <b>Channel access token (long-lived)</b></> },
                            { title: 'วางรหัสด้านล่างแล้วกดบันทึก', description: 'ระบบตรวจกับ LINE ให้ และตั้ง Webhook ให้เองถ้า server มีโดเมนจริง' },
                            { title: 'ปิดข้อความตอบกลับอัตโนมัติ', description: 'ใน LINE OA Manager → ตั้งค่าการตอบกลับ → ปิด "ข้อความตอบกลับอัตโนมัติ" และเปิด "Webhook" ไม่งั้น OA จะตอบซ้อนกับระบบ' },
                        ]}
                    />
                    {webhookBox}
                </Card>
            )}

            <Card size="small" title={connected ? 'เปลี่ยนรหัส (เว้นว่างช่องที่ไม่เปลี่ยน)' : 'รหัสของ LINE OA'}>
                <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v)}>
                    <Form.Item name="channelSecret" label="Channel secret"
                        rules={connected ? [] : [{ required: true, message: 'กรุณาวาง Channel secret' }]}>
                        <Input.Password placeholder={data?.secretHint || 'ตัวอักษร 32 ตัว'} autoComplete="off" />
                    </Form.Item>
                    <Form.Item name="accessToken" label="Channel access token (long-lived)"
                        rules={connected ? [] : [{ required: true, message: 'กรุณาวาง Channel access token' }]}>
                        <Input.Password placeholder={data?.tokenHint || 'ข้อความยาว ๆ จากแท็บ Messaging API'} autoComplete="off" />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={save.isPending} style={{ background: '#06C755', borderColor: '#06C755' }}>
                        {connected ? 'บันทึก' : 'เชื่อม LINE OA'}
                    </Button>
                </Form>
            </Card>
        </Space>
    );
}
