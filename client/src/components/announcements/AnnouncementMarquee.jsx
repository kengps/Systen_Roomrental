import { NotificationOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { getMyAnnouncements } from '../../service/api/notify.js';

const THEME = {
    info: { bg: '#EEF0FF', fg: '#3730A3', line: '#C7CCF5' },
    important: { bg: '#FEF3C7', fg: '#92400E', line: '#FCD34D' },
    urgent: { bg: '#FEE2E2', fg: '#991B1B', line: '#FCA5A5' },
};
const RANK = { urgent: 3, important: 2, info: 1 };

const css = `
.am-bar { display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 0 14px; border-bottom: 1px solid; cursor: pointer;
  font-family: 'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif; font-size: 14px; font-weight: 600; overflow: hidden; }
.am-bar:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
.am-track { flex: 1; min-width: 0; overflow: hidden; mask-image: linear-gradient(90deg, transparent, #000 24px, #000 calc(100% - 24px), transparent); }
.am-move { display: inline-flex; white-space: nowrap; animation: am-scroll linear infinite; will-change: transform;
  line-height: 1.9; padding: 4px 0; } /* เผื่อที่ให้สระ/วรรณยุกต์ไทยที่ซ้อนด้านบน ไม่ให้ถูกตัด */
.am-move > span { padding-right: 64px; }
.am-bar:hover .am-move { animation-play-state: paused; }
@keyframes am-scroll { from { transform: translateX(0); } to { transform: translateX(-50%); } }
@media (prefers-reduced-motion: reduce) {
  .am-move { animation: none; display: block; overflow: hidden; text-overflow: ellipsis; }
  .am-move > span + span { display: none; }
}
`;

/** ข้อความวิ่งด้านบนหน้าผู้เช่า (ประกาศที่อยู่ในช่วงเวลาที่เจ้าของหอกำหนด) */
export default function AnnouncementMarquee() {
    const navigate = useNavigate();
    const { data } = useQuery({
        queryKey: ['my-announcements'],
        queryFn: getMyAnnouncements,
        refetchInterval: 5 * 60_000,
        staleTime: 60_000,
    });

    const now = Date.now();
    const active = (data?.marquee || []).filter((a) =>
        (!a.marqueeStart || new Date(a.marqueeStart).getTime() <= now) && a.marqueeEnd && new Date(a.marqueeEnd).getTime() > now);
    if (!active.length) return null;

    const level = active.reduce((m, a) => (RANK[a.level] > RANK[m] ? a.level : m), 'info');
    const t = THEME[level] || THEME.info;
    const text = active
        .map((a) => {
            const first = String(a.body || '').split('\n').map((s) => s.trim()).find(Boolean);
            return first ? `${a.title} — ${first}` : a.title;
        })
        .join('     •     ');
    const duration = Math.min(90, Math.max(14, text.length * 0.28));
    const go = () => navigate('/member/announcements');

    return (
        <>
            <style>{css}</style>
            <div
                className="am-bar"
                role="link"
                tabIndex={0}
                aria-label={`ประกาศ: ${text}`}
                onClick={go}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }}
                style={{ background: t.bg, color: t.fg, borderColor: t.line }}
            >
                <NotificationOutlined aria-hidden="true" style={{ fontSize: 16, flex: 'none' }} />
                <div className="am-track">
                    <div className="am-move" style={{ animationDuration: `${duration}s` }}>
                        <span>{text}</span>
                        <span aria-hidden="true">{text}</span>
                    </div>
                </div>
            </div>
        </>
    );
}
