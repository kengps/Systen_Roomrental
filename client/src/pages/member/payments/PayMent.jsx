import { BankOutlined, CheckCircleFilled, CheckOutlined, ClockCircleFilled, CloseCircleOutlined, CloseOutlined, CopyOutlined, DollarCircleOutlined, DownloadOutlined, FileDoneOutlined, FileTextOutlined, HomeOutlined, PrinterOutlined, RightOutlined, StopOutlined, ThunderboltOutlined, UploadOutlined, WalletOutlined, WarningFilled } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, ConfigProvider, Drawer, message, Modal, Segmented, Spin, Typography } from 'antd';
import ChangeTag from '../../../components/common/ChangeTag';
import { itemUsage, previousBill } from '../../../utilities/change';
import dayjs from 'dayjs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import FileUploadPreviewModal from '../../../components/form/FileUploadContext/FileUploadPreviewModal';
import { createPayments, listBillingTenant, listDataInformations } from '../../../service/api/tenants/informations.api';
import { useFileUploadContext } from '../../../service/context/FileUploadContext';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import PaymentHistory from '../components/paments/PaymentHistory';
import OnlinePayOption from './OnlinePayOption';
import { generateReceiptHtml } from '../components/Receipt/GenerateReceiptHtml';
import { downloadReceipt } from '../components/Receipt/DownloadReceipt';

const { Title, Text } = Typography;

// --- Helper Functions ---

const getThaiMonthName = (monthNumber) => {
    const months = [
        "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
        "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];
    return months[monthNumber - 1] || '';
};

const getStatusInfo = (status) => {
    switch (status) {
        case 'paid':
        case 'completed':
            return {
                text: 'ชำระเงินแล้ว',
                color: 'success',
                icon: <CheckCircleFilled />
            };
        case 'pending':
            return {
                text: 'รอการชำระ',
                color: 'warning',
                icon: <ClockCircleFilled />
            };
        case 'waiting':
            return {
                text: 'รอการตรวจสอบ',
                color: 'info',
                icon: <ClockCircleFilled />
            };
        case 'recalled':
            return { text: 'กำลังแก้ไขโดยเจ้าของหอ', color: 'info', icon: <ClockCircleFilled /> };
        case 'cancelled':
            return { text: 'ยกเลิกแล้ว', color: 'default', icon: <StopOutlined /> };
        case 'partial':
            return { text: 'ชำระบางส่วน', color: 'warning', icon: <DollarCircleOutlined /> };
        case 'overdue':
            return { text: 'เกินกำหนด', color: 'error', icon: <WarningFilled /> };
        case 'unpaid':
            return { text: 'รอการชำระ', color: 'warning', icon: <ClockCircleFilled /> };
        case 'outstanding':
            return {
                text: 'ค้างชำระ',
                color: 'error',
                icon: <DollarCircleOutlined />
            };
        case 'rejected':
            return {
                text: 'การชำระถูกปฏิเสธ',
                color: 'error',
                icon: <CloseCircleOutlined />
            };
        default:
            return {
                text: status,
                color: 'default',
                icon: <WarningFilled />
            };
    }
};

const formatCurrency = (amount) => {
    return new Intl.NumberFormat('th-TH', {
        style: 'currency',
        currency: 'THB',
        minimumFractionDigits: 0
    }).format(amount);
};

const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('th-TH', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
};

// วันที่แบบสั้นสำหรับ timeline เช่น "19 พ.ย."
const formatShortDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
};

// ค่าปรับคิดที่ server (bill.lateFee) จากวันครบกำหนดของบิลและเงื่อนไขที่ล็อกไว้ในบิล
// เดิมหน้าเว็บคิดเองจาก "วันนี้" เทียบรอบของเดือนปัจจุบัน → บิลเก่าไม่โดนปรับ และตัวเลขไม่ตรงกับ server
const lateFeeOf = (bill) => Math.max(0, Number(bill?.lateFee?.amount) || 0);

// รายการที่มีมิเตอร์ (ค่าน้ำ/ค่าไฟ) → แสดงเป็นการ์ดคู่ใน Bento grid
const hasMeter = (it) => it?.previousUnit !== undefined && it?.previousUnit !== null && it?.currentUnit !== undefined && it?.currentUnit !== null;

// ฟังก์ชันสำหรับพิมพ์ใบเสร็จ
const printReceipt = (bill, info) => {
    const printWindow = window.open('', '_blank');
    const receiptHtml = generateReceiptHtml(bill, {
        roomNumber: bill?.roomNumber || bill?.tenant?.room?.roomNumber || info?.room?.roomNumber,
        apartment: info?.apartment,
    });

    printWindow.document.write(receiptHtml);
    printWindow.document.close();
};

// ไอคอนหยดน้ำ (antd ไม่มีให้)
const DropIcon = () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2.7s6 6.1 6 10.6a6 6 0 0 1-12 0c0-4.5 6-10.6 6-10.6z" />
    </svg>
);

/* ------------------------------------------------------------------ */
/* Design tokens (ตาม STYLE_GUIDE.md)                                  */
/* ------------------------------------------------------------------ */
const PM = {
    ink: '#0F172A', raised: '#1E2A4A', page: '#F4F5F9', line: '#E6E8F0', muted: '#5B6478', muted2: '#A5B0C6',
    sunken: '#F7F8FC', primary: '#4F46E5', soft: '#EEF0FF', softLine: '#C7CCF5', softText: '#3730A3',
    okNum: '#15803D',
};
const PM_FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const PM_THEME = { token: { colorPrimary: PM.primary, borderRadius: 12, fontFamily: PM_FONT, controlHeight: 44 } };
const PM_CSS = `
.pm-wrap { width: 100%; display: flex; flex-direction: column; gap: 16px; font-family: ${PM_FONT}; color: ${PM.ink}; }
.pm-banner { background: ${PM.ink}; border-radius: 20px; padding: 24px 28px; display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; }
.pm-banner-icon { width: 52px; height: 52px; border-radius: 14px; background: ${PM.raised}; color: #A5B4FC; font-size: 24px; display: flex; align-items: center; justify-content: center; flex: none; }
.pm-banner-title { margin: 0; font-size: 26px; font-weight: 700; color: #fff; line-height: 1.3; }
.pm-banner-sub { margin: 4px 0 0; font-size: 14px; color: ${PM.muted2}; }
.pm-banner-stat { background: ${PM.raised}; border-radius: 16px; padding: 12px 16px; display: flex; flex-direction: column; }
.pm-list { display: flex; flex-direction: column; gap: 12px; }
.pm-bill { width: 100%; font: inherit; color: inherit; text-align: left; cursor: pointer; background: #fff; border: 1px solid ${PM.line};
  border-radius: 16px; padding: 16px 18px; display: flex; flex-direction: column; gap: 10px; transition: border-color .15s ease; }
.pm-bill:hover { border-color: ${PM.primary}; }
.pm-bill:focus-visible, .pm-wrap button:focus-visible, .pm-drawer button:focus-visible { outline: 3px solid ${PM.softLine}; outline-offset: 2px; }
.pm-bill-top, .pm-bill-bottom { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; }
.pm-bill-bottom { align-items: flex-end; }
.pm-card { background: #fff; border: 1px solid ${PM.line}; border-radius: 20px; padding: 20px; display: flex; flex-direction: column; gap: 12px; }
.pm-h { margin: 0; font-size: 16px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
.pm-dbody { padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.pm-soft-btn { background: ${PM.soft} !important; border-color: ${PM.softLine} !important; color: ${PM.softText} !important; }
.pm-fine { display: flex; justify-content: space-between; gap: 12px; align-items: center; background: #FFE4E9; color: #9F1239; border-radius: 12px; padding: 12px 14px; }
.pm-note { background: #E6EEFF; color: #1E40AF; border-radius: 12px; padding: 12px 14px; font-size: 14px; font-weight: 600; }
.pm-bank { border: 1px solid ${PM.line}; background: ${PM.sunken}; border-radius: 16px; padding: 14px; display: flex; align-items: center; gap: 12px; }
.pm-footer { display: flex; align-items: center; gap: 12px; }
.pm-drawer .ant-drawer-footer { background: ${PM.ink}; padding: 14px 16px; border-top: 0; }
.pm-drawer .ant-drawer-footer .ant-btn:disabled { background: ${PM.raised}; border-color: ${PM.raised}; color: ${PM.muted2}; }
.pm-pill { display: inline-flex; align-items: center; gap: 6px; border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600; white-space: nowrap; }

/* ---- Bill detail drawer: แบบที่ 2 (Top timeline + Bento grid) ---- */
.pd-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 14px 16px; background: ${PM.ink}; }
.pd-top-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
.pd-top-title { font-size: 18px; font-weight: 700; line-height: 1.3; color: #fff; }
.pd-top-sub { font-size: 13px; color: ${PM.muted2}; }
.pd-iconbtn { width: 40px; height: 40px; border-radius: 12px; border: 1px solid ${PM.raised}; background: ${PM.raised}; color: #C7D2FE; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex: none; }
.pd-chipbtn { height: 40px; padding: 0 14px; border-radius: 12px; border: 1px solid ${PM.raised}; background: ${PM.raised}; color: #C7D2FE; display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.pd-steps { background: #fff; border-top: 1px solid ${PM.line}; border-bottom: 1px solid ${PM.line}; padding: 14px 12px 12px; }
.pd-steps-row { position: relative; display: flex; justify-content: space-between; }
.pd-track { position: absolute; left: 40px; right: 40px; top: 12px; height: 2px; background: ${PM.line}; }
.pd-track-fill { height: 100%; background: #10B981; transition: width .3s ease; }
.pd-step { position: relative; z-index: 1; width: 80px; display: flex; flex-direction: column; align-items: center; text-align: center; }
.pd-dot { width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; background: #E2E8F0; color: #94A3B8; }
.pd-dot--done { background: #10B981; color: #fff; }
.pd-dot--wait { background: #FBBF24; color: ${PM.ink}; box-shadow: 0 0 0 4px #FEF3C7; }
.pd-dot--final { background: ${PM.primary}; color: #fff; }
.pd-step-name { margin-top: 4px; font-size: 12px; font-weight: 600; line-height: 1.3; }
.pd-step-sub { font-size: 11px; color: #94A3B8; line-height: 1.3; }
.pd-hero { background: ${PM.ink}; color: #fff; border-radius: 18px; padding: 16px; }
.pd-hero-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.pd-hero-label { font-size: 13px; color: ${PM.muted2}; }
.pd-hero-amt { font-size: 32px; font-weight: 700; line-height: 1.2; letter-spacing: -.5px; }
.pd-hero-side { font-size: 13px; color: ${PM.muted2}; text-align: right; }
.pd-bar { height: 6px; background: rgba(255,255,255,.12); border-radius: 999px; margin-top: 12px; overflow: hidden; }
.pd-bar > div { height: 100%; background: #34D399; border-radius: 999px; transition: width .3s ease; }
.pd-row { background: #fff; border: 1px solid ${PM.line}; border-radius: 16px; padding: 14px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.pd-row-main { display: flex; align-items: center; gap: 12px; min-width: 0; }
.pd-ico { width: 38px; height: 38px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 18px; flex: none; background: ${PM.soft}; color: ${PM.primary}; }
.pd-ico--amber { background: #FFF7E0; color: #D97706; }
.pd-ico--sky { background: #E8F6FF; color: #0284C7; }
.pd-name { font-size: 14px; font-weight: 700; }
.pd-sub { font-size: 12px; color: #64748B; margin-top: 2px; line-height: 1.5; }
.pd-amt { font-size: 15px; font-weight: 700; white-space: nowrap; }
.pd-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.pd-meter { background: #fff; border: 1px solid ${PM.line}; border-radius: 16px; padding: 14px; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.pd-meter-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.pd-meter-foot { margin-top: 8px; padding-top: 8px; border-top: 1px solid #EEF0F5; display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 12px; color: ${PM.muted}; }
.pd-chip { background: #F1F3F9; color: ${PM.ink}; border-radius: 6px; padding: 2px 8px; font-weight: 600; white-space: nowrap; }
.pd-tabs-card { background: #fff; border: 1px solid ${PM.line}; border-radius: 16px; overflow: hidden; }
.pd-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 4px; background: ${PM.sunken}; border-bottom: 1px solid #EEF0F5; }
.pd-tab { border: 0; background: transparent; font: inherit; font-size: 13px; font-weight: 600; color: ${PM.muted}; padding: 8px 4px; border-radius: 12px; cursor: pointer; }
.pd-tab[aria-selected="true"] { background: #fff; color: ${PM.primary}; box-shadow: 0 1px 2px rgba(15,23,42,.08); }
.pd-tab-body { padding: 12px 14px; }
.pd-scroll { max-height: 240px; overflow-y: auto; }
.pd-kv { display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 13px; padding: 6px 0; }
.pd-kv > span:first-child { color: ${PM.muted}; }
.pd-kv > span:last-child { font-weight: 600; text-align: right; }
@media (max-width: 640px) { .pm-banner { padding: 20px; } .pm-banner-title { font-size: 22px; } .pm-banner-stat { width: 100%; } }
`;

// สีป้ายสถานะ (มีข้อความกำกับเสมอ ไม่พึ่งสีอย่างเดียว)
const PILL_COLORS = {
    success: { bg: '#DCFCE7', fg: '#166534' },
    warning: { bg: '#FEF1DC', fg: '#92400E' },
    info: { bg: '#E6EEFF', fg: '#1E40AF' },
    error: { bg: '#FFE4E9', fg: '#9F1239' },
    default: { bg: '#F1F3F9', fg: '#5B6478' },
};
// สีป้ายสถานะบนพื้นเข้ม (การ์ดยอดสุทธิ)
const HERO_PILL_COLORS = {
    success: { bg: 'rgba(16,185,129,.2)', fg: '#6EE7B7' },
    warning: { bg: 'rgba(245,158,11,.2)', fg: '#FCD34D' },
    info: { bg: 'rgba(96,165,250,.2)', fg: '#93C5FD' },
    error: { bg: 'rgba(251,113,133,.2)', fg: '#FDA4AF' },
    default: { bg: 'rgba(203,213,225,.18)', fg: '#CBD5E1' },
};
const StatusPill = ({ info }) => {
    const c = PILL_COLORS[info.color] || PILL_COLORS.default;
    return <span className="pm-pill" style={{ background: c.bg, color: c.fg }}>{info.icon}{info.text}</span>;
};

// --- Main Component ---
export const PayMent = () => {
    const [open, setOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [selectedBill, setSelectedBill] = useState(null);
    const [drawerTab, setDrawerTab] = useState('history'); // 'history' | 'info'

    const [fileList, setFileList] = useState([]);

    const { previewUrl, setPreviewUrl } = useFileUploadContext();
    const { user } = persistMiddleware();
    const previousPathRef = useRef(null);

    const accountId = user?.userPayLoad?.user?.id
    const navigate = useNavigate();
    const location = useLocation();

    const match = matchPath("/member/listbills/bills/:billId", location.pathname);
    const billId = match?.params?.billId;

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['listBilling', accountId],
        queryFn: () => listBillingTenant(accountId),
        select: (data) => data.data.result,
    });

    // บัญชีธนาคารของหอ (แสดงในขั้น "โอนเข้าบัญชี") — query key เดียวกับหน้าข้อมูลหอพัก
    const { data: infoData } = useQuery({
        queryKey: ['listInformations'],
        queryFn: () => listDataInformations(accountId),
        enabled: !!accountId,
    });
    const [filter, setFilter] = useState('all');


    const findBillById = (billId, bills) => {
        return bills.find(bill =>
            bill.billId === billId ||
            bill._id === billId ||
            bill.billNumber === billId
        );
    };

    useEffect(() => {
        if (billId && data && data.length > 0) {
            const foundBill = findBillById(billId, data);

            if (foundBill) {
                setSelectedBill(foundBill);
                setOpen(true);
            } else {
                console.warn(`Bill with ID ${billId} not found`);
                navigate(location.pathname, { replace: true });
            }
        } else if (!billId) {
            setSelectedBill(null);
            setOpen(false);
        }
    }, [billId, data, navigate]);

    useEffect(() => {
        previousPathRef.prev = location.pathname;
    }, []);

    // เปิดบิลใหม่ → กลับไปแท็บ "ประวัติการชำระ" เสมอ
    useEffect(() => {
        setDrawerTab('history');
    }, [selectedBill?._id]);

    // 🔥 MOVE useMemo TO TOP LEVEL - ALWAYS CALLED
    const fineAmount = useMemo(() => lateFeeOf(selectedBill), [selectedBill]);

    // Loading และ Error states
    if (isLoading) {
        return <div style={{ display: 'flex', justifyContent: 'center', margin: '50px' }}><Spin size="large" /></div>;
    }

    if (isError) {
        return <Alert message="เกิดข้อผิดพลาดในการโหลดข้อมูล" description={error.message} type="error" showIcon />;
    }

    if (!data || data.length === 0) {
        return (
            <div style={{ maxWidth: '800px', margin: '24px auto', textAlign: 'center' }}>
                <Card>
                    <FileTextOutlined style={{ fontSize: '24px', color: '#8c8c8c' }} />
                    <Title level={5} style={{ marginTop: '16px' }}>ไม่พบรายการบิล</Title>
                    <Text type="secondary">ยังไม่มีบิลค่าเช่าสำหรับคุณในขณะนี้</Text>
                </Card>
            </div>
        )
    }

    // ยอดรวม = ค่าบริการ + ค่าปรับ (fineAmount มาจาก server แล้ว ห้ามบวก penaltyAmount ซ้ำ)
    const totalWithFine = (Number(selectedBill?.totalAmount) || 0) + fineAmount;

    const onClose = () => {
        setOpen(false);
        setSelectedBill(null);
        navigate('/member/listbills/bills')
    };

    const showDrawer = (bill) => {
        navigate(`${location.pathname}/${bill.billId || bill._id}`);
        setSelectedBill(bill);
        setOpen(true);
    };

    // ฟังก์ชันจัดการการชำระ
    const handleBillClick = async (billId) => {
        const payload = {
            paymentId: `PAY-${Date.now()}`,
            receiptCode: `REC-${dayjs().format("YYYYMMDDHHmmss")}`,
            bill: selectedBill._id,
            tenant: selectedBill.tenant,
            paymentDate: new Date().toISOString(),
            amount: selectedBill?.totalAmount,
            penaltyAmount: fineAmount,
            totalAmount: totalWithFine,
            paymentMethod: "transfer",
            paymentStatus: "waiting",
            description: `ชำระบิลเดือน ${getThaiMonthName(selectedBill.billingPeriod.month)}/${selectedBill.billingPeriod.year}`,
            paidItems: selectedBill.items.map((item) => ({
                itemId: item.itemId,
                categoryName: item.categoryName,
                paidAmount: item.amount
            })),
            attachments: previewUrl,
            createdBy: user?.userPayLoad?.user?.id
        };



        // ถ้าหอเปิดตรวจสลิปอัตโนมัติ server จะตรวจกับธนาคารก่อนตอบ (อาจใช้เวลาหลายวินาที)
        setSubmitting(true);
        let res;
        try {
            res = await createPayments(payload)
        } catch (err) {
            message.error(err?.response?.data?.message || 'ส่งการชำระเงินไม่สำเร็จ ลองใหม่อีกครั้ง');
            return;
        } finally {
            setSubmitting(false);
        }

        if (res.data.status === 201) {
            const check = res.data.slipCheck;
            if (check?.status === 'passed') {
                Modal.success({
                    title: 'ชำระเงินสำเร็จ',
                    content: 'ตรวจสลิปกับธนาคารแล้ว ยอดและบัญชีถูกต้อง บิลนี้ชำระเรียบร้อย',
                    okText: 'ตกลง',
                });
            } else if (check?.status === 'review') {
                Modal.info({
                    title: 'ส่งสลิปแล้ว รอเจ้าของหอตรวจสอบ',
                    content: (
                        <div>
                            <p style={{ margin: '0 0 6px' }}>ระบบตรวจอัตโนมัติไม่ผ่าน เจ้าของหอจะตรวจสลิปให้อีกครั้ง</p>
                            <ul style={{ margin: 0, paddingLeft: 20 }}>
                                {(check.reasons || []).map((r) => <li key={r}>{r}</li>)}
                            </ul>
                        </div>
                    ),
                    okText: 'ตกลง',
                });
            } else {
                message.success('ส่งการชำระเงินเรียบร้อยแล้ว รอเจ้าของหอตรวจสอบ');
            }
            setOpen(false);
            refetch()
        } else {
            message.error(res.data?.message || 'ส่งการชำระเงินไม่สำเร็จ');
        }
    };

    // เทียบกับบิลเดือนก่อน: หน่วยน้ำ/ไฟ และยอดรวม
    const prevBill = selectedBill ? previousBill(selectedBill, data || []) : null;
    const prevUsageOf = (it) => {
        if (!prevBill) return null;
        const p = (prevBill.items || []).find((x) => x.categoryName === it.categoryName);
        return itemUsage(p);
    };
    const usageChange = (it) => {
        const cur = itemUsage(it);
        const prev = prevUsageOf(it);
        if (cur === null || prev === null) return null;
        return <ChangeTag cur={cur} prev={prev} unit="หน่วย" label="ใช้เดือนก่อน" />;
    };
    // คำอธิบายใต้ชื่อรายการที่ไม่มีมิเตอร์ (ค่าเช่า ฯลฯ)
    const itemSubText = (it) => {
        const qty = Number(it.quantity);
        const price = Number(it.unitPrice);
        const desc = it.description && it.description !== it.categoryName ? it.description : '';
        const calc = qty > 1 && Number.isFinite(price) ? `${qty.toLocaleString('th-TH')} × ${formatCurrency(price)}` : '';
        return [desc, calc].filter(Boolean).join(' · ');
    };
    // คำอธิบายใต้ชื่อรายการมิเตอร์ เช่น "2 หน่วย × 7 บาท"
    const meterSubText = (it) => {
        const used = Number(it.currentUnit) - Number(it.previousUnit);
        const price = Number(it.unitPrice);
        return `${used.toLocaleString('th-TH')} หน่วย${Number.isFinite(price) && price ? ` × ${price.toLocaleString('th-TH')} บาท` : ''}`;
    };
    // ไอคอนตามชนิดรายการ
    const iconOf = (it) => {
        const n = String(it?.categoryName || '');
        if (/ไฟ/.test(n)) return { node: <ThunderboltOutlined />, cls: 'pd-ico--amber' };
        if (/น้ำ/.test(n)) return { node: <DropIcon />, cls: 'pd-ico--sky' };
        if (/เช่า/.test(n)) return { node: <HomeOutlined />, cls: '' };
        return { node: <FileTextOutlined />, cls: '' };
    };

    const paymentDueDate = selectedBill?.apartment?.billingSettings?.paymentDueDate

    const UNPAID = ['pending', 'waiting', 'outstanding', 'rejected', 'partial', 'overdue', 'unpaid'];
    // บิลที่เจ้าของดึงกลับไปแก้ไข: ไม่แสดงยอด/รายการ และจ่ายไม่ได้จนกว่าจะส่งฉบับใหม่
    const isRecalled = (b) => String(b?.status || '').trim() === 'recalled';
    const CAN_PAY = ['pending', 'outstanding', 'rejected', 'partial', 'overdue', 'unpaid'];
    const st = String(selectedBill?.status || '').trim();
    const isPaid = ['paid', 'completed'].includes(st);
    const remaining = selectedBill ? (selectedBill.totalAmount + fineAmount) - selectedBill.paidAmount : 0;

    const outstandingAll = data
        .filter((b) => CAN_PAY.includes(String(b.status || '').trim()))
        .reduce((s, b) => s + (Number(b.totalAmount) || 0) + lateFeeOf(b) - (Number(b.paidAmount) || 0), 0);

    const shownBills = data.filter((b) => {
        const s = String(b.status || '').trim();
        if (filter === 'open') return UNPAID.includes(s) || s === 'recalled';
        if (filter === 'paid') return ['paid', 'completed'].includes(s);
        return true;
    });

    const banks = infoData?.data?.informations?.bank || [];

    // ---- ข้อมูลสำหรับ drawer แบบที่ 2 ----
    const items = selectedBill?.items || [];
    const meterItems = items.filter(hasMeter);
    const otherItems = items.filter((it) => !hasMeter(it));
    const paidNow = Number(selectedBill?.paidAmount) || 0;
    const progressPct = totalWithFine > 0 ? Math.min(100, Math.max(0, (paidNow / totalWithFine) * 100)) : 0;
    const dueDay = selectedBill?.dueDate ? dayjs(selectedBill.dueDate) : null;
    const duePassed = !!dueDay && dayjs().isAfter(dueDay, 'day');
    const statusInfo = getStatusInfo(st);
    const heroPill = HERO_PILL_COLORS[statusInfo.color] || HERO_PILL_COLORS.default;
    const historyList = selectedBill?.paymentHistory || [];
    const overpaid = isPaid ? paidNow - totalWithFine : 0;

    const step3 = isPaid
        ? { cls: 'pd-dot--done', node: <CheckOutlined />, name: 'ชำระแล้ว', sub: 'ครบถ้วน' }
        : { cls: 'pd-dot--wait', node: '3', name: st === 'waiting' ? 'รอตรวจสอบ' : 'รอชำระ', sub: formatCurrency(Math.max(0, remaining)) };
    const trackPct = isPaid ? 1 : duePassed ? 0.66 : 0.35;

    const payFooter = selectedBill && CAN_PAY.includes(st) && selectedBill?.totalAmount > 0;
    const paidFooter = selectedBill && isPaid;

    return (
        <ConfigProvider theme={PM_THEME}>
            <style>{PM_CSS}</style>
            <div className="pm-wrap">
                {/* Heading */}
                <div className="pm-banner">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                        <span className="pm-banner-icon"><WalletOutlined /></span>
                        <div style={{ minWidth: 0 }}>
                            <h1 className="pm-banner-title">ชำระค่าเช่า</h1>
                            <p className="pm-banner-sub">เลือกบิลเพื่อดูรายละเอียดและแนบสลิปการโอน</p>
                        </div>
                    </div>
                    <div className="pm-banner-stat">
                        <span style={{ fontSize: 13, color: PM.muted2 }}>ยอดค้างชำระทั้งหมด</span>
                        <span style={{ fontSize: 24, fontWeight: 700, color: '#fff' }}>{formatCurrency(Math.max(0, outstandingAll))}</span>
                    </div>
                </div>

                <Segmented
                    block
                    value={filter}
                    onChange={setFilter}
                    options={[
                        { label: 'ทั้งหมด', value: 'all' },
                        { label: 'ค้างชำระ', value: 'open' },
                        { label: 'ชำระแล้ว', value: 'paid' },
                    ]}
                    style={{ maxWidth: 420 }}
                />

                {shownBills.length === 0 ? (
                    <div className="pm-card" style={{ textAlign: 'center', color: PM.muted }}>ไม่มีบิลในหมวดนี้</div>
                ) : (
                    <div className="pm-list">
                        {shownBills.map((bill) => {
                            const s = getStatusInfo(String(bill.status || '').trim());
                            const monthName = getThaiMonthName(bill.billingPeriod.month);
                            const total = (Number(bill.totalAmount) || 0) + lateFeeOf(bill);
                            return (
                                <button key={bill._id} type="button" className="pm-bill" onClick={() => showDrawer(bill)}>
                                    <span className="pm-bill-top">
                                        <span style={{ fontSize: 16, fontWeight: 700 }}>{monthName} {bill.billingPeriod.year}</span>
                                        <StatusPill info={s} />
                                    </span>
                                    <span className="pm-bill-bottom">
                                        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 13, color: PM.muted, textAlign: 'left' }}>
                                            <span>เลขที่ {bill.billNumber || '-'}</span>
                                            <span>ครบกำหนด {bill.dueDate ? formatDate(bill.dueDate) : '-'}</span>
                                        </span>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            {isRecalled(bill) ? (
                                                <span style={{ fontSize: 14, fontWeight: 600, color: '#1E40AF' }}>รอบิลฉบับใหม่</span>
                                            ) : (
                                                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                                                    <span style={{ fontSize: 20, fontWeight: 700 }}>{formatCurrency(total)}</span>
                                                    {Number(bill.revision) > 1 && <span style={{ fontSize: 12, color: '#1E40AF', fontWeight: 600 }}>ฉบับแก้ไข</span>}
                                                </span>
                                            )}
                                            <RightOutlined style={{ color: PM.muted }} />
                                        </span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            <Drawer
                rootClassName="pm-drawer"
                placement="right"
                width="min(600px, 100vw)"
                open={!!billId && !!selectedBill}
                onClose={onClose}
                closable={false}
                styles={{
                    header: { display: 'none' },
                    body: { padding: 0, background: PM.page },
                    footer: paidFooter ? { background: '#fff', borderTop: `1px solid ${PM.line}` } : undefined,
                }}
                footer={payFooter ? (
                    <div className="pm-footer">
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                            <span style={{ fontSize: 12, color: PM.muted2 }}>ยอดที่ต้องโอน</span>
                            <span style={{ fontSize: 20, fontWeight: 700, color: '#fff' }}>{formatCurrency(remaining)}</span>
                            {!previewUrl && <span style={{ fontSize: 12, color: PM.muted2 }}>แนบสลิปก่อนกดยืนยัน</span>}
                        </div>
                        <Button
                            type="primary"
                            size="large"
                            onClick={() => handleBillClick(selectedBill)}
                            disabled={!previewUrl}
                            loading={submitting}
                            style={{ fontWeight: 600, minWidth: 140 }}
                        >
                            ยืนยันการชำระ
                        </Button>
                    </div>
                ) : paidFooter ? (
                    <div className="pm-footer">
                        <Button
                            size="large"
                            aria-label="ดาวน์โหลดใบเสร็จ"
                            icon={<DownloadOutlined />}
                            onClick={() => downloadReceipt(selectedBill)}
                            style={{ width: 48, flex: 'none' }}
                        />
                        <Button
                            type="primary"
                            block
                            size="large"
                            icon={<PrinterOutlined />}
                            onClick={() => printReceipt(selectedBill, infoData?.data?.informations)}
                            style={{ fontWeight: 600 }}
                        >
                            พิมพ์ใบเสร็จ
                        </Button>
                    </div>
                ) : null}
            >
                {selectedBill ? (
                    <div>
                        {/* Top bar */}
                        <div className="pd-top">
                            <div className="pd-top-left">
                                <button type="button" className="pd-iconbtn" aria-label="ปิด" onClick={onClose}><CloseOutlined /></button>
                                <div style={{ minWidth: 0 }}>
                                    <div className="pd-top-title">
                                        บิลเดือน {getThaiMonthName(selectedBill?.billingPeriod?.month)} {selectedBill?.billingPeriod?.year}
                                    </div>
                                    <div className="pd-top-sub">เลขที่บิล {selectedBill.billNumber || '-'}</div>
                                </div>
                            </div>
                            {isPaid && (
                                <button type="button" className="pd-chipbtn" onClick={() => printReceipt(selectedBill, infoData?.data?.informations)}>
                                    <PrinterOutlined />ใบเสร็จ
                                </button>
                            )}
                        </div>

                        {/* Horizontal timeline */}
                        {!isRecalled(selectedBill) && (
                            <div className="pd-steps">
                                <div className="pd-steps-row">
                                    <div className="pd-track">
                                        <div className="pd-track-fill" style={{ width: `${trackPct * 100}%` }} />
                                    </div>
                                    <div className="pd-step">
                                        <span className="pd-dot pd-dot--done"><CheckOutlined /></span>
                                        <span className="pd-step-name">ออกบิล</span>
                                        <span className="pd-step-sub">{formatShortDate(selectedBill?.billDate)}</span>
                                    </div>
                                    <div className="pd-step">
                                        <span className={`pd-dot ${isPaid || duePassed ? 'pd-dot--done' : ''}`}>{isPaid || duePassed ? <CheckOutlined /> : '2'}</span>
                                        <span className="pd-step-name">กำหนดชำระ</span>
                                        <span className="pd-step-sub">{formatShortDate(selectedBill?.dueDate)}</span>
                                    </div>
                                    <div className="pd-step">
                                        <span className={`pd-dot ${step3.cls}`}>{step3.node}</span>
                                        <span className="pd-step-name" style={!isPaid ? { color: '#B45309' } : undefined}>{step3.name}</span>
                                        <span className="pd-step-sub">{step3.sub}</span>
                                    </div>
                                    <div className="pd-step">
                                        <span className={`pd-dot ${isPaid ? 'pd-dot--final' : ''}`}>{isPaid ? <FileDoneOutlined /> : '4'}</span>
                                        <span className="pd-step-name" style={isPaid ? { color: PM.primary } : { color: '#94A3B8' }}>ใบเสร็จ</span>
                                        <span className="pd-step-sub">{isPaid ? 'พร้อมใช้' : '-'}</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="pm-dbody">
                            {isRecalled(selectedBill) && (
                                <section className="pm-card">
                                    <div className="pm-note">เจ้าของหอดึงบิลนี้กลับเพื่อแก้ไข</div>
                                    <span style={{ fontSize: 14, color: PM.muted, lineHeight: 1.6 }}>
                                        ยังไม่ต้องชำระตอนนี้ คุณจะได้รับแจ้งเตือนเมื่อเจ้าของหอส่งบิลฉบับใหม่
                                        {selectedBill?.recall?.reason ? ` · เหตุผล: ${selectedBill.recall.reason}` : ''}
                                    </span>
                                </section>
                            )}
                            {st === 'cancelled' && (
                                <section className="pm-card">
                                    <div className="pm-note">บิลนี้ถูกยกเลิกแล้ว ไม่ต้องชำระ</div>
                                    <span style={{ fontSize: 14, color: PM.muted, lineHeight: 1.6 }}>
                                        {selectedBill?.cancel?.at ? `ยกเลิกเมื่อ ${formatDate(selectedBill.cancel.at)}` : ''}
                                        {selectedBill?.cancel?.reason ? ` · เหตุผล: ${selectedBill.cancel.reason}` : ''}
                                    </span>
                                </section>
                            )}
                            {!isRecalled(selectedBill) && Number(selectedBill?.revision) > 1 && (
                                <div className="pm-note">
                                    บิลฉบับแก้ไข{selectedBill?.resentAt ? ` (ส่งเมื่อ ${formatDate(selectedBill.resentAt)})` : ''}
                                    {selectedBill?.notes ? ` · ${selectedBill.notes}` : ''}
                                </div>
                            )}

                            {!isRecalled(selectedBill) && (
                                <>
                                    {/* Hero: ยอดสุทธิ */}
                                    <section className="pd-hero">
                                        <div className="pd-hero-row">
                                            <span className="pd-hero-label">ยอดชำระสุทธิประจำเดือน</span>
                                            <span className="pm-pill" style={{ background: heroPill.bg, color: heroPill.fg }}>● {statusInfo.text}</span>
                                        </div>
                                        <div className="pd-hero-row" style={{ alignItems: 'baseline', marginTop: 6 }}>
                                            <span className="pd-hero-amt">{formatCurrency(totalWithFine)}</span>
                                            <span className="pd-hero-side">
                                                {isPaid || remaining <= 0 ? 'ชำระแล้ว ' : 'ค้างชำระ '}
                                                <strong style={{ color: isPaid || remaining <= 0 ? '#34D399' : '#FCD34D', fontWeight: 600 }}>
                                                    {formatCurrency(isPaid || remaining <= 0 ? paidNow : remaining)}
                                                </strong>
                                            </span>
                                        </div>
                                        <div className="pd-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressPct)} aria-label="สัดส่วนที่ชำระแล้ว">
                                            <div style={{ width: `${progressPct}%` }} />
                                        </div>
                                    </section>

                                    {/* Bento: รายการทั่วไป (ค่าเช่า ฯลฯ) */}
                                    {otherItems.map((it, i) => {
                                        const ic = iconOf(it);
                                        const sub = itemSubText(it);
                                        const neg = Number(it.amount) < 0;
                                        return (
                                            <div className="pd-row" key={it._id || it.itemId || `o${i}`}>
                                                <div className="pd-row-main">
                                                    <span className={`pd-ico ${ic.cls}`}>{ic.node}</span>
                                                    <div style={{ minWidth: 0 }}>
                                                        <div className="pd-name">{it.categoryName}</div>
                                                        {sub && <div className="pd-sub">{sub}</div>}
                                                    </div>
                                                </div>
                                                <div className="pd-amt" style={neg ? { color: PM.okNum } : undefined}>{formatCurrency(it.amount)}</div>
                                            </div>
                                        );
                                    })}

                                    {/* Bento: การ์ดมิเตอร์ (ค่าน้ำ/ค่าไฟ) 2 คอลัมน์ */}
                                    {meterItems.length > 0 && (
                                        <div className="pd-grid">
                                            {meterItems.map((it, i) => {
                                                const ic = iconOf(it);
                                                const neg = Number(it.amount) < 0;
                                                return (
                                                    <div className="pd-meter" key={it._id || it.itemId || `m${i}`}>
                                                        <div className="pd-meter-top">
                                                            <span className={`pd-ico ${ic.cls}`} style={{ width: 32, height: 32, fontSize: 16, borderRadius: 10 }}>{ic.node}</span>
                                                            <span className="pd-amt" style={neg ? { color: PM.okNum } : undefined}>{formatCurrency(it.amount)}</span>
                                                        </div>
                                                        <div className="pd-name">{it.categoryName}</div>
                                                        <div className="pd-sub">{meterSubText(it)}</div>
                                                        {usageChange(it) && <div style={{ marginTop: 4 }}>{usageChange(it)}</div>}
                                                        <div className="pd-meter-foot">
                                                            <span>มิเตอร์</span>
                                                            <span className="pd-chip">{Number(it.previousUnit).toLocaleString('th-TH')} → {Number(it.currentUnit).toLocaleString('th-TH')}</span>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {fineAmount === 0 && selectedBill?.lateFee?.overridden && !['paid', 'cancelled'].includes(st) && (
                                        <div className="pm-note">
                                            เจ้าของหอยกเว้นค่าปรับให้แล้ว{selectedBill.lateFee.overrideReason ? ` · ${selectedBill.lateFee.overrideReason}` : ''}
                                        </div>
                                    )}
                                    {fineAmount > 0 && !['paid', 'outstanding', 'waiting'].includes(st) && (
                                        <div className="pm-fine">
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                <strong>ค่าปรับชำระล่าช้า</strong>
                                                <span style={{ fontSize: 12 }}>
                                                    {selectedBill?.lateFee?.overridden
                                                        ? `เจ้าของหอปรับค่าปรับให้แล้ว (เดิม ${formatCurrency(selectedBill.lateFee.original || 0)})${selectedBill.lateFee.overrideReason ? ` · ${selectedBill.lateFee.overrideReason}` : ''}`
                                                        : `เลยวันครบกำหนด ${selectedBill?.lateFee?.daysLate || 0} วัน × ${formatCurrency(selectedBill?.lateFee?.perDay || 0)} ต่อวัน${selectedBill?.lateFee?.capped ? ` (ไม่เกิน ${formatCurrency(selectedBill.lateFee.cap)})` : ''}`}
                                                </span>
                                            </div>
                                            <strong style={{ whiteSpace: 'nowrap' }}>{formatCurrency(fineAmount)}</strong>
                                        </div>
                                    )}
                                    {st === 'waiting' && (
                                        <div className="pm-note">ส่งสลิปแล้ว กำลังรอผู้ดูแลตรวจสอบ</div>
                                    )}
                                </>
                            )}

                            {/* Bank accounts + slip upload (เฉพาะบิลที่ต้องชำระ) */}
                            {CAN_PAY.includes(st) && (
                                <>
                                    <OnlinePayOption billId={selectedBill?._id} />
                                    <section className="pm-card">
                                        <h3 className="pm-h"><BankOutlined /> 1. โอนเข้าบัญชี</h3>
                                        {banks.length === 0 ? (
                                            <span style={{ color: PM.muted, fontSize: 14 }}>ยังไม่มีข้อมูลบัญชี กรุณาติดต่อผู้ดูแลหอพัก</span>
                                        ) : banks.map((b) => (
                                            <div key={b._id} className="pm-bank">
                                                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                                                    <span style={{ fontSize: 13, color: PM.muted }}>{String(b.bankKey || '').toUpperCase()}</span>
                                                    <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: .5 }}>{b.accountNumber}</span>
                                                    <span style={{ fontSize: 13, color: PM.muted }}>{b.accountName}</span>
                                                </div>
                                                <Button
                                                    aria-label="คัดลอกเลขบัญชี"
                                                    icon={<CopyOutlined />}
                                                    onClick={() => navigator.clipboard.writeText(String(b.accountNumber || '')).then(() => message.success('คัดลอกเลขบัญชีแล้ว'))}
                                                    className="pm-soft-btn"
                                                    style={{ width: 44, height: 44 }}
                                                />
                                            </div>
                                        ))}
                                    </section>

                                    <section className="pm-card">
                                        <h3 className="pm-h"><UploadOutlined /> 2. แนบสลิปการโอน</h3>
                                        <FileUploadPreviewModal
                                            display={!!previewUrl}
                                            isPreview={false}
                                            onCleared={() => setPreviewUrl(undefined)}
                                            fileList={fileList}
                                            setFileList={setFileList}
                                        />
                                        <span style={{ fontSize: 13, color: PM.muted }}>รูปภาพหรือ PDF ไม่เกิน 10 MB</span>
                                    </section>
                                </>
                            )}

                            {/* Tabs: ประวัติการชำระ / ข้อมูลรอบบิล */}
                            <section className="pd-tabs-card">
                                <div className="pd-tabs" role="tablist">
                                    <button type="button" role="tab" className="pd-tab" aria-selected={drawerTab === 'history'} onClick={() => setDrawerTab('history')}>
                                        ประวัติการชำระ ({historyList.length})
                                    </button>
                                    <button type="button" role="tab" className="pd-tab" aria-selected={drawerTab === 'info'} onClick={() => setDrawerTab('info')}>
                                        ข้อมูลรอบบิล
                                    </button>
                                </div>
                                <div className="pd-tab-body">
                                    {drawerTab === 'history' ? (
                                        historyList.length > 0 ? (
                                            <div className="pd-scroll">
                                                <PaymentHistory paymentHistory={historyList} />
                                            </div>
                                        ) : (
                                            <div style={{ textAlign: 'center', color: PM.muted, fontSize: 13, padding: '8px 0' }}>ยังไม่มีประวัติการชำระ</div>
                                        )
                                    ) : (
                                        <div>
                                            <div className="pd-kv"><span>เลขที่บิล</span><span>{selectedBill.billNumber || '-'}</span></div>
                                            <div className="pd-kv"><span>วันที่ออกบิล</span><span>{selectedBill?.billDate ? formatDate(selectedBill.billDate) : '-'}</span></div>
                                            <div className="pd-kv"><span>ครบกำหนดชำระ</span><span>{selectedBill?.dueDate ? formatDate(selectedBill.dueDate) : '-'}</span></div>
                                            {!isRecalled(selectedBill) && (
                                                <>
                                                    <div className="pd-kv"><span>รวมทั้งหมด</span><span>{formatCurrency(totalWithFine)}</span></div>
                                                    {prevBill && (
                                                        <div className="pd-kv">
                                                            <span>เทียบบิลเดือนก่อน ({formatCurrency(prevBill.totalAmount)})</span>
                                                            <ChangeTag cur={Number(selectedBill.totalAmount) || 0} prev={Number(prevBill.totalAmount) || 0} unit="บาท" label="บิลเดือนก่อน" />
                                                        </div>
                                                    )}
                                                    <div className="pd-kv"><span>ชำระมาแล้ว</span><span style={{ color: PM.okNum }}>{formatCurrency(selectedBill.paidAmount)}</span></div>
                                                    {overpaid > 0 && (
                                                        <div className="pd-kv"><span>ชำระเกิน</span><span style={{ color: PM.okNum }}>{formatCurrency(overpaid)}</span></div>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </section>
                        </div>
                    </div>
                ) : (
                    <div style={{ display: 'flex', justifyContent: 'center', margin: '50px' }}>
                        <Spin size="large" />
                    </div>
                )}
            </Drawer>
        </ConfigProvider>
    );
};
// React.lazy ใน routes.js ต้องการ default export (เดิมไม่มี ทำให้หน้าชำระค่าเช่าเป็นหน้าขาว)
export default PayMent;