import { BellOutlined, CopyOutlined, EnvironmentOutlined, HomeOutlined, PhoneOutlined, WalletOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Avatar, Button, ConfigProvider, message, Skeleton } from 'antd';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { listBillingTenant, listDataInformations } from '../../../service/api/tenants/informations.api';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import TelegramLinkContent from '../../../components/telegram/TelegramLinkCard.jsx';
import { getMyTelegramLink } from '../../../service/api/telegramLink.js';

/* ------------------------------------------------------------------ */
/* Design tokens (ตาม STYLE_GUIDE.md)                                  */
/* ------------------------------------------------------------------ */
const C = {
    ink: '#0F172A', raised: '#1E2A4A', line: '#E6E8F0', muted: '#5B6478', muted2: '#A5B0C6', chip: '#C7D2FE',
    sunken: '#F7F8FC', primary: '#4F46E5', soft: '#EEF0FF', softLine: '#C7CCF5', softText: '#3730A3',
};
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const theme = { token: { colorPrimary: C.primary, borderRadius: 12, fontFamily: FONT, controlHeight: 44 } };

const THAI_MONTHS = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const NEEDS_PAYMENT = ['pending', 'unpaid', 'overdue', 'partial', 'outstanding', 'rejected'];
const PHONE_LABEL = { mobile: 'มือถือ', office: 'สำนักงาน', home: 'บ้าน', fax: 'แฟกซ์' };


const css = `
.ip-wrap { max-width: 860px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; font-family: ${FONT}; color: ${C.ink}; }
.ip-banner { background: ${C.ink}; border-radius: 20px; padding: 24px 28px; display: flex; gap: 16px; align-items: center; }
.ip-banner-icon { width: 52px; height: 52px; border-radius: 14px; background: ${C.raised}; color: #A5B4FC; font-size: 24px;
  display: flex; align-items: center; justify-content: center; flex: none; }
.ip-title { margin: 0; font-size: 26px; font-weight: 700; color: #fff; line-height: 1.3; word-break: break-word; }
.ip-chip { background: ${C.raised}; color: ${C.chip}; border-radius: 999px; padding: 4px 12px; font-size: 13px; font-weight: 600; }
.ip-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap: 16px; align-items: start; }
.ip-card { background: #fff; border: 1px solid ${C.line}; border-radius: 20px; padding: 20px; display: flex; flex-direction: column; gap: 14px; }
.ip-h { margin: 0; font-size: 16px; font-weight: 700; display: flex; align-items: center; gap: 10px; }
.ip-h-icon { width: 36px; height: 36px; border-radius: 10px; background: ${C.soft}; color: ${C.primary}; display: flex; align-items: center; justify-content: center; }
.ip-bank { border: 1px solid ${C.line}; background: ${C.sunken}; border-radius: 16px; padding: 14px; display: flex; align-items: center; gap: 12px; }
.ip-phone { min-height: 48px; box-sizing: border-box; border: 1px solid ${C.softLine}; background: ${C.soft}; color: ${C.softText};
  border-radius: 12px; padding: 0 14px; display: flex; align-items: center; gap: 10px; text-decoration: none; font-size: 15px; font-weight: 600; }
.ip-phone:hover { border-color: ${C.primary}; color: ${C.softText}; }
.ip-pill { border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600; background: #FEF1DC; color: #92400E; }
.ip-wrap a:focus-visible, .ip-wrap button:focus-visible { outline: 3px solid ${C.softLine}; outline-offset: 2px; }
@media (max-width: 640px) { .ip-banner { padding: 20px; } .ip-title { font-size: 22px; } }
`;

const Section = ({ icon, title, children }) => (
    <section className="ip-card">
        <h2 className="ip-h"><span className="ip-h-icon" aria-hidden="true">{icon}</span>{title}</h2>
        {children}
    </section>
);

// --- Component ---
const ApartmentInformations = () => {
    const navigate = useNavigate();
    const { user } = persistMiddleware();
    const accountId = user?.userPayLoad?.user?.id;

    const { data, isLoading, isError } = useQuery({
        queryKey: ['listInformations'],
        queryFn: () => listDataInformations(accountId),
        enabled: !!accountId,
    });

    // บิลที่ยังต้องชำระ (ใช้ query key เดียวกับหน้า "ชำระค่าเช่า")
    const { data: bills = [] } = useQuery({
        queryKey: ['listBilling', accountId],
        queryFn: () => listBillingTenant(accountId),
        select: (res) => res?.data?.result || [],
        enabled: !!accountId,
    });

    if (isLoading) return <Skeleton active paragraph={{ rows: 8 }} />;
    if (isError) return <Alert type="error" showIcon message="โหลดข้อมูลหอพักไม่สำเร็จ" />;

    const { apartment, bank = [], room } = data?.data?.informations || {};
    if (!apartment) {
        return <Alert type="info" showIcon message="ยังไม่มีข้อมูลหอพักของคุณ" description="กรุณาติดต่อผู้ดูแลหอพัก" />;
    }

    const dueBills = bills
        .filter((b) => NEEDS_PAYMENT.includes(String(b.status || '').trim()))
        .sort((a, b) => ((a.billingPeriod?.year || 0) * 100 + (a.billingPeriod?.month || 0)) - ((b.billingPeriod?.year || 0) * 100 + (b.billingPeriod?.month || 0)));
    const nextBill = dueBills[0];
    const recalledBills = bills.filter((b) => String(b.status || '').trim() === 'recalled');
    const nextAmount = nextBill
        ? (Number(nextBill.totalAmount) || 0) + (Number(nextBill.penaltyAmount) || 0) - (Number(nextBill.paidAmount) || 0)
        : 0;

    const address = [
        apartment.addressLine,
        apartment.tambon && `ต.${apartment.tambon}`,
        apartment.amphure && `อ.${apartment.amphure}`,
        apartment.province && `จ.${apartment.province}`,
        apartment.zipCode,
    ].filter(Boolean).join(' ');
    const phones = (apartment.phones || []).filter((p) => p.number);

    const handleCopy = (text) => {
        navigator.clipboard.writeText(String(text || ''));
        message.success(`คัดลอกเลขที่บัญชี ${text} แล้ว`);
    };

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>
            <div className="ip-wrap">
                <div className="ip-banner">
                    <span className="ip-banner-icon"><HomeOutlined /></span>
                    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <h1 className="ip-title">{apartment.apartmentName}</h1>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {room?.roomNumber && <span className="ip-chip">ห้อง {room.roomNumber}</span>}
                            {room?.floor != null && <span className="ip-chip">ชั้น {room.floor}</span>}
                        </div>
                    </div>
                </div>

                {nextBill ? (
                    <section className="ip-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <h2 className="ip-h" style={{ gap: 0 }}>บิลที่ต้องชำระ</h2>
                            <span className="ip-pill">{dueBills.length > 1 ? `ค้าง ${dueBills.length} บิล` : 'รอชำระ'}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                            <span style={{ fontSize: 32, fontWeight: 700 }}>{(Number(nextAmount) || 0).toLocaleString('th-TH')}</span>
                            <span style={{ fontSize: 15, color: C.muted }}>บาท</span>
                        </div>
                        <span style={{ fontSize: 14, color: C.muted }}>
                            รอบบิล {THAI_MONTHS[nextBill.billingPeriod?.month] || ''} {nextBill.billingPeriod?.year || ''}
                            {nextBill.dueDate ? ` · ครบกำหนด ${dayjs(nextBill.dueDate).format('DD/MM/YYYY')}` : ''}
                        </span>
                        <Button
                            type="primary"
                            size="large"
                            icon={<WalletOutlined />}
                            onClick={() => navigate(`/member/listbills/bills/${nextBill.billId || nextBill._id}`)}
                            style={{ fontWeight: 600 }}
                        >
                            ชำระค่าเช่า
                        </Button>
                    </section>
                ) : recalledBills.length > 0 ? (
                    <section className="ip-card">
                        <span style={{ fontSize: 15, color: '#1E40AF', fontWeight: 600 }}>เจ้าของหอกำลังแก้ไขบิล</span>
                        <span style={{ fontSize: 14, color: C.muted }}>ยังไม่ต้องชำระตอนนี้ คุณจะได้รับแจ้งเตือนเมื่อได้รับบิลฉบับใหม่</span>
                    </section>
                ) : (
                    <section className="ip-card" style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <span style={{ fontSize: 15, color: '#166534', fontWeight: 600 }}>ไม่มีบิลค้างชำระ</span>
                    </section>
                )}

                <div className="ip-grid">
                    <Section icon={<EnvironmentOutlined />} title="ที่อยู่และติดต่อ">
                        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.7 }}>{address || '-'}</p>
                        {phones.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {phones.map((p, i) => (
                                    <a key={i} className="ip-phone" href={`tel:${String(p.number).replace(/[^\d+]/g, '')}`}>
                                        <PhoneOutlined aria-hidden="true" />
                                        {PHONE_LABEL[p.type] || 'โทร'} · {p.number}
                                    </a>
                                ))}
                            </div>
                        ) : (
                            <span style={{ fontSize: 14, color: C.muted }}>ยังไม่มีเบอร์ติดต่อ</span>
                        )}
                    </Section>

                    <Section icon={<WalletOutlined />} title="บัญชีสำหรับโอนเงิน">
                        {bank.length === 0 ? (
                            <span style={{ fontSize: 14, color: C.muted }}>ยังไม่มีข้อมูลบัญชี</span>
                        ) : bank.map((item) => (
                            <div key={item._id} className="ip-bank">
                                <Avatar
                                    src={item.bankKey ? `/icons/banks/${String(item.bankKey).toUpperCase()}.png` : undefined}
                                    shape="square"
                                    size={40}
                                    style={{ flex: 'none', background: C.raised, borderRadius: 10 }}
                                >
                                    {String(item.bankKey || '?').slice(0, 2).toUpperCase()}
                                </Avatar>
                                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                                    <span style={{ fontSize: 13, color: C.muted }}>{String(item.bankKey || '').toUpperCase()}</span>
                                    <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: 0.5, wordBreak: 'break-all' }}>{item.accountNumber}</span>
                                    <span style={{ fontSize: 13, color: C.muted }}>{item.accountName}</span>
                                </div>
                                <Button
                                    aria-label="คัดลอกเลขบัญชี"
                                    icon={<CopyOutlined />}
                                    onClick={() => handleCopy(item.accountNumber)}
                                    style={{ width: 44, height: 44, flex: 'none', background: C.soft, borderColor: C.softLine, color: C.softText }}
                                />
                            </div>
                        ))}
                    </Section>

                    <Section icon={<BellOutlined />} title="รับแจ้งเตือนทาง Telegram">
                        <TelegramLinkContent variant="tenant" queryKey={['my-telegram-link']} fetcher={getMyTelegramLink} />
                    </Section>
                </div>
            </div>
        </ConfigProvider>
    );
};

export default ApartmentInformations;
