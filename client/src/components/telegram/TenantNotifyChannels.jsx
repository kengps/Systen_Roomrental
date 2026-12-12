import { useQuery } from '@tanstack/react-query';
import { Alert, Skeleton, Tabs } from 'antd';
import { getMyTelegramLink, unlinkMyTelegram, resetMyTelegram } from '../../service/api/telegramLink.js';
import TelegramLinkContent from './TelegramLinkCard.jsx';

/** หน้าผู้เช่า: แสดงทั้ง LINE และ Telegram; ช่องทางที่เจ้าของหอปิดไว้จะ disabled พร้อมแจ้ง "ปิดการใช้งาน" */
export default function TenantNotifyChannels() {
    const { data, isLoading, error } = useQuery({ queryKey: ['my-telegram-link'], queryFn: () => getMyTelegramLink(false) });

    if (isLoading) return <Skeleton active paragraph={{ rows: 3 }} />;
    if (error) return <Alert type="error" showIcon message={error.message || 'โหลดข้อมูลไม่สำเร็จ'} />;
    if (!data) return <Alert type="info" showIcon message="ไม่พบข้อมูลผู้เช่า" />;

    const channels = data.channels || {};
    const lineEnabled = channels.line !== false;
    const telegramEnabled = channels.telegram !== false;

    const card = (channel) => (
        <TelegramLinkContent
            variant="tenant"
            channel={channel}
            queryKey={['my-telegram-link']}
            fetcher={getMyTelegramLink}
            onReset={resetMyTelegram}
            onUnlink={() => unlinkMyTelegram(channel)}
        />
    );
    const disabledNote = (name) => (
        <Alert type="info" showIcon message={`${name} ถูกปิดใช้งานโดยเจ้าของหอ`} description="เจ้าของหอปิดช่องทางนี้ไว้ในหน้าแจ้งเตือน" />
    );

    return (
        <Tabs
            size="small"
            defaultActiveKey={lineEnabled ? 'line' : 'telegram'}
            items={[
                {
                    key: 'line',
                    label: lineEnabled ? `LINE${data.line?.linked ? ' ✓' : ''}` : 'LINE · ปิดการใช้งาน',
                    disabled: !lineEnabled,
                    children: lineEnabled ? card('line') : disabledNote('LINE'),
                },
                {
                    key: 'telegram',
                    label: telegramEnabled ? `Telegram${data.linked ? ' ✓' : ''}` : 'Telegram · ปิดการใช้งาน',
                    disabled: !telegramEnabled,
                    children: telegramEnabled ? card('telegram') : disabledNote('Telegram'),
                },
            ]}
        />
    );
}
