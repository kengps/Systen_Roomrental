import { CheckCircleFilled, DisconnectOutlined, DownloadOutlined, KeyOutlined, ReloadOutlined, SendOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Popconfirm, QRCode, Skeleton, Space, Tag, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { useRef } from 'react';

const { Text } = Typography;

const CH = {
    telegram: {
        name: 'Telegram',
        pick: (d) => d,
        notSetupOwner: 'หอนี้ยังไม่ได้ตั้งค่าบอท Telegram (เมนู "บอท Telegram")',
        brokenLink: 'เชื่อมต่อบอท Telegram ไม่ได้ ตรวจสอบ token ของบอทในหน้าตั้งค่า',
        howTo: {
            owner: 'ให้ผู้เช่าสแกน QR หรือกดลิงก์ แล้วกดปุ่ม Start ในแชทบอท ระบบจะผูกบัญชีให้เอง',
            tenant: 'กดปุ่มด้านล่าง (หรือสแกน QR จากอีกเครื่อง) แล้วกด Start ในแชทบอท เพื่อรับแจ้งเตือนค่าเช่าทาง Telegram',
            staff: 'สแกน QR หรือกดลิงก์ด้วย Telegram ของคุณ แล้วกด Start เพื่อรับแจ้งเตือนของหอ เช่น มีสลิปรอตรวจ',
        },
        blocked: 'บล็อกบอท',
        color: undefined,
    },
    line: {
        name: 'LINE',
        pick: (d) => d?.line,
        notSetupOwner: 'หอนี้ยังไม่ได้เชื่อม LINE OA (เมนู "แจ้งเตือน" → แท็บ LINE OA)',
        brokenLink: 'LINE OA ยังตั้งค่าไม่ครบ ตรวจสอบในเมนู "แจ้งเตือน" → แท็บ LINE OA',
        howTo: {
            owner: 'ให้ผู้เช่าสแกน QR หรือกดลิงก์ แล้วกด "ส่ง" ข้อความรหัสในแชท LINE ระบบจะผูกบัญชีให้ทันที',
            tenant: 'กดปุ่มด้านล่าง (หรือสแกน QR จากอีกเครื่อง) แล้วกด "ส่ง" ข้อความรหัสในแชท LINE เพื่อรับแจ้งเตือนค่าเช่าทาง LINE',
            staff: 'สแกน QR หรือกดลิงก์ด้วย LINE ของคุณ แล้วกด "ส่ง" ข้อความรหัส เพื่อรับแจ้งเตือนของหอ เช่น มีสลิปรอตรวจ',
        },
        blocked: 'บล็อก LINE OA',
        color: '#06C755',
    },
};

/**
 * ลิงก์/QR เชื่อมช่องทางแจ้งเตือน (Telegram / LINE)
 * - variant="owner": QR ใหญ่ + คัดลอกลิงก์ + ดาวน์โหลดรูป QR
 * - variant="tenant": ปุ่มเปิดแอป (มือถือ) + QR (สแกนจากเครื่องอื่น)
 * - variant="staff": เจ้าของหอ/staff เชื่อมของตัวเอง
 * fetcher(refresh) → { hasBot, link, linked, account, line: { hasChannel, link, linked, account } }
 * onUnlink() / onReset() (ไม่บังคับ) → คืนข้อมูลชุดใหม่เหมือน fetcher
 */
export default function TelegramLinkContent({ queryKey, fetcher, variant = 'owner', channel = 'telegram', fileName = 'telegram-qr', onUnlink, onReset }) {
    const qc = useQueryClient();
    const qrRef = useRef(null);
    const ch = CH[channel] || CH.telegram;

    const { data, isLoading, error } = useQuery({
        queryKey,
        queryFn: () => fetcher(false),
        // ยังไม่เชื่อม → เช็คซ้ำเป็นระยะ
        refetchInterval: (q) => {
            const d = q.state.data;
            const pending = (x) => x && !x.linked && x.link;
            return pending(d) || pending(d?.line) ? 15000 : false;
        },
    });

    const refresh = useMutation({
        mutationFn: () => fetcher(true),
        onSuccess: (d) => qc.setQueryData(queryKey, d),
    });

    const action = useMutation({
        mutationFn: ({ fn }) => fn(),
        onSuccess: (d, { kind }) => {
            qc.setQueryData(queryKey, d);
            message.success(kind === 'reset' ? 'สร้างรหัสใหม่แล้ว ลิงก์และ QR เดิมใช้ไม่ได้อีก' : 'ยกเลิกการเชื่อมแล้ว');
        },
        onError: (e) => message.error(e.message || 'ทำรายการไม่สำเร็จ'),
    });

    const downloadQr = () => {
        const canvas = qrRef.current?.querySelector('canvas');
        if (!canvas) return;
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `${fileName}.png`;
        a.click();
    };

    if (isLoading) return <Skeleton active paragraph={{ rows: 3 }} />;
    if (error) return <Alert type="error" showIcon message={error.message || 'โหลดข้อมูลไม่สำเร็จ'} />;
    const info = ch.pick(data);
    const ready = channel === 'line' ? info?.hasChannel : info?.hasBot;
    if (!ready) {
        return (
            <Alert
                type="info"
                showIcon
                message={variant === 'tenant' ? `หอพักยังไม่เปิดใช้การแจ้งเตือนทาง ${ch.name}` : ch.notSetupOwner}
            />
        );
    }
    if (!info.link) return <Alert type="warning" showIcon message={ch.brokenLink} />;

    const status = info.linked ? (
        <Space direction="vertical" size={2}>
            <Space wrap>
                <Tag color={info.account?.active ? 'success' : 'warning'} icon={<CheckCircleFilled />} style={{ marginInlineEnd: 0 }}>
                    {info.account?.active ? `เชื่อม ${ch.name} แล้ว` : `เชื่อมแล้ว แต่${variant === 'staff' ? '' : 'ผู้เช่า'}${ch.blocked}`}
                </Tag>
                {(info.account?.displayName || info.account?.username) && (
                    <Text type="secondary">
                        {info.account.displayName}{info.account.username ? ` (@${info.account.username})` : ''}
                    </Text>
                )}
            </Space>
            {info.account?.linkedAt && (
                <Text type="secondary" style={{ fontSize: 12 }}>
                    เชื่อมเมื่อ {dayjs(info.account.linkedAt).format('DD/MM/YYYY HH:mm')}
                </Text>
            )}
        </Space>
    ) : (
        <Tag color="default" style={{ marginInlineEnd: 0 }}>ยังไม่เชื่อม {ch.name}</Tag>
    );

    const showQr = !info.linked || variant === 'owner';
    const btnStyle = ch.color ? { background: ch.color, borderColor: ch.color } : undefined;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                {status}
                <Space wrap size={6}>
                    <Button size="small" icon={<ReloadOutlined />} loading={refresh.isPending} onClick={() => refresh.mutate()}>
                        ตรวจสอบสถานะ
                    </Button>
                    {info.linked && onUnlink && (
                        <Popconfirm
                            title={`ยกเลิกการเชื่อม ${ch.name}?`}
                            description={`จะไม่ได้รับแจ้งเตือนทาง ${ch.name} จนกว่าจะเชื่อมใหม่`}
                            okText="ยกเลิกการเชื่อม" cancelText="ไม่"
                            okButtonProps={{ danger: true }}
                            onConfirm={() => action.mutateAsync({ fn: onUnlink, kind: 'unlink' })}
                        >
                            <Button size="small" danger icon={<DisconnectOutlined />} loading={action.isPending && action.variables?.kind === 'unlink'}>
                                ยกเลิกการเชื่อม
                            </Button>
                        </Popconfirm>
                    )}
                    {onReset && (
                        <Popconfirm
                            title="สร้างรหัสใหม่?"
                            description="ลิงก์/QR เดิม (ทั้ง Telegram และ LINE) จะใช้ไม่ได้ และยกเลิกการเชื่อมเดิมทั้งหมด (ใช้เมื่อ QR หลุดไปถึงคนอื่น)"
                            okText="สร้างรหัสใหม่" cancelText="ไม่"
                            onConfirm={() => action.mutateAsync({ fn: onReset, kind: 'reset' })}
                        >
                            <Button size="small" icon={<KeyOutlined />} loading={action.isPending && action.variables?.kind === 'reset'}>
                                สร้างรหัสใหม่
                            </Button>
                        </Popconfirm>
                    )}
                </Space>
            </div>

            {showQr && (
                <>
                    <Text type="secondary" style={{ fontSize: 13 }}>
                        {info.linked ? `ถ้าผู้เช่าเปลี่ยนบัญชี ${ch.name} ใช้ QR เดิมเชื่อมใหม่ได้` : ch.howTo[variant]}
                    </Text>
                    <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                        <div ref={qrRef} style={{ flex: 'none' }}>
                            <QRCode value={info.link} size={variant === 'owner' ? 160 : 140} bgColor="#fff" type="canvas" color={ch.color ? '#0B3D1F' : undefined} />
                        </div>
                        <Space direction="vertical" size={8} style={{ minWidth: 0, flex: 1 }}>
                            {variant !== 'owner' && (
                                <Button type="primary" icon={<SendOutlined />} href={info.link} target="_blank" rel="noopener noreferrer" block style={btnStyle}>
                                    {variant === 'tenant' ? `เปิด ${ch.name} เพื่อเชื่อมต่อ` : `เปิดใน ${ch.name}`}
                                </Button>
                            )}
                            <Text
                                copyable={{ text: info.link, tooltips: ['คัดลอกลิงก์', 'คัดลอกแล้ว'] }}
                                style={{ fontSize: 13, wordBreak: 'break-all' }}
                            >
                                {info.link}
                            </Text>
                            {variant === 'owner' && (
                                <Space wrap>
                                    <Button size="small" icon={<DownloadOutlined />} onClick={downloadQr}>ดาวน์โหลด QR</Button>
                                    <Button size="small" icon={<SendOutlined />} href={info.link} target="_blank" rel="noopener noreferrer">
                                        เปิดลิงก์
                                    </Button>
                                </Space>
                            )}
                        </Space>
                    </div>
                </>
            )}
        </div>
    );
}
