import { useQuery } from '@tanstack/react-query';
import { Alert, Skeleton, Tabs } from 'antd';
import { getMyTelegramLink } from '../../service/api/telegramLink.js';
import TelegramLinkContent from './TelegramLinkCard.jsx';

/** หน้าผู้เช่า: เชื่อมรับแจ้งเตือนเฉพาะช่องทางที่หอเปิดไว้ (LINE / Telegram) */
export default function TenantNotifyChannels() {
    const { data, isLoading, error } = useQuery({ queryKey: ['my-telegram-link'], queryFn: () => getMyTelegramLink(false) });

    if (isLoading) return <Skeleton active paragraph={{ rows: 3 }} />;
    if (error) return <Alert type="error" showIcon message={error.message || 'โหลดข้อมูลไม่สำเร็จ'} />;

    const channels = data?.channels || {};
    const hasTelegram = !!data?.hasBot && channels.telegram !== false;
    const hasLine = !!data?.line?.hasChannel && channels.line !== false;
    if (!hasTelegram && !hasLine) return <Alert type="info" showIcon message="หอพักยังไม่เปิดใช้การแจ้งเตือนทาง LINE หรือ Telegram" />;

    const card = (channel) => (
        <TelegramLinkContent variant="tenant" channel={channel} queryKey={['my-telegram-link']} fetcher={getMyTelegramLink} onReset={true} onUnlink={true}/>
    );
    if (hasTelegram && hasLine) {
        return (
            <Tabs
                size="small"
                items={[
                    { key: 'line', label: `LINE${data.line.linked ? ' ✓' : ''}`, children: card('line') },
                    { key: 'telegram', label: `Telegram${data.linked ? ' ✓' : ''}`, children: card('telegram') },
                ]}
            />
        );
    }
    return card(hasLine ? 'line' : 'telegram');
}
