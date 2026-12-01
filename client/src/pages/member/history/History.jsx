import { DownOutlined, HistoryOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, ConfigProvider, Empty, Skeleton } from 'antd';
import dayjs from 'dayjs';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listBillingTenant } from '../../../service/api/tenants/informations.api';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';

/* ------------------------------------------------------------------ */
/* Design tokens (ตาม STYLE_GUIDE.md)                                  */
/* ------------------------------------------------------------------ */
const C = {
    ink: '#0F172A', raised: '#1E2A4A', line: '#E6E8F0', muted: '#5B6478', muted2: '#A5B0C6',
    sunken: '#F7F8FC', primary: '#4F46E5', soft: '#EEF0FF', softLine: '#C7CCF5', softText: '#3730A3', okNum: '#15803D',
};
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const theme = { token: { colorPrimary: C.primary, borderRadius: 12, fontFamily: FONT, controlHeight: 44 } };

const THAI_MONTHS = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

// ป้ายสถานะ: มีข้อความกำกับเสมอ
const STATUS = {
    paid: { bg: '#DCFCE7', fg: '#166534', text: 'ชำระแล้ว' },
    completed: { bg: '#DCFCE7', fg: '#166534', text: 'ชำระแล้ว' },
    partial: { bg: '#FEF1DC', fg: '#92400E', text: 'ชำระบางส่วน' },
    outstanding: { bg: '#FEF1DC', fg: '#92400E', text: 'ค้างชำระบางส่วน' },
    waiting: { bg: '#E6EEFF', fg: '#1E40AF', text: 'รอตรวจสอบ' },
    pending: { bg: '#FEF1DC', fg: '#92400E', text: 'รอชำระ' },
    unpaid: { bg: '#FEF1DC', fg: '#92400E', text: 'รอชำระ' },
    overdue: { bg: '#FFE4E9', fg: '#9F1239', text: 'เกินกำหนด' },
    rejected: { bg: '#FFE4E9', fg: '#9F1239', text: 'ถูกปฏิเสธ' },
    cancelled: { bg: '#F1F3F9', fg: '#5B6478', text: 'ยกเลิก' },
    recalled: { bg: '#E6EEFF', fg: '#1E40AF', text: 'กำลังแก้ไข' },
};
const METHOD = { transfer: 'โอนเงิน', cash: 'เงินสด', card: 'บัตร', cheque: 'เช็ค' };

const num = (n) => (Number(n) || 0).toLocaleString('th-TH');

const css = `
.hs-wrap { max-width: 860px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; font-family: ${FONT}; color: ${C.ink}; }
.hs-banner { background: ${C.ink}; border-radius: 20px; padding: 24px 28px; display: flex; flex-direction: column; gap: 16px; }
.hs-banner-icon { width: 52px; height: 52px; border-radius: 14px; background: ${C.raised}; color: #A5B4FC; font-size: 24px;
  display: flex; align-items: center; justify-content: center; flex: none; }
.hs-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.hs-stat { background: ${C.raised}; border-radius: 16px; padding: 14px; display: flex; flex-direction: column; }
.hs-item { background: #fff; border: 1px solid ${C.line}; border-radius: 16px; overflow: hidden; }
.hs-toggle { width: 100%; border: 0; background: transparent; font: inherit; color: inherit; text-align: left; cursor: pointer;
  padding: 16px 18px; display: flex; flex-direction: column; gap: 8px; }
.hs-toggle:focus-visible, .hs-wrap button:focus-visible { outline: 3px solid ${C.softLine}; outline-offset: -3px; }
.hs-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; width: 100%; }
.hs-pill { border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600; white-space: nowrap; }
.hs-detail { border-top: 1px solid ${C.line}; background: ${C.sunken}; padding: 12px 18px; display: flex; flex-direction: column; gap: 10px; }
.hs-link { min-height: 44px; border: 1px solid ${C.softLine}; background: ${C.soft}; color: ${C.softText}; border-radius: 12px;
  font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
@media (max-width: 640px) { .hs-banner { padding: 20px; } }
`;

// ประวัติการชำระเงินของผู้เช่า: บิลทุกเดือน กดเพื่อดูรายการชำระของบิลนั้น
const History = () => {
    const navigate = useNavigate();
    const { user } = persistMiddleware();
    const accountId = user?.userPayLoad?.user?.id;
    const [openId, setOpenId] = useState(null);

    const { data: bills = [], isLoading, isError, error } = useQuery({
        queryKey: ['listBilling', accountId],
        queryFn: () => listBillingTenant(accountId),
        select: (res) => res?.data?.result || [],
        enabled: !!accountId,
    });

    if (isLoading) return <Skeleton active paragraph={{ rows: 8 }} />;
    if (isError) {
        return <Alert type="error" showIcon message="โหลดประวัติการชำระเงินไม่สำเร็จ" description={error?.message} />;
    }

    const sorted = [...bills].sort((a, b) =>
        ((b.billingPeriod?.year || 0) * 100 + (b.billingPeriod?.month || 0)) -
        ((a.billingPeriod?.year || 0) * 100 + (a.billingPeriod?.month || 0)));
    const totalPaid = bills.reduce((s, b) => s + (Number(b.paidAmount) || 0), 0);

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>
            <div className="hs-wrap">
                <div className="hs-banner">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <span className="hs-banner-icon"><HistoryOutlined /></span>
                        <div>
                            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, color: '#fff', lineHeight: 1.3 }}>ประวัติการชำระเงิน</h1>
                            <p style={{ margin: '4px 0 0', fontSize: 14, color: C.muted2 }}>กดที่บิลเพื่อดูรายการชำระ</p>
                        </div>
                    </div>
                    <div className="hs-stats">
                        <div className="hs-stat">
                            <span style={{ fontSize: 12, color: C.muted2 }}>ชำระแล้วทั้งหมด</span>
                            <span style={{ fontSize: 20, fontWeight: 700, color: '#fff' }}>{num(totalPaid)} <span style={{ fontSize: 13, fontWeight: 500, color: C.muted2 }}>บาท</span></span>
                        </div>
                        <div className="hs-stat">
                            <span style={{ fontSize: 12, color: C.muted2 }}>จำนวนบิล</span>
                            <span style={{ fontSize: 20, fontWeight: 700, color: '#fff' }}>{bills.length} <span style={{ fontSize: 13, fontWeight: 500, color: C.muted2 }}>บิล</span></span>
                        </div>
                    </div>
                </div>

                {sorted.length === 0 ? (
                    <div className="hs-item" style={{ padding: 24 }}>
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีบิลค่าเช่า" />
                    </div>
                ) : sorted.map((b) => {
                    const st = STATUS[String(b.status || '').trim()] || { bg: '#F1F3F9', fg: C.muted, text: b.status || '-' };
                    const total = (Number(b.totalAmount) || 0) + (Number(b.penaltyAmount) || 0);
                    const open = openId === b._id;
                    const payments = Array.isArray(b.paymentHistory) ? b.paymentHistory : [];
                    return (
                        <article key={b._id} className="hs-item">
                            <button
                                type="button"
                                className="hs-toggle"
                                aria-expanded={open}
                                onClick={() => setOpenId(open ? null : b._id)}
                            >
                                <span className="hs-row">
                                    <span style={{ fontSize: 16, fontWeight: 700 }}>
                                        {THAI_MONTHS[b.billingPeriod?.month] || '-'} {b.billingPeriod?.year || ''}
                                    </span>
                                    <span className="hs-pill" style={{ background: st.bg, color: st.fg }}>{st.text}</span>
                                </span>
                                <span className="hs-row" style={{ fontSize: 14, color: C.muted }}>
                                    <span>
                                        {String(b.status || '').trim() === 'recalled'
                                            ? 'เจ้าของหอกำลังแก้ไขบิลนี้'
                                            : `ชำระ ${num(b.paidAmount)} / ${num(total)} บาท${Number(b.revision) > 1 ? ' · ฉบับแก้ไข' : ''}`}
                                    </span>
                                    <DownOutlined style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
                                </span>
                            </button>
                            {open && (
                                <div className="hs-detail">
                                    {payments.length === 0 ? (
                                        <span style={{ fontSize: 14, color: C.muted }}>ยังไม่มีรายการชำระสำหรับบิลนี้</span>
                                    ) : payments.map((p, i) => (
                                        <div key={i} className="hs-row">
                                            <span style={{ display: 'flex', flexDirection: 'column' }}>
                                                <span style={{ fontSize: 14, fontWeight: 600 }}>{METHOD[p.paymentMethod] || p.paymentMethod || 'ชำระเงิน'}</span>
                                                <span style={{ fontSize: 12, color: C.muted }}>
                                                    {p.updatedAt ? dayjs(p.updatedAt).format('DD/MM/YYYY HH:mm') : '-'}
                                                </span>
                                            </span>
                                            <span style={{ fontSize: 15, fontWeight: 700, color: C.okNum }}>+{num(p.amount)}</span>
                                        </div>
                                    ))}
                                    <button
                                        type="button"
                                        className="hs-link"
                                        onClick={() => navigate(`/member/listbills/bills/${b.billId || b._id}`)}
                                    >
                                        ดูรายละเอียดบิล
                                    </button>
                                </div>
                            )}
                        </article>
                    );
                })}
            </div>
        </ConfigProvider>
    );
};

export default History;
