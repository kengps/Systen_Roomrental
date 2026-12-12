import {
    CheckOutlined,
    CloseOutlined,
    FileDoneOutlined,
    FileTextOutlined,
    PictureOutlined,
    ScanOutlined,
} from '@ant-design/icons';
import { Alert, Button, ConfigProvider, Drawer, Image, Input, Modal, Popconfirm, Select, Space, Typography } from "antd";
import dayjsLib from "dayjs";
import persistMiddleware from "../../../../service/zustand/middleware/persistMiddleware";
import FlexiblePaymentModal from './FlexiblePaymentModal';
import { useEffect, useState } from 'react';
import FlexiblePaymentCancelModal from './DescriptionCancelModel';
import { canclePayment, confirmPayment, reversePayment } from '../../../../service/api/bill';
import Swal from 'sweetalert2';
import PaymentHistory from '../../../member/components/paments/PaymentHistory';
import { useQueryClient } from '@tanstack/react-query';
import LateFeeAdjustModal from './LateFeeAdjustModal';

const { Text } = Typography;

/* ---------- Design tokens ---------- */
const C = {
    ink: '#0F172A',
    raised: '#1E2A4A',
    page: '#F4F5F9',
    card: '#FFFFFF',
    line: '#E6E8F0',
    muted: '#5B6478',
    sunken: '#F7F8FC',
    primary: '#4F46E5',
    primarySoft: '#EEF0FF',
    primarySoftText: '#3730A3',
    onDarkMuted: '#A5B0C6',
    onDarkIcon: '#A5B4FC',
    okBg: '#DCFCE7', okFg: '#166534', okNum: '#15803D',
    badBg: '#FFE4E9', badFg: '#9F1239', badNum: '#BE123C',
    warnBg: '#FEF1DC', warnFg: '#B45309',
};

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

const theme = {
    token: { colorPrimary: C.primary, borderRadius: 12, fontFamily: FONT, controlHeight: 44 },
};

const css = `
.pda { font-family:${FONT}; }
.pda-section { background:${C.card}; border:1px solid ${C.line}; border-radius:20px; padding:20px; }
.pda-section-head { display:flex; align-items:center; gap:12px; margin-bottom:16px; }
.pda-section-icon { width:36px; height:36px; border-radius:10px; background:${C.primarySoft}; color:${C.primary}; display:flex; align-items:center; justify-content:center; font-size:18px; flex-shrink:0; }
.pda-section-title { margin:0; font-size:16px; font-weight:700; color:${C.ink}; }

.pda-pill { display:inline-block; padding:2px 12px; border-radius:999px; font-size:13px; font-weight:600; }
.pda-pill-ok { background:${C.okBg}; color:${C.okFg}; }
.pda-pill-bad { background:${C.badBg}; color:${C.badFg}; }
.pda-pill-warn { background:${C.warnBg}; color:${C.warnFg}; }
.pda-pill-neutral { background:${C.sunken}; color:${C.muted}; border:1px solid ${C.line}; }

.pda-pay-card { border:1px solid ${C.line}; border-radius:16px; padding:20px; background:${C.card}; display:flex; flex-direction:column; gap:12px; }
.pda-pay-row { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; }
.pda-muted { color:${C.muted}; }
.pda-link { color:${C.primary}; font-weight:600; }
.pda-link:focus-visible { outline:3px solid #C7CCF5; outline-offset:2px; border-radius:4px; }

.pda-slip-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap:12px; align-items:start; }
.pda-slip-img { display:flex; justify-content:center; background:${C.sunken}; border:1px solid ${C.line}; border-radius:16px; padding:16px; margin-bottom:16px; }
.pda-slip-img .ant-image { max-width:100%; }
.pda-slip-img .ant-image-img { max-width:100%; height:auto; border-radius:12px; }

.pda-field { display:flex; flex-direction:column; gap:2px; }
.pda-field-label { font-size:13px; font-weight:600; color:${C.muted}; }
.pda-rule { height:1px; background:${C.line}; margin:4px 0; }
.pda-ref { font-family:ui-monospace,Menlo,monospace; font-size:12px; background:${C.sunken}; border:1px solid ${C.line}; padding:4px 8px; border-radius:8px; }
.pda-amount { font-size:20px; font-weight:700; color:${C.primary}; }
.pda-empty { min-height:240px; display:flex; align-items:center; justify-content:center; text-align:center; color:${C.muted}; background:${C.sunken}; border-radius:16px; padding:24px; }
.pda-actions { display:flex; justify-content:center; gap:12px; flex-wrap:wrap; }
.pda .ant-btn-primary { font-weight:600; }
.pda button:focus-visible { outline:3px solid #C7CCF5; outline-offset:2px; }

/* ---- Layout 2: Top timeline + Bento grid ---- */
.pda-top { position:sticky; top:0; z-index:5; display:flex; justify-content:space-between; align-items:center; gap:8px; padding:14px 16px; background:${C.ink}; }
.pda-top-left { display:flex; align-items:center; gap:10px; min-width:0; }
.pda-top-title { font-size:18px; font-weight:700; line-height:1.3; color:#fff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.pda-top-sub { font-size:13px; color:${C.onDarkMuted}; }
.pda-iconbtn { width:40px; height:40px; border-radius:12px; border:1px solid ${C.raised}; background:${C.raised}; color:#C7D2FE; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; flex:none; }
.pda-steps { background:#fff; border-top:1px solid ${C.line}; border-bottom:1px solid ${C.line}; padding:14px 12px 12px; }
.pda-steps-row { position:relative; display:flex; justify-content:space-between; }
.pda-track { position:absolute; left:40px; right:40px; top:12px; height:2px; background:${C.line}; }
.pda-track-fill { height:100%; background:#10B981; transition:width .3s ease; }
.pda-step { position:relative; z-index:1; width:80px; display:flex; flex-direction:column; align-items:center; text-align:center; }
.pda-dot { width:26px; height:26px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:700; background:#E2E8F0; color:#94A3B8; }
.pda-dot--done { background:#10B981; color:#fff; }
.pda-dot--wait { background:#FBBF24; color:${C.ink}; box-shadow:0 0 0 4px #FEF3C7; }
.pda-dot--bad { background:#E11D48; color:#fff; }
.pda-dot--final { background:${C.primary}; color:#fff; }
.pda-step-name { margin-top:4px; font-size:12px; font-weight:600; line-height:1.3; }
.pda-step-sub { font-size:11px; color:#94A3B8; line-height:1.3; }
.pda-body { padding:16px; display:flex; flex-direction:column; gap:12px; }
.pda-hero { background:${C.ink}; color:#fff; border-radius:18px; padding:16px; }
.pda-hero-row { display:flex; justify-content:space-between; align-items:center; gap:8px; }
.pda-hero-label { font-size:13px; color:${C.onDarkMuted}; }
.pda-hero-amt { font-size:32px; font-weight:700; line-height:1.2; letter-spacing:-.5px; }
.pda-hero-side { font-size:12px; color:${C.onDarkMuted}; text-align:right; }
.pda-bar { height:6px; background:rgba(255,255,255,.12); border-radius:999px; margin-top:12px; overflow:hidden; }
.pda-bar > div { height:100%; background:#34D399; border-radius:999px; transition:width .3s ease; }
.pda-stats { display:grid; grid-template-columns:repeat(auto-fit, minmax(110px, 1fr)); gap:8px; }
.pda-stat { background:#fff; border:1px solid ${C.line}; border-radius:14px; padding:10px 12px; min-width:0; }
.pda-stat-label { font-size:12px; color:#64748B; }
.pda-stat-val { font-size:16px; font-weight:700; margin-top:2px; }
.pda-tabs-card { background:#fff; border:1px solid ${C.line}; border-radius:16px; overflow:hidden; }
.pda-tabs { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:4px; padding:4px; background:${C.sunken}; border-bottom:1px solid #EEF0F5; }
.pda-tab { border:0; background:transparent; font:inherit; font-size:13px; font-weight:600; color:${C.muted}; padding:8px 4px; border-radius:12px; cursor:pointer; }
.pda-tab[aria-selected="true"] { background:#fff; color:${C.primary}; box-shadow:0 1px 2px rgba(15,23,42,.08); }
.pda-tab-body { padding:12px 14px; }
.pda-kv { display:flex; justify-content:space-between; align-items:center; gap:12px; font-size:13px; padding:6px 0; }
.pda-kv > span:first-child { color:${C.muted}; flex:none; }
.pda-kv > span:last-child { font-weight:600; text-align:right; min-width:0; }

@media (max-width: 600px) {
  .pda { font-size:13px; }
  .pda-top { padding:10px 12px; }
  .pda-top-title { font-size:16px; }
  .pda-top-sub { font-size:12px; }
  .pda-iconbtn { width:36px; height:36px; }
  .pda-steps { padding:12px 4px 10px; }
  .pda-step { width:72px; }
  .pda-track { left:36px; right:36px; }
  .pda-step-name { font-size:11px; }
  .pda-step-sub { font-size:10px; }
  .pda-body { padding:10px; gap:10px; }
  .pda-hero { padding:14px; border-radius:16px; }
  .pda-hero-amt { font-size:26px; }
  .pda-stat { padding:8px 10px; }
  .pda-stat-label { font-size:11px; }
  .pda-stat-val { font-size:14px; }
  .pda-tab { font-size:12px; padding:7px 2px; }
  .pda-tab-body { padding:6px 12px; }
  .pda-kv { font-size:12px; padding:5px 0; }
  .pda-section { padding:14px; border-radius:16px; }
  .pda-section-icon { width:30px; height:30px; font-size:15px; }
  .pda-section-title { font-size:14px; }
  .pda-pay-card { padding:12px; gap:6px; font-size:12px; border-radius:14px; }
  .pda-pill { font-size:11px; padding:1px 10px; }
  .pda-actions .ant-btn { width:100%; }
}
`;

/* ---------- ค่าคงที่/ตัวช่วยแสดงผล ---------- */
const colorMap = {
    'ค่าบริการตามบิล': C.muted,
    'ค่าปรับ': C.warnFg,
    'ยอดรวมทั้งหมด': C.okNum,
    'ยอดชำระแล้ว': C.okNum,
    'ค้างชำระ': C.badNum,
    'ชำระเกิน': C.badNum,
};

const paymentStatusLabel = {
    'completed': 'ชำระครบแล้ว',
    'outstanding': 'ค้างชำระ',
    'waiting': 'รอการตรวจสอบ',
    'pending': 'รอดำเนินการ',
    'rejected': 'ปฏิเสธการชำระ',
    'cancelled': 'ยกเลิก',
    'failed': 'ชำระไม่สำเร็จ',
    'refunded': 'คืนเงินแล้ว',
};
const paymentStatusTone = {
    'completed': 'ok',
    'outstanding': 'bad',
    'waiting': 'warn',
    'pending': 'warn',
    'rejected': 'bad',
    'failed': 'bad',
};
// สีป้ายสถานะบนพื้นเข้ม (การ์ดยอดรับชำระ)
const HERO_PILL = {
    ok: { bg: 'rgba(16,185,129,.2)', fg: '#6EE7B7' },
    warn: { bg: 'rgba(245,158,11,.2)', fg: '#FCD34D' },
    bad: { bg: 'rgba(251,113,133,.2)', fg: '#FDA4AF' },
    neutral: { bg: 'rgba(203,213,225,.18)', fg: '#CBD5E1' },
};

const partialStatus = (status) => {
    switch (status) {
        case 'approved': return { tone: 'ok', text: 'อนุมัติแล้ว' };
        case 'rejected': return { tone: 'bad', text: 'ปฏิเสธ' };
        case 'reversed': return { tone: 'bad', text: 'ยกเลิกการยืนยัน' };
        case 'completed': return { tone: 'ok', text: 'ยืนยันแล้ว' };
        case 'outstanding': return { tone: 'ok', text: 'ยืนยันบางส่วน' };
        case 'waiting': return { tone: 'warn', text: 'รอตรวจ' };
        case 'pending': return { tone: 'warn', text: 'รอการอนุมัติ' };
        default: return { tone: 'neutral', text: 'ไม่ทราบสถานะ' };
    }
};

const formatDate = (dateStr, timeStr) => {
    if (!dateStr || !timeStr) return '-';
    const year = dateStr.substring(0, 4);
    const month = dateStr.substring(4, 6);
    const day = dateStr.substring(6, 8);
    const time = timeStr.substring(0, 5);
    return `${day}/${month}/${year} ${time}`;
};

const formatAmount = (amount) => {
    return new Intl.NumberFormat('th-TH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(amount);
};

const formatPartialDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('th-TH', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
};

const formatPartialAmount = (amount) => new Intl.NumberFormat('th-TH').format(amount);

/* ---------- ชิ้นส่วนที่ใช้ซ้ำ ---------- */
// ผลตรวจสลิปอัตโนมัติตอนผู้เช่าส่ง (ถ้าหอเปิดใช้)
const SlipCheckBanner = ({ slipCheck }) => {
    if (!slipCheck?.status) return null;
    const passed = slipCheck.status === 'passed';
    return (
        <div
            role="status"
            style={{
                background: passed ? C.okBg : C.warnBg,
                color: passed ? C.okFg : C.warnFg,
                borderRadius: 16, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6,
            }}
        >
            <strong style={{ fontSize: 15 }}>
                {passed ? 'ตรวจสลิปอัตโนมัติผ่าน ระบบยืนยันการชำระให้แล้ว'
                    : slipCheck.status === 'rejected' ? 'ระบบตรวจสลิปอัตโนมัติปฏิเสธให้แล้ว และแจ้งผู้เช่าให้ส่งใหม่'
                        : 'ตรวจสลิปอัตโนมัติแล้ว มีจุดที่ต้องให้คุณตัดสิน'}
            </strong>
            {!passed && (slipCheck.reasons || []).length > 0 && (
                <ul style={{ margin: 0, paddingLeft: 20 }}>
                    {slipCheck.reasons.map((r) => <li key={r}>{r}</li>)}
                </ul>
            )}
            {(slipCheck.transRef || slipCheck.slipAmount != null) && (
                <span style={{ fontSize: 13, opacity: .85 }}>
                    {slipCheck.slipAmount != null && <>ยอดบนสลิป ฿{Number(slipCheck.slipAmount).toLocaleString('th-TH')} </>}
                    {slipCheck.senderName && <>· ผู้โอน {slipCheck.senderName} </>}
                    {slipCheck.transRef && <>· อ้างอิง {slipCheck.transRef}</>}
                </span>
            )}
        </div>
    );
};

// เดือนของบิล: ใช้ billingPeriod ของบิลจริง (เดือน 1-12, ปี พ.ศ.) ถ้าไม่มีค่อยใช้ค่าที่แยกจากคำอธิบาย
const TH_MONTHS = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const billMonthText = (p) => {
    const bp = p?.billId?.billingPeriod;
    if (bp?.month && bp?.year) return `${TH_MONTHS[Number(bp.month)] || bp.month} ${bp.year}`;
    const f = p?.billingPeriod;
    if (f?.month && f.month !== 'ไม่ระบุ') return `${f.month} ${f.year ? Number(f.year) + 543 : ''}`.trim();
    return '-';
};

const Section = ({ icon, title, children }) => (
    <section className="pda-section">
        {title && (
            <div className="pda-section-head">
                <div className="pda-section-icon" aria-hidden="true">{icon}</div>
                <h3 className="pda-section-title">{title}</h3>
            </div>
        )}
        {children}
    </section>
);

const Pill = ({ tone, children }) => (
    <span className={`pda-pill pda-pill-${tone}`}>{children}</span>
);

const Field = ({ label, children }) => (
    <div className="pda-field">
        <span className="pda-field-label">{label}</span>
        <div>{children}</div>
    </div>
);

const SlipImage = ({ src }) => (
    <div className="pda-slip-img">
        <Image width={280} src={src} alt="Slip" />
    </div>
);

const SlipResultPanel = ({ slipResult, isSameAmount, onApprove, onPartial, onReject, onRejectWithReason, onManualConfirm }) => (
    <Section icon={<ScanOutlined />} title="ผลการตรวจสอบ">
        {slipResult?.error ? (
            <Space direction="vertical" style={{ width: "100%" }} size={16}>
                <Field label="สถานะ">
                    <Pill tone="bad">ตรวจไม่ผ่าน</Pill>
                </Field>
                <Field label="เหตุผล">
                    <Text style={{ whiteSpace: 'pre-line' }}>{slipResult.message}</Text>
                </Field>
                <div className="pda-rule" />
                <Text type="secondary" style={{ fontSize: 13 }}>
                    ถ้าสลิปไม่ถูกต้อง กด "ปฏิเสธการชำระ" ระบบจะแจ้งผู้เช่าให้ส่งใหม่ ถ้าดูสลิปแล้วถูกต้อง (เช่น ตรวจอัตโนมัติใช้ไม่ได้) กดยืนยันเองได้
                </Text>
                <div className="pda-actions">
                    <Button danger type="primary" onClick={onRejectWithReason || onReject}>
                        ปฏิเสธการชำระ
                    </Button>
                    {onManualConfirm && (
                        <Button onClick={onManualConfirm}>
                            ยืนยันเอง (ตรวจด้วยตาแล้ว)
                        </Button>
                    )}
                </div>
            </Space>
        ) : slipResult ? (
            <Space direction="vertical" style={{ width: "100%" }} size={16}>
                <Field label="สถานะ">
                    <Pill tone={slipResult.success && slipResult.validation?.ok !== false ? 'ok' : 'bad'}>
                        {slipResult.success
                            ? (slipResult.validation?.ok === false ? 'สลิปจริง แต่ใช้ชำระบิลนี้ไม่ได้' : 'สลิปจริง ธนาคารยืนยันแล้ว')
                            : `${slipResult.message || ''} ไม่สำเร็จ`}
                    </Pill>
                </Field>

                {slipResult.fromAuto && (
                    <Alert
                        type="info"
                        showIcon
                        message="ผลตรวจจากตอนผู้เช่าส่งสลิป (ไม่ใช้โควต้าเพิ่ม)"
                        description="ตรวจรายละเอียดด้านล่าง แล้วกดยืนยันหรือปฏิเสธได้เลย — ถ้าสงสัยค่อยกด “ตรวจสลิปใหม่”"
                    />
                )}
                {slipResult.validation?.blocking?.length > 0 && (
                    <Alert
                        type="error"
                        showIcon
                        message="อนุมัติไม่ได้ กรุณาปฏิเสธการชำระ"
                        description={<ul style={{ margin: 0, paddingLeft: 18 }}>{slipResult.validation.blocking.map((r) => <li key={r}>{r}</li>)}</ul>}
                    />
                )}
                {slipResult.validation?.warnings?.length > 0 && (
                    <Alert
                        type="warning"
                        showIcon
                        message="ตรวจให้แน่ใจก่อนอนุมัติ"
                        description={<ul style={{ margin: 0, paddingLeft: 18 }}>{slipResult.validation.warnings.map((r) => <li key={r}>{r}</li>)}</ul>}
                    />
                )}

                <div className="pda-rule" />

                <Field label="จำนวนเงิน">
                    <span className="pda-amount">{formatAmount(slipResult.amount)} บาท</span>
                </Field>

                <Field label="วันที่/เวลา">
                    <Text>{formatDate(slipResult.transDate, slipResult.transTime)}</Text>
                </Field>

                <div className="pda-rule" />

                <Field label="ผู้โอน">
                    <div><Text>{slipResult.sender?.displayName}</Text></div>
                    <div><Text type="secondary">({slipResult.sender?.account?.value})</Text></div>
                </Field>

                <Field label="ผู้รับ">
                    <div><Text>{slipResult.receiver?.displayName}</Text></div>
                    <div><Text type="secondary">({slipResult.receiver?.account?.value})</Text></div>
                </Field>

                <div className="pda-rule" />

                <Field label="หมายเลขอ้างอิง">
                    <Text copyable className="pda-ref">{slipResult.transRef}</Text>
                </Field>

                <Field label="ธนาคารต้นทาง">
                    <Text>{slipResult.sendingBank}</Text>
                </Field>
                <Field label="ธนาคารปลายทาง">
                    <Text>{slipResult.receivingBank}</Text>
                </Field>

                <div className="pda-rule" />

                <div className="pda-actions">
                    {slipResult.validation?.ok === false ? (
                        <Button danger type="primary" onClick={onRejectWithReason || onReject}>
                            ปฏิเสธการชำระ
                        </Button>
                    ) : (
                        <>
                            {isSameAmount ? (
                                <Button type="primary" onClick={onApprove}>
                                    อนุมัติการชำระ
                                </Button>
                            ) : (
                                <Button type="primary" onClick={onPartial}>
                                    แบ่งจ่ายบางส่วน
                                </Button>
                            )}
                            <Button danger onClick={onReject}>
                                ปฏิเสธ
                            </Button>
                        </>
                    )}
                </div>
            </Space>
        ) : (
            <div className="pda-empty">
                <Text type="secondary">กรุณาตรวจสอบสลิปเพื่อดูผลลัพธ์</Text>
            </div>
        )}
    </Section>
);

const PaymentDrawerAdmin = ({
                                open,
                                onClose,
                                paymentData,
                                handleCheckSlip,
                                bankData,
                                setSelectedBank,
                                selectedBank,
                                slipResult,
                                handleConfirmSlip,
                                isSameAmount,
                                accountId,
                                // handleConfirm,
                                isSlipCheckEnabled = false,
                                handleCanceledSlip,
                            }) => {


    const [modalVisible, setModalVisible] = useState(false);
    const [modalVisibleCancel, setModalVisibleCancel] = useState(false);
    const [feeBill, setFeeBill] = useState(null);
    const [checking, setChecking] = useState(false);
    const [reverseOpen, setReverseOpen] = useState(false);
    const [reverseReason, setReverseReason] = useState('');
    const [reversing, setReversing] = useState(false);
    const [tab, setTab] = useState('info'); // 'info' | 'confirm'
    const { user } = persistMiddleware();
    const queryClient = useQueryClient();
    const myRole = String(user?.userPayLoad?.user?.role || '').trim();
    const canReverse = ['Owner', 'Developer'].includes(myRole);
    const payStatus = String(paymentData?.paymentStatus || '').trim();
    const confirmedStatus = ['completed', 'outstanding'].includes(payStatus);

    // วันเวลาที่สถานะนี้เกิดขึ้น (ยืนยัน / ปฏิเสธ / ยกเลิกการยืนยัน)
    const statusAt = (() => {
        const st = payStatus;
        const hist = (paymentData?.billId?.paymentHistory || []).filter((h) => h?.updatedAt);
        const last = (pred) => hist.filter(pred).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0]?.updatedAt;
        if (st === 'reversed' && paymentData?.reversal?.at) return { label: 'ยกเลิกการยืนยันเมื่อ', at: paymentData.reversal.at };
        if (st === 'completed' || st === 'outstanding') {
            const at = paymentData?.confirmedBy?.at
                || last((h) => h.paymentId === paymentData?.paymentId && !['rejected', 'reversed'].includes(h.paymentMethod))
                || last((h) => !['rejected', 'reversed'].includes(h.paymentMethod) && Number(h.amount) > 0);
            return at ? { label: st === 'completed' ? 'ชำระสำเร็จเมื่อ' : 'ยืนยันบางส่วนเมื่อ', at } : null;
        }
        if (st === 'rejected') {
            const at = last((h) => h.paymentMethod === 'rejected' && (!h.paymentId || h.paymentId === paymentData?.paymentId));
            return at ? { label: 'ปฏิเสธเมื่อ', at } : null;
        }
        return null;
    })();

    const doReverse = async () => {
        const reason = reverseReason.trim();
        if (reason.length < 3) return;
        setReversing(true);
        try {
            const res = await reversePayment(paymentData.paymentId, reason);
            setReverseOpen(false);
            setReverseReason('');
            Swal.fire({ icon: 'success', title: 'ยกเลิกการยืนยันแล้ว', text: `ย้อนยอด ${Number(res.amount || 0).toLocaleString('th-TH')} บาท ออกจากบิล และแจ้งผู้เช่าแล้ว`, timer: 2500, showConfirmButton: false });
            queryClient.invalidateQueries({ queryKey: ['listpayment'] });
            queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
        } catch (e) {
            Swal.fire({ icon: 'error', title: 'ยกเลิกไม่สำเร็จ', text: e?.message || 'กรุณาลองใหม่อีกครั้ง' });
        } finally {
            setReversing(false);
        }
    };
    const billOf = paymentData?.billId;
    const feeNow = Number(billOf?.penaltyAmount) || 0;
    const canAdjustFee = paymentData?.paymentStatus === 'waiting' && (feeNow > 0 || billOf?.lateFeeOverride?.amount != null);

    // ผลตรวจอัตโนมัติตอนผู้เช่าส่ง (ถ้ามี) → แสดงในช่องผลการตรวจสอบเลย ไม่ต้องกดตรวจซ้ำ
    const sc = paymentData?.slipCheck;
    const autoResult = !slipResult && sc?.status && sc.slipAmount != null ? {
        success: true,
        fromAuto: true,
        amount: sc.slipAmount,
        transDate: sc.transDate,
        transTime: sc.transTime,
        transRef: sc.transRef,
        sendingBank: sc.sendingBank,
        receivingBank: sc.receivingBank,
        sender: { displayName: sc.senderName, account: { value: sc.senderAccount } },
        receiver: { displayName: sc.receiverName, account: { value: sc.receiverAccount } },
        validation: {
            ok: sc.status !== 'rejected' && !sc.tampered,
            blocking: sc.status === 'rejected' || sc.tampered ? (sc.reasons || []) : [],
            warnings: sc.status === 'review' && !sc.tampered ? (sc.reasons || []) : [],
        },
    } : null;
    const shownResult = slipResult || autoResult;

    // เลือกบัญชีที่รับเงินให้เองจากเลขบัญชีผู้รับบนสลิป (เลขบางหลักถูกปิดเป็น x)
    const bankList = bankData?.result?.banks || [];
    const matchedBank = (() => {
        const mask = String(sc?.receiverAccount || '').replace(/[^0-9xX]/g, '').toLowerCase();
        if (!mask || !/[0-9]/.test(mask)) return null;
        return bankList.find((bk) => {
            const acc = String(bk.accountNumber || '').replace(/\D/g, '');
            if (acc.length !== mask.length) return false;
            return [...mask].every((ch, i) => ch === 'x' || ch === acc[i]);
        }) || null;
    })();
    useEffect(() => {
        if (matchedBank && !selectedBank && setSelectedBank) setSelectedBank(matchedBank);
    }, [matchedBank?._id]); // eslint-disable-line react-hooks/exhaustive-deps
    const outstandingNow = (Number(billOf?.totalAmount) || 0) + (Number(billOf?.penaltyAmount) || 0) - (Number(billOf?.paidAmount) || 0);
    const shownSameAmount = slipResult ? isSameAmount : (autoResult ? Math.abs(Number(autoResult.amount) - outstandingNow) < 0.01 : false);

    const options = (bankData?.result?.banks || []).map((item, index) => ({
        key: index + 1,
        value: item.accountNumber,
        label: `${item.accountName} (${item.bankKey.toUpperCase()})`,
        data: item // เก็บข้อมูลทั้ง object
    }));

    // โหลดรายการ/ตัวนับใหม่หลังยืนยันหรือปฏิเสธ → สถานะในหน้านี้และ drawer อัปเดตทันที
    const refreshAfterChange = () => {
        queryClient.invalidateQueries({ queryKey: ['listpayment'] });
        queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
    };
    const failed = (res) => res && Number(res.status) >= 400;

    const handleConfirm = async (data) => {
        try {
            if (data.reason) {
                // ปฏิเสธการชำระ (จาก modal เหตุผล)
                const res = await canclePayment({
                    accountId,
                    billId: paymentData.billId._id,
                    billNumber: paymentData.billId.billNumber,
                    paymentId: paymentData.paymentId,
                    tenant: paymentData.tenantInfo.id,
                    reason: data.reason,
                    description: data.description,
                    customNote: data.customNote || '',
                    timestamp: data.timestamp,
                });
                if (failed(res)) throw new Error(res.message);
                Swal.fire({ icon: 'success', title: 'ปฏิเสธการชำระแล้ว', text: 'แจ้งผู้เช่าให้ชำระใหม่แล้ว', timer: 2000, showConfirmButton: false });
                setModalVisibleCancel(false);
            } else {
                // จำบัญชีที่รับเงิน (บัญชีที่เลือกตอนตรวจสลิป) ไว้ทำรายงานรายรับแยกบัญชี
                const res = await confirmPayment({ ...data, accountId, ...(selectedBank?._id ? { bankId: selectedBank._id } : {}) });
                if (failed(res)) throw new Error(res.message);
                Swal.fire({ icon: 'success', title: 'ยืนยันการชำระสำเร็จ', timer: 2000, showConfirmButton: false });
                setModalVisible(false);
            }
            refreshAfterChange();
        } catch (e) {
            Swal.fire({ icon: 'error', title: 'ทำรายการไม่สำเร็จ', text: e?.response?.data?.message || e?.message || 'กรุณาลองใหม่อีกครั้ง' });
        }
    };

    const isCompletedOrRejected = ['completed', 'rejected', 'outstanding', 'reversed'].includes(payStatus);

    const bankSelect = (
        <Select
            style={{ width: "100%" }}
            options={options}
            value={selectedBank?.accountNumber}
            placeholder="เลือกบัญชีที่ได้รับโอน"
            aria-label="เลือกบัญชีที่ได้รับโอน"
            onChange={(value, option) => setSelectedBank(option.data)}
        />
    );

    const runCheck = async () => {
        setChecking(true);
        try { await handleCheckSlip(paymentData); } finally { setChecking(false); }
    };
    // มีผลตรวจจากตอนผู้เช่าส่งแล้ว → ปุ่มตรวจซ้ำเป็นปุ่มรอง (ใช้โควต้า ถามก่อน)
    const checkSlipButton = (
        <>
            {autoResult && !slipResult ? (
                <Popconfirm
                    title="ตรวจสลิปใหม่กับธนาคาร?"
                    description="จะใช้โควต้าตรวจสลิป 1 ครั้ง — ผลมักเหมือนเดิม"
                    okText="ตรวจใหม่"
                    cancelText="ยกเลิก"
                    onConfirm={runCheck}
                    disabled={!selectedBank}
                >
                    <Button disabled={!selectedBank} block loading={checking}>
                        {checking ? 'กำลังตรวจสลิปกับธนาคาร…' : 'ตรวจสลิปใหม่ (ใช้โควต้า)'}
                    </Button>
                </Popconfirm>
            ) : (
                <Button
                    disabled={!selectedBank}
                    type="primary"
                    block
                    loading={checking}
                    onClick={runCheck}
                >
                    {checking ? 'กำลังตรวจสลิปกับธนาคาร…' : 'ตรวจสอบสลิปการโอน'}
                </Button>
            )}
            {!selectedBank && (
                <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>เลือกบัญชีที่ได้รับโอนก่อน</Text>
            )}
        </>
    );

    /* ---------- ข้อมูลสำหรับ Layout 2 ---------- */
    const roomNo = paymentData?.tenantInfo?.roomNumber;
    const tone = paymentStatusTone[payStatus] || 'neutral';
    const heroPill = HERO_PILL[tone] || HERO_PILL.neutral;
    const payTotal = Number(paymentData?.totalAmount) || Number(shownResult?.amount) || 0;
    const billTotalAll = (Number(billOf?.totalAmount) || 0) + (Number(billOf?.penaltyAmount) || 0);
    const billPaid = Number(billOf?.paidAmount) || 0;
    const progressPct = billTotalAll > 0 ? Math.min(100, Math.max(0, (billPaid / billTotalAll) * 100)) : (payStatus === 'completed' ? 100 : 0);
    const paidAtShort = paymentData?.paymentDate ? dayjsLib(paymentData.paymentDate).format('D MMM') : '-';
    const lineItems = paymentData?.lineItems || [];
    const paymentHistoryList = billOf?.paymentHistory || [];
    const scStatus = sc?.status;

    // ขั้น 2: ตรวจสลิป
    const step2 = scStatus === 'passed'
        ? { cls: 'pda-dot--done', node: <ScanOutlined />, sub: 'ผ่านอัตโนมัติ', subColor: C.okNum }
        : scStatus === 'rejected'
            ? { cls: 'pda-dot--bad', node: <CloseOutlined />, sub: 'ไม่ผ่าน', subColor: C.badNum }
            : scStatus === 'review'
                ? { cls: 'pda-dot--wait', node: <ScanOutlined />, sub: 'ต้องตรวจเอง', subColor: C.warnFg }
                : { cls: confirmedStatus ? 'pda-dot--done' : '', node: <ScanOutlined />, sub: confirmedStatus ? 'ตรวจแล้ว' : (isSlipCheckEnabled ? 'รอตรวจ' : 'ตรวจด้วยตา') };
    // ขั้น 3: ยืนยัน
    const step3 = confirmedStatus
        ? { cls: 'pda-dot--done', node: <CheckOutlined />, name: payStatus === 'completed' ? 'ยืนยันแล้ว' : 'ยืนยันบางส่วน', nameColor: undefined }
        : payStatus === 'rejected'
            ? { cls: 'pda-dot--bad', node: <CloseOutlined />, name: 'ปฏิเสธ', nameColor: C.badNum }
            : payStatus === 'reversed'
                ? { cls: 'pda-dot--bad', node: <CloseOutlined />, name: 'ยกเลิกยืนยัน', nameColor: C.badNum }
                : { cls: 'pda-dot--wait', node: '3', name: 'รอยืนยัน', nameColor: C.warnFg };
    const receiptReady = payStatus === 'completed';
    const trackPct = receiptReady ? 1 : confirmedStatus ? 0.8 : ['rejected', 'reversed'].includes(payStatus) ? 0.66 : 0.45;

    // ส่วนตรวจสลิป/ปฏิเสธ หรือ รายการชำระที่ยืนยันแล้ว (ตรรกะเดิมทั้งหมด)
    const actionBlock = isCompletedOrRejected ? (
        <>
            {paymentData?.partialPayments?.map((item) => {
                const st = partialStatus(item.paymentStatus);
                return (
                    <div className="pda-pay-card" key={item._id}>
                        <div className="pda-pay-row">
                            <span>
                                {/* ห้อง {item.tenant?.room?.roomNumber} - {item.tenant?.firstName} {item.tenant?.lastName} */}
                            </span>
                            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                                <Pill tone={st.tone}>{st.text}</Pill>
                                {(() => {
                                    const s2 = String(item.paymentStatus || '').trim();
                                    const at = s2 === 'reversed' ? item.reversal?.at
                                        : ['completed', 'outstanding'].includes(s2) ? (item.confirmedAt || item.updatedAt)
                                            : s2 === 'rejected' ? item.updatedAt : null;
                                    const lb = s2 === 'reversed' ? 'ยกเลิกเมื่อ' : s2 === 'rejected' ? 'ปฏิเสธเมื่อ' : 'สำเร็จเมื่อ';
                                    return at ? <span className="pda-muted" style={{ fontSize: 12 }}>{lb} {dayjsLib(at).format('D MMM BBBB · HH:mm น.')}</span> : null;
                                })()}
                            </span>
                        </div>

                        {/* รหัสการชำระและวันที่ */}
                        <div className="pda-pay-row">
                            <div>
                                <strong>รหัสการชำระ:</strong> {item.paymentId}
                            </div>
                            <div className="pda-muted">
                                {formatPartialDate(item.paymentDate)}
                            </div>
                        </div>

                        {/* รายละเอียดการชำระ */}
                        <div>
                            <strong>รายละเอียด:</strong> {item.description}
                        </div>

                        {/* จำนวนเงิน */}
                        <div className="pda-pay-row">
                            <div>
                                <strong>จำนวนเงินรวม:</strong> ฿{formatPartialAmount(item.totalAmount)}
                            </div>
                        </div>

                        {/* หลักฐานการชำระ */}
                        {item.attachments && (
                            <div>
                                <strong>หลักฐานการชำระ:</strong>{' '}
                                <a
                                    className="pda-link"
                                    href={item.attachments}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    ดูหลักฐาน
                                </a>
                            </div>
                        )}
                    </div>
                );
            })}
        </>
    ) : (
        <>
            {/* ถ้าเปิดใช้ การเช็คสลิป */}
            {isSlipCheckEnabled ? (
                <>
                    {paymentData?.length > 0 ? (
                        <>
                            {paymentData?.map((item, index) => (
                                <div className="pda-slip-grid" key={index + 1}>
                                    {/* ส่วนบน - Slip Checker */}
                                    <Section icon={<PictureOutlined />} title="สลิปการโอน">
                                        <SlipImage src={item?.attachments} />
                                        <Space direction="vertical" style={{ width: "100%" }} size={12}>
                                            {bankSelect}
                                            {checkSlipButton}
                                        </Space>
                                    </Section>

                                    {/* ส่วนล่าง - ผลการตรวจสอบ */}
                                    <SlipResultPanel
                                        slipResult={shownResult}
                                        isSameAmount={shownSameAmount}
                                        onApprove={() => handleConfirmSlip(paymentData, shownResult)}
                                        onPartial={() => setModalVisible(true)}
                                        onReject={() => handleCanceledSlip(paymentData, shownResult)}
                                        onRejectWithReason={() => setModalVisibleCancel(true)}
                                        onManualConfirm={() => setModalVisible(true)}
                                    />
                                </div>
                            ))}
                        </>
                    ) : (
                        <div className="pda-slip-grid">
                            {/* ส่วนบน - Slip Checker */}
                            <Section icon={<PictureOutlined />} title="สลิปการโอน">
                                <SlipImage src={paymentData?.attachments} />
                                <Space direction="vertical" style={{ width: "100%" }} size={12}>
                                    {bankSelect}
                                    {checkSlipButton}
                                </Space>
                            </Section>

                            {/* ส่วนล่าง - ผลการตรวจสอบ */}
                            <SlipResultPanel
                                slipResult={shownResult}
                                isSameAmount={shownSameAmount}
                                onApprove={() => handleConfirmSlip(paymentData, shownResult)}
                                onPartial={() => setModalVisible(true)}
                                onReject={() => setModalVisibleCancel(true)}
                                onManualConfirm={() => setModalVisible(true)}
                            />
                        </div>
                    )}
                </>
            ) : (
                <>
                    {/* ถ้าไม่ได้เปิดใช้ การเช็คสลิป */}
                    <Section>
                        <SlipImage src={paymentData?.attachments} />
                        <Space direction="vertical" style={{ width: "100%" }} size={12}>
                            <Button
                                type="primary"
                                block
                                onClick={() => setModalVisible(true)}
                            >
                                ยืนยันการชำระ
                            </Button>

                            <Button
                                danger
                                block
                                // onClick={() => handleCanceledNotCheckSlip(paymentData)}
                                onClick={() => setModalVisibleCancel(true)}
                            >
                                ปฏิเสธ
                            </Button>
                        </Space>
                    </Section>
                </>
            )}
        </>
    );

    return (
        <ConfigProvider theme={theme}>
            <Drawer
                rootClassName="pda"
                styles={{
                    header: { display: 'none' },
                    body: { padding: 0, background: C.page },
                }}
                width="min(600px, 100vw)"
                onClose={onClose}
                open={open}
                placement="right"
                closable={false}
            >
                <style>{css}</style>

                {/* Top bar */}
                <div className="pda-top">
                    <div className="pda-top-left">
                        <button type="button" className="pda-iconbtn" aria-label="ปิด" onClick={onClose}>
                            <CloseOutlined />
                        </button>
                        <div style={{ minWidth: 0 }}>
                            <div className="pda-top-title">ห้อง {roomNo} · {paymentData?.tenantInfo?.name}</div>
                            <div className="pda-top-sub">รอบบิล {billMonthText(paymentData)}</div>
                        </div>
                    </div>
                </div>

                {/* Horizontal timeline */}
                <div className="pda-steps">
                    <div className="pda-steps-row">
                        <div className="pda-track">
                            <div className="pda-track-fill" style={{ width: `${trackPct * 100}%` }} />
                        </div>
                        <div className="pda-step">
                            <span className="pda-dot pda-dot--done"><CheckOutlined /></span>
                            <span className="pda-step-name">ผู้เช่าโอน</span>
                            <span className="pda-step-sub">{paidAtShort}</span>
                        </div>
                        <div className="pda-step">
                            <span className={`pda-dot ${step2.cls}`}>{step2.node}</span>
                            <span className="pda-step-name">ตรวจสลิป</span>
                            <span className="pda-step-sub" style={step2.subColor ? { color: step2.subColor, fontWeight: 600 } : undefined}>{step2.sub}</span>
                        </div>
                        <div className="pda-step">
                            <span className={`pda-dot ${step3.cls}`}>{step3.node}</span>
                            <span className="pda-step-name" style={step3.nameColor ? { color: step3.nameColor } : undefined}>{step3.name}</span>
                            <span className="pda-step-sub">฿{payTotal.toLocaleString('th-TH')}</span>
                        </div>
                        <div className="pda-step">
                            <span className={`pda-dot ${receiptReady ? 'pda-dot--final' : ''}`}>{receiptReady ? <FileDoneOutlined /> : '4'}</span>
                            <span className="pda-step-name" style={{ color: receiptReady ? C.primary : '#94A3B8' }}>ออกใบเสร็จ</span>
                            <span className="pda-step-sub">{receiptReady ? 'พร้อมใช้' : '-'}</span>
                        </div>
                    </div>
                </div>

                <div className="pda-body">
                    {/* Hero: ยอดรับชำระ */}
                    <section className="pda-hero">
                        <div className="pda-hero-row">
                            <span className="pda-hero-label">ยอดรับชำระ · ห้อง {roomNo}</span>
                            <span className="pda-pill" style={{ background: heroPill.bg, color: heroPill.fg, fontSize: 12, padding: '3px 10px' }}>
                                ● {paymentStatusLabel[payStatus] || payStatus}
                            </span>
                        </div>
                        <div className="pda-hero-row" style={{ alignItems: 'baseline', marginTop: 6 }}>
                            <span className="pda-hero-amt">฿{payTotal.toLocaleString('th-TH')}</span>
                            <span className="pda-hero-side">
                                {paymentData?.paymentDate ? dayjsLib(paymentData.paymentDate).format('D MMM BBBB · HH:mm น.') : '-'}
                            </span>
                        </div>
                        <div className="pda-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressPct)} aria-label="สัดส่วนที่ชำระของบิล">
                            <div style={{ width: `${progressPct}%` }} />
                        </div>
                    </section>

                    {paymentData?.integrityStatus === 'mismatch' && (
                        <Alert
                            type="error"
                            showIcon
                            message="บิลนี้ถูกแก้ไขนอกระบบ"
                            description="ยอดหรือรายการในบิลไม่ตรงกับตอนออกบิล ระบบระงับการยืนยันการชำระของบิลนี้ไว้ ตรวจสอบบิล แล้วดึงกลับมาแก้ไขผ่านระบบ (ระบบแจ้งเตือนคุณไว้แล้ว)"
                        />
                    )}
                    <SlipCheckBanner slipCheck={paymentData?.slipCheck} />
                    {payStatus === 'reversed' && (
                        <Alert
                            type="warning"
                            showIcon
                            message="ยกเลิกการยืนยันการชำระแล้ว"
                            description={`${paymentData?.reversal?.reason || ''}${paymentData?.reversal?.at ? ` · ${dayjsLib(paymentData.reversal.at).format('DD/MM/YYYY HH:mm')}` : ''}${paymentData?.reversal?.amount != null ? ` · ย้อนยอด ${Number(paymentData.reversal.amount).toLocaleString('th-TH')} บาท` : ''}`}
                        />
                    )}

                    {canAdjustFee && (
                        <div className="pda-pay-row" style={{ background: C.warnBg, color: C.warnFg, borderRadius: 16, padding: '12px 16px', flexWrap: 'wrap', gap: 8 }}>
                            <span>
                                ค่าปรับชำระล่าช้า <strong>฿{feeNow.toLocaleString('th-TH')}</strong>
                                {billOf?.lateFeeOverride?.amount != null ? ` (แก้แล้ว${billOf.lateFeeOverride.reason ? ` · ${billOf.lateFeeOverride.reason}` : ''})` : ''}
                            </span>
                            <Button size="small" onClick={() => setFeeBill({ ...billOf, roomNumber: roomNo })}>
                                ลด / ยกเว้นค่าปรับ
                            </Button>
                        </div>
                    )}

                    {/* สรุปยอดค่าบริการ (จาก lineItems เดิม) */}
                    {lineItems.length > 0 && (
                        <div className="pda-stats">
                            {lineItems.map((li) => (
                                <div className="pda-stat" key={li.description}>
                                    <div className="pda-stat-label">{li.description}</div>
                                    <div className="pda-stat-val" style={{ color: colorMap[li.description] || C.ink }}>
                                        {li.amount?.toLocaleString()}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* กำลังรอตรวจ → งานหลักอยู่ก่อนแท็บ */}
                    {!isCompletedOrRejected && actionBlock}

                    {/* Tabs: ข้อมูลการชำระ / ประวัติการยืนยัน */}
                    <section className="pda-tabs-card">
                        <div className="pda-tabs" role="tablist">
                            <button type="button" role="tab" className="pda-tab" aria-selected={tab === 'info'} onClick={() => setTab('info')}>ข้อมูลการชำระ</button>
                            <button type="button" role="tab" className="pda-tab" aria-selected={tab === 'confirm'} onClick={() => setTab('confirm')}>ประวัติการยืนยัน</button>
                        </div>
                        <div className="pda-tab-body">
                            {tab === 'info' ? (
                                <div>
                                    <div className="pda-kv"><span>ชื่อผู้เช่า</span><span>{paymentData?.tenantInfo?.name || '-'}</span></div>
                                    <div className="pda-kv"><span>ค่าเช่าเดือน</span><span>{billMonthText(paymentData)}</span></div>
                                    <div className="pda-kv"><span>วันที่ชำระ</span><span>{paymentData?.paymentDate ? dayjsLib(paymentData.paymentDate).format('D MMM BBBB · HH:mm น.') : '-'}</span></div>
                                    <div className="pda-kv"><span>วิธีการชำระ</span><span>{paymentData?.paymentMethod || '-'}</span></div>
                                    <div className="pda-kv">
                                        <span>สถานะ</span>
                                        <span><Pill tone={tone}>{paymentStatusLabel[payStatus] || paymentData?.paymentStatus}</Pill></span>
                                    </div>
                                    {statusAt && (
                                        <div className="pda-kv"><span>{statusAt.label}</span><span>{dayjsLib(statusAt.at).format('D MMM BBBB · HH:mm น.')}</span></div>
                                    )}
                                    {sc?.transRef && (
                                        <div className="pda-kv"><span>อ้างอิงสลิป</span><span style={{ fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 12 }}>{sc.transRef}</span></div>
                                    )}
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                    {confirmedStatus ? (
                                        <div className="pda-pay-row">
                                            <span style={{ fontSize: 14 }}>
                                                ยืนยันโดย{' '}
                                                <b>{paymentData?.confirmedBy?.auto ? 'ระบบตรวจสลิปอัตโนมัติ' : (paymentData?.confirmedBy?.name || 'ไม่ทราบ (รายการเก่า)')}</b>
                                                {paymentData?.confirmedBy?.at ? ` · ${dayjsLib(paymentData.confirmedBy.at).format('DD/MM/YYYY HH:mm')}` : ''}
                                            </span>
                                            {canReverse && (
                                                <Button danger size="small" onClick={() => setReverseOpen(true)}>ยกเลิกการยืนยัน</Button>
                                            )}
                                        </div>
                                    ) : (
                                        <span className="pda-muted" style={{ fontSize: 13 }}>ยังไม่มีการยืนยันการชำระ</span>
                                    )}
                                    {paymentHistoryList.length > 0 && (
                                        <PaymentHistory paymentHistory={paymentHistoryList} />
                                    )}
                                </div>
                            )}
                        </div>
                    </section>

                    {/* ยืนยัน/ปฏิเสธไปแล้ว → รายการชำระอยู่หลังแท็บ */}
                    {isCompletedOrRejected && actionBlock}
                </div>

                <Modal
                    open={reverseOpen}
                    title="ยกเลิกการยืนยันการชำระ"
                    okText="ยกเลิกการยืนยัน"
                    cancelText="ไม่"
                    okButtonProps={{ danger: true, disabled: reverseReason.trim().length < 3, loading: reversing }}
                    onOk={doReverse}
                    onCancel={() => setReverseOpen(false)}
                    destroyOnClose
                >
                    <Space direction="vertical" style={{ width: '100%' }}>
                        <Text>ยอดที่ยืนยันไว้จะถูกหักออกจากบิล บิลกลับเป็น "ค้างชำระ" (ค่าปรับเดินต่อตามวันครบกำหนด) และแจ้งผู้เช่า รายการนี้จะถูกเก็บไว้เป็นประวัติ ไม่ถูกลบ</Text>
                        <Input.TextArea
                            rows={3}
                            maxLength={300}
                            value={reverseReason}
                            onChange={(e) => setReverseReason(e.target.value)}
                            placeholder="เหตุผล เช่น ยืนยันผิดคน / เงินไม่เข้าบัญชีจริง / สงสัยทุจริต"
                        />
                    </Space>
                </Modal>

                <LateFeeAdjustModal
                    bill={feeBill}
                    onClose={() => setFeeBill(null)}
                    onDone={() => queryClient.invalidateQueries({ queryKey: ['listpayment'] })}
                />

                <FlexiblePaymentModal
                    visible={modalVisible}
                    onCancel={() => setModalVisible(false)}
                    onConfirm={handleConfirm}
                    billData={{
                        id: 'bill-123',
                        billNumber: 'B-2024-001',
                        totalAmount: 5000,
                        paidAmount: 3000,
                        remainingAmount: 2000,
                        dueDate: '2024-02-15',
                        slipAmount: 1200,
                        paymentHistory: [
                            { id: 1, amount: 2000, method: 'transfer', date: '2024-01-15', reference: 'TXN001' },
                            { id: 2, amount: 1000, method: 'cash', date: '2024-01-20', reference: '' }
                        ]
                    }}
                    slipResult={shownResult?.error || shownResult?.validation?.ok === false ? null : shownResult}
                    paymentData={paymentData}
                />

                <FlexiblePaymentCancelModal
                    visible={modalVisibleCancel}
                    onCancel={() => setModalVisibleCancel(false)}
                    onConfirm={handleConfirm}
                    handleCanceledSlip={handleCanceledSlip}
                />
            </Drawer>
        </ConfigProvider>
    );
};

export default PaymentDrawerAdmin