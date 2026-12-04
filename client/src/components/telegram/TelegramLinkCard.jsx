import { CheckCircleFilled, DownloadOutlined, ReloadOutlined, SendOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, QRCode, Skeleton, Space, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useRef } from 'react';

const { Text } = Typography;

/**
 * ลิงก์/QR เชื่อม Telegram ของผู้เช่า
 * - variant="owner": แสดง QR ใหญ่ + คัดลอกลิงก์ + ดาวน์โหลดรูป QR
 * - variant="tenant": ปุ่มเปิด Telegram (มือถือ) + QR (สแกนจากเครื่องอื่น)
 * fetcher(refresh) → { hasBot, botUsername, link, linked, account }
 */
export default function TelegramLinkContent({ queryKey, fetcher, variant = 'owner', fileName = 'telegram-qr' }) {
    const qc = useQueryClient();
    const qrRef = useRef(null);

    const { data, isLoading, error } = useQuery({
        queryKey,
        queryFn: () => fetcher(false),
        // ยังไม่เชื่อม → เช็คซ้ำเป็นระยะ (server ดึงข้อความจากบอทเองทุก ~1 นาที)
        refetchInterval: (q) => (q.state.data && !q.state.data.linked && q.state.data.link ? 15000 : false),
    });

    const refresh = useMutation({
        mutationFn: () => fetcher(true),
        onSuccess: (d) => qc.setQueryData(queryKey, d),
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
    if (!data?.hasBot) {
        return (
            <Alert
                type="info"
                showIcon
                message={variant === 'owner'
                    ? 'หอนี้ยังไม่ได้ตั้งค่าบอท Telegram'
                    : 'หอพักยังไม่เปิดใช้การแจ้งเตือนทาง Telegram'}
            />
        );
    }
    if (!data.link) {
        return <Alert type="warning" showIcon message="เชื่อมต่อบอท Telegram ไม่ได้ ตรวจสอบ token ของบอทในหน้าตั้งค่า" />;
    }

    const status = data.linked ? (
        <Space direction="vertical" size={2}>
            <Space wrap>
                <Tag color={data.account?.active ? 'success' : 'warning'} icon={<CheckCircleFilled />} style={{ marginInlineEnd: 0 }}>
                    {data.account?.active ? 'เชื่อม Telegram แล้ว' : 'เชื่อมแล้ว แต่ผู้เช่าบล็อกบอท'}
                </Tag>
                {(data.account?.displayName || data.account?.username) && (
                    <Text type="secondary">
                        {data.account.displayName}{data.account.username ? ` (@${data.account.username})` : ''}
                    </Text>
                )}
            </Space>
            {data.account?.linkedAt && (
                <Text type="secondary" style={{ fontSize: 12 }}>
                    เชื่อมเมื่อ {dayjs(data.account.linkedAt).format('DD/MM/YYYY HH:mm')}
                </Text>
            )}
        </Space>
    ) : (
        <Tag color="default" style={{ marginInlineEnd: 0 }}>ยังไม่เชื่อม Telegram</Tag>
    );

    const howTo = variant === 'owner'
        ? 'ให้ผู้เช่าสแกน QR หรือกดลิงก์ แล้วกดปุ่ม Start ในแชทบอท ระบบจะผูกบัญชีให้เอง'
        : 'กดปุ่มด้านล่าง (หรือสแกน QR จากอีกเครื่อง) แล้วกด Start ในแชทบอท เพื่อรับแจ้งเตือนค่าเช่าทาง Telegram';

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                {status}
                <Button size="small" icon={<ReloadOutlined />} loading={refresh.isPending} onClick={() => refresh.mutate()}>
                    ตรวจสอบสถานะ
                </Button>
            </div>

            {(!data.linked || variant === 'owner') && (
                <>
                    <Text type="secondary" style={{ fontSize: 13 }}>
                        {data.linked ? 'ถ้าผู้เช่าเปลี่ยนบัญชี Telegram ใช้ QR เดิมเชื่อมใหม่ได้' : howTo}
                    </Text>
                    <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                        <div ref={qrRef} style={{ flex: 'none' }}>
                            <QRCode value={data.link} size={variant === 'owner' ? 160 : 140} bgColor="#fff" type="canvas" />
                        </div>
                        <Space direction="vertical" size={8} style={{ minWidth: 0, flex: 1 }}>
                            {variant === 'tenant' && (
                                <Button type="primary" icon={<SendOutlined />} href={data.link} target="_blank" rel="noopener noreferrer" block>
                                    เปิด Telegram เพื่อเชื่อมต่อ
                                </Button>
                            )}
                            <Text
                                copyable={{ text: data.link, tooltips: ['คัดลอกลิงก์', 'คัดลอกแล้ว'] }}
                                style={{ fontSize: 13, wordBreak: 'break-all' }}
                            >
                                {data.link}
                            </Text>
                            {variant === 'owner' && (
                                <Space wrap>
                                    <Button size="small" icon={<DownloadOutlined />} onClick={downloadQr}>ดาวน์โหลด QR</Button>
                                    <Button size="small" icon={<SendOutlined />} href={data.link} target="_blank" rel="noopener noreferrer">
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
