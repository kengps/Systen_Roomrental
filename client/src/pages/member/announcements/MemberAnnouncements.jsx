import PageHeader from '../../../components/common/PageHeader';
import { NotificationOutlined, PushpinFilled } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, ConfigProvider, Empty, Skeleton } from 'antd';
import dayjs from 'dayjs';
import { getMyAnnouncements } from '../../../service/api/notify.js';

const C = { ink: '#0F172A', line: '#E6E8F0', muted: '#5B6478', primary: '#4F46E5', soft: '#EEF0FF' };
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const LEVEL = {
    info: { label: 'ทั่วไป', bg: '#EEF0FF', fg: '#3730A3' },
    important: { label: 'สำคัญ', bg: '#FEF3C7', fg: '#92400E' },
    urgent: { label: 'ด่วน', bg: '#FEE2E2', fg: '#991B1B' },
};
const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const thDate = (d) => {
    const x = dayjs(d);
    return `${x.date()} ${THAI_MONTHS[x.month()]} ${x.year() + 543} · ${x.format('HH:mm')} น.`;
};

const css = `
.an-wrap { max-width: 860px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; font-family: ${FONT}; color: ${C.ink}; }
.an-title { margin: 0; font-size: 24px; font-weight: 700; display: flex; align-items: center; gap: 10px; }
.an-card { background: #fff; border: 1px solid ${C.line}; border-radius: 16px; padding: 16px 18px; display: flex; flex-direction: column; gap: 8px; }
.an-card h2 { margin: 0; font-size: 17px; font-weight: 700; line-height: 1.4; word-break: break-word; }
.an-meta { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 13px; color: ${C.muted}; }
.an-pill { border-radius: 999px; padding: 2px 10px; font-size: 12px; font-weight: 600; }
.an-body { margin: 0; font-size: 15px; line-height: 1.7; white-space: pre-line; word-break: break-word; }
`;

/** หน้าประกาศของผู้เช่า (ดูย้อนหลังได้) */
export default function MemberAnnouncements() {
    const { data, isLoading, error } = useQuery({ queryKey: ['my-announcements'], queryFn: getMyAnnouncements, staleTime: 60_000 });
    const items = data?.items || [];
    const now = dayjs();

    return (
        <ConfigProvider theme={{ token: { fontFamily: FONT } }}>
            <style>{css}</style>
            <div className="an-wrap">
                <PageHeader icon={<NotificationOutlined />} title="ประกาศจากหอพัก" subtitle="ข่าวสารและประกาศจากเจ้าของหอ ดูย้อนหลังได้ทั้งหมด" style={{ marginBottom: 4 }} />
                {isLoading ? <Skeleton active /> : error ? <Alert type="error" showIcon message={error.message} /> : items.length === 0 ? (
                    <div className="an-card"><Empty description="ยังไม่มีประกาศ" /></div>
                ) : items.map((a) => {
                    const lv = LEVEL[a.level] || LEVEL.info;
                    const running = a.marquee && a.marqueeEnd && dayjs(a.marqueeEnd).isAfter(now) && (!a.marqueeStart || !dayjs(a.marqueeStart).isAfter(now));
                    return (
                        <article key={a._id} className="an-card" style={a.level === 'urgent' ? { borderColor: '#FCA5A5' } : undefined}>
                            <div className="an-meta">
                                {a.pinned && <PushpinFilled style={{ color: C.primary }} aria-label="ปักหมุด" />}
                                <span className="an-pill" style={{ background: lv.bg, color: lv.fg }}>{lv.label}</span>
                                {running && <span className="an-pill" style={{ background: '#DCFCE7', color: '#166534' }}>กำลังประกาศ</span>}
                                <span>{thDate(a.createdAt)}</span>
                            </div>
                            <h2>{a.title}</h2>
                            {a.body && <p className="an-body">{a.body}</p>}
                        </article>
                    );
                })}
            </div>
        </ConfigProvider>
    );
}
