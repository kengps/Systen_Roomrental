import {
    CheckCircleFilled,
    DisconnectOutlined,
    DownloadOutlined,
    KeyOutlined,
    LinkOutlined,
    ReloadOutlined,
    SendOutlined,
} from '@ant-design/icons';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {Alert, Button, ConfigProvider, message, Popconfirm, QRCode, Skeleton, Space, Tag, Typography} from 'antd';
import dayjs from 'dayjs';
import {useRef} from 'react';

const {Text} = Typography;

const C = {
    ink: '#0F172A',
    muted: '#5B6478',
    line: '#E6E8F0',
    card: '#FFFFFF',
    sunken: '#F7F8FC',
    primary: '#4F46E5',
    primaryDeep: '#4338CA',
    primarySoft: '#EEF0FF',
    primarySoftLine: '#C7CCF5',
    primarySoftText: '#3730A3',
    okBg: '#DCFCE7',
    okFg: '#166534',
    warnBg: '#FEF3C7',
    warnFg: '#92400E',
};

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

const theme = {
    token: {
        colorPrimary: C.primary,
        borderRadius: 12,
        fontFamily: FONT,
    },
};

const css = `
.tl-wrap { display: flex; flex-direction: column; gap: 14px; font-family: ${FONT}; color: ${C.ink}; }
.tl-status-bar {
    display: flex; justify-content: space-between; align-items: center;
    gap: 12px; flex-wrap: wrap;
    background: ${C.sunken}; border: 1px solid ${C.line};
    border-radius: 14px; padding: 12px 14px;
}
.tl-guide {
    font-size: 13px; color: ${C.muted}; line-height: 1.55;
    background: ${C.primarySoft}; border: 1px solid ${C.primarySoftLine};
    color: ${C.primarySoftText}; border-radius: 12px; padding: 10px 14px;
}
.tl-connect-box {
    display: flex; gap: 18px; align-items: center; flex-wrap: wrap;
    background: ${C.card}; border: 1px solid ${C.line};
    border-radius: 16px; padding: 16px;
}
.tl-qr-frame {
    flex: none; background: ${C.sunken}; border: 1px solid ${C.line};
    border-radius: 14px; padding: 10px; display: inline-flex;
    align-items: center; justify-content: center;
}
.tl-link-panel {
    min-width: 0; flex: 1 1 220px; display: flex; flex-direction: column; gap: 10px;
}
.tl-link-box {
    background: ${C.sunken}; border: 1px solid ${C.line};
    border-radius: 10px; padding: 8px 12px; font-size: 13px; word-break: break-all;
}
`;

const CH = {
    telegram: {
        name: 'Telegram',
        pick: (d) => d,
        notSetupOwner: 'หอนี้ยังไม่ได้ตั้งค่าบอท Telegram (เมนู แจ้งเตือน → Telegram)',
        brokenLink: 'เชื่อมต่อบอท Telegram ไม่ได้ ตรวจสอบ token ของบอทในหน้าตั้งค่า',
        howTo: {
            owner: 'ให้ผู้เช่าสแกน QR หรือกดลิงก์ แล้วกดปุ่ม Start ในแชทบอท ระบบจะผูกบัญชีให้เอง',
            tenant: 'กดปุ่มด้านล่าง (หรือสแกน QR จากอีกเครื่อง) แล้วกด Start ในแชทบอท เพื่อรับแจ้งเตือนค่าเช่าทาง Telegram',
            staff: 'สแกน QR หรือกดลิงก์ด้วย Telegram ของคุณ แล้วกด Start เพื่อรับแจ้งเตือนของหอ เช่น มีสลิปรอตรวจ',
        },
        blocked: 'บล็อกบอท',
        color: undefined,
        qrColor: '#0F172A',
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
        qrColor: '#06C755',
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
export default function TelegramLinkContent({
                                                queryKey,
                                                fetcher,
                                                variant = 'owner',
                                                channel = 'telegram',
                                                fileName = 'telegram-qr',
                                                onUnlink,
                                                onReset,
                                            }) {
    const qc = useQueryClient();
    const qrRef = useRef(null);
    const ch = CH[channel] || CH.telegram;

    const {data, isLoading, error} = useQuery({
        queryKey,
        queryFn: () => fetcher(false),
        refetchInterval: (q) => {
            const d = q.state.data;
            const pending = (x) => x && !x.linked && x.link;
            return pending(d) || pending(d?.line) ? 15000 : false;
        },
    });


    const refresh = useMutation({
        mutationFn: () => fetcher(true),
        onSuccess: (d) => {
            qc.setQueryData(queryKey, d);
            message.success("ตรวจสอบสถานะสำเร็จ");
        },
        onError: (e) => message.error(e.message || 'ตรวจสอบสถานะไม่สำเร็จ'),
    });

    const action = useMutation({
        mutationFn: ({fn}) => fn(),
        onSuccess: (d, {kind}) => {
            qc.setQueryData(queryKey, d);
            message.success(
                kind === 'reset'
                    ? 'สร้างรหัสใหม่แล้ว ลิงก์และ QR เดิมใช้ไม่ได้อีก'
                    : 'ยกเลิกการเชื่อมแล้ว'
            );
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

    if (isLoading) return <Skeleton active paragraph={{rows: 3}}/>;
    if (error) {
        return <Alert type="error" showIcon message={error.message || 'โหลดข้อมูลไม่สำเร็จ'}/>;
    }

    const info = ch.pick(data);
    const enabled = channel === 'line' ? data?.channels?.line !== false : data?.channels?.telegram !== false;
    const ready = channel === 'line' ? info?.hasChannel : info?.hasBot;
    if (!enabled) {
        return (
            <Alert
                type="info"
                showIcon
                message={`${ch.name} ถูกปิดใช้งานโดยเจ้าของหอ`}
                description="เจ้าของหอปิดช่องทางนี้ไว้ในหน้าแจ้งเตือน ผู้เช่าจะยังไม่ได้รับข้อความทางช่องทางนี้"
            />
        );
    }
    if (!ready) {
        return (
            <Alert
                type="info"
                showIcon
                message={
                    variant === 'tenant'
                        ? `หอพักยังไม่เปิดใช้การแจ้งเตือนทาง ${ch.name}`
                        : ch.notSetupOwner
                }
            />
        );
    }
    if (!info.link) {
        return <Alert type="warning" showIcon message={ch.brokenLink}/>;
    }

    const isActiveAccount = !!info.account?.active;

    const statusNode = info.linked ? (
        <div style={{display: 'flex', flexDirection: 'column', gap: 4}}>
            <Space wrap align="center">
                <Tag
                    icon={<CheckCircleFilled/>}
                    style={{
                        marginInlineEnd: 0,
                        borderRadius: 999,
                        padding: '2px 10px',
                        fontWeight: 600,
                        background: isActiveAccount ? C.okBg : C.warnBg,
                        color: isActiveAccount ? C.okFg : C.warnFg,
                        border: 'none',
                    }}
                >
                    {isActiveAccount
                        ? `เชื่อม ${ch.name} แล้ว`
                        : `เชื่อมแล้ว แต่${variant === 'staff' ? '' : 'ผู้เช่า'}${ch.blocked}`}
                </Tag>
                {(info.account?.displayName || info.account?.username) && (
                    <Text strong style={{fontSize: 13.5}}>
                        {info.account.displayName}
                        {info.account.username ? (
                            <Text type="secondary" style={{fontWeight: 400, marginLeft: 4}}>
                                (@{info.account.username})
                            </Text>
                        ) : null}
                    </Text>
                )}
            </Space>
            {info.account?.linkedAt && (
                <Text type="secondary" style={{fontSize: 12}}>
                    เชื่อมเมื่อ {dayjs(info.account.linkedAt).format('DD/MM/YYYY HH:mm')}
                </Text>
            )}
        </div>
    ) : (
        <Tag
            icon={<LinkOutlined/>}
            style={{
                marginInlineEnd: 0,
                borderRadius: 999,
                padding: '2px 10px',
                fontWeight: 600,
                background: C.card,
                color: C.muted,
                border: `1px solid ${C.line}`,
            }}
        >
            ยังไม่เชื่อม {ch.name}
        </Tag>
    );

    const showQr = !info.linked || variant === 'owner';
    const btnStyle = ch.color
        ? {background: ch.color, borderColor: ch.color, fontWeight: 600}
        : {fontWeight: 600};

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>
            <div className="tl-wrap">
                <div className="tl-status-bar">
                    {statusNode}
                    <Space wrap size={6}>
                        <Button
                            size="small"
                            icon={<ReloadOutlined/>}
                            loading={refresh.isPending}
                            onClick={() => refresh.mutate()}
                        >
                            ตรวจสอบสถานะ
                        </Button>
                        {info.linked && onUnlink && (
                            <Popconfirm
                                title={`ยกเลิกการเชื่อม ${ch.name}?`}
                                description={`จะไม่ได้รับแจ้งเตือนทาง ${ch.name} จนกว่าจะเชื่อมใหม่`}
                                okText="ยกเลิกการเชื่อม"
                                cancelText="ไม่"
                                okButtonProps={{danger: true}}
                                onConfirm={() =>
                                    action.mutateAsync({fn: onUnlink, kind: 'unlink'})
                                }
                            >
                                <Button
                                    size="small"
                                    danger
                                    icon={<DisconnectOutlined/>}
                                    loading={
                                        action.isPending && action.variables?.kind === 'unlink'
                                    }
                                >
                                    ยกเลิกการเชื่อม
                                </Button>
                            </Popconfirm>
                        )}
                        {onReset && (
                            <Popconfirm
                                title="สร้างรหัสใหม่?"
                                description="ลิงก์/QR เดิม (ทั้ง Telegram และ LINE) จะใช้ไม่ได้ และยกเลิกการเชื่อมเดิมทั้งหมด (ใช้เมื่อ QR หลุดไปถึงคนอื่น)"
                                okText="สร้างรหัสใหม่"
                                cancelText="ไม่"
                                onConfirm={() =>
                                    action.mutateAsync({fn: onReset, kind: 'reset'})
                                }
                            >
                                <Button
                                    size="small"
                                    icon={<KeyOutlined/>}
                                    loading={
                                        action.isPending && action.variables?.kind === 'reset'
                                    }
                                >
                                    สร้างรหัสใหม่
                                </Button>
                            </Popconfirm>
                        )}
                    </Space>
                </div>

                {showQr && (
                    <>
                        <div className="tl-guide">
                            {info.linked
                                ? `ถ้าผู้เช่าเปลี่ยนบัญชี ${ch.name} สามารถใช้ QR หรือลิงก์เดิมเชื่อมใหม่ได้ทันที`
                                : ch.howTo[variant]}
                        </div>

                        <div className="tl-connect-box">
                            <div ref={qrRef} className="tl-qr-frame">
                                <QRCode
                                    value={info.link}
                                    size={variant === 'owner' ? 160 : 140}
                                    bgColor="#FFFFFF"
                                    type="canvas"
                                    color={ch.qrColor}
                                />
                            </div>

                            <div className="tl-link-panel">
                                {variant !== 'owner' && (
                                    <Button
                                        type="primary"
                                        icon={<SendOutlined/>}
                                        href={info.link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        block
                                        style={btnStyle}
                                    >
                                        {variant === 'tenant'
                                            ? `เปิด ${ch.name} เพื่อเชื่อมต่อ`
                                            : `เปิดใน ${ch.name}`}
                                    </Button>
                                )}

                                <div className="tl-link-box">
                                    <Text
                                        copyable={{
                                            text: info.link,
                                            tooltips: ['คัดลอกลิงก์', 'คัดลอกแล้ว'],
                                        }}
                                        style={{fontSize: 13}}
                                    >
                                        {info.link}
                                    </Text>
                                </div>

                                {variant === 'owner' && (
                                    <Space wrap>
                                        <Button
                                            size="middle"
                                            icon={<DownloadOutlined/>}
                                            onClick={downloadQr}
                                        >
                                            ดาวน์โหลด QR
                                        </Button>
                                        <Button
                                            type="primary"
                                            size="middle"
                                            icon={<SendOutlined/>}
                                            href={info.link}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            style={btnStyle}
                                        >
                                            เปิดลิงก์
                                        </Button>
                                    </Space>
                                )}
                            </div>
                        </div>
                    </>
                )}
            </div>
        </ConfigProvider>
    );
}