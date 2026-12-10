import { BankOutlined, CheckCircleFilled, ClockCircleFilled, CloseCircleOutlined, CloseOutlined, CopyOutlined, DollarCircleOutlined, DownloadOutlined, FileTextOutlined, PrinterOutlined, RightOutlined, StopOutlined, UploadOutlined, WalletOutlined, WarningFilled } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Col, ConfigProvider, Divider, Drawer, Flex, Grid, Image, message, Modal, Row, Segmented, Space, Spin, Table, Tag, Typography } from 'antd';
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

// ค่าปรับคิดที่ server (bill.lateFee) จากวันครบกำหนดของบิลและเงื่อนไขที่ล็อกไว้ในบิล
// เดิมหน้าเว็บคิดเองจาก "วันนี้" เทียบรอบของเดือนปัจจุบัน → บิลเก่าไม่โดนปรับ และตัวเลขไม่ตรงกับ server
const lateFeeOf = (bill) => Math.max(0, Number(bill?.lateFee?.amount) || 0);

// ฟังก์ชันสำหรับพิมพ์ใบเสร็จ
const printReceipt = (bill) => {
    const printWindow = window.open('', '_blank');
    const receiptHtml = generateReceiptHtml(bill);
    
    printWindow.document.write(receiptHtml);
    printWindow.document.close();
};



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
.pm-bill:focus-visible, .pm-wrap button:focus-visible { outline: 3px solid ${PM.softLine}; outline-offset: 2px; }
.pm-bill-top, .pm-bill-bottom { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; }
.pm-bill-bottom { align-items: flex-end; }
.pm-card { background: #fff; border: 1px solid ${PM.line}; border-radius: 20px; padding: 20px; display: flex; flex-direction: column; gap: 12px; }
.pm-h { margin: 0; font-size: 16px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
.pm-items { display: flex; flex-direction: column; }
.pm-item { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 12px 0; border-bottom: 1px solid #EEF0F5; }
.pm-item:last-child { border-bottom: 0; }
.pm-item-name { font-weight: 600; font-size: 15px; }
.pm-item-sub { font-size: 13px; color: #64748B; margin-top: 2px; line-height: 1.5; }
.pm-item-amt { font-weight: 700; font-size: 15px; white-space: nowrap; }
.pm-dhead { background: ${PM.ink}; padding: 16px 20px 20px; display: flex; flex-direction: column; gap: 14px; }
.pm-dates { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.pm-date { background: ${PM.raised}; border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; }
.pm-date span { font-size: 12px; color: ${PM.muted2}; } .pm-date strong { font-size: 14px; color: #fff; font-weight: 600; }
.pm-dbody { padding: 16px; display: flex; flex-direction: column; gap: 16px; }
.pm-dark-btn { background: ${PM.raised} !important; border-color: ${PM.raised} !important; color: #C7D2FE !important; }
.pm-soft-btn { background: ${PM.soft} !important; border-color: ${PM.softLine} !important; color: ${PM.softText} !important; }
.pm-fine { display: flex; justify-content: space-between; gap: 12px; align-items: center; background: #FFE4E9; color: #9F1239; border-radius: 12px; padding: 12px 14px; }
.pm-sum { border-top: 1px dashed ${PM.line}; padding-top: 12px; display: flex; flex-direction: column; gap: 8px; font-size: 14px; color: ${PM.muted}; }
.pm-sum > div { display: flex; justify-content: space-between; }
.pm-total { background: ${PM.soft}; border: 1px solid ${PM.softLine}; color: ${PM.softText}; border-radius: 16px; padding: 14px 16px;
  display: flex; justify-content: space-between; align-items: center; font-weight: 700; }
.pm-total--ok { background: #DCFCE7; border-color: #BBF7D0; color: #166534; }
.pm-note { background: #E6EEFF; color: #1E40AF; border-radius: 12px; padding: 12px 14px; font-size: 14px; font-weight: 600; }
.pm-bank { border: 1px solid ${PM.line}; background: ${PM.sunken}; border-radius: 16px; padding: 14px; display: flex; align-items: center; gap: 12px; }
.pm-footer { display: flex; align-items: center; gap: 12px; }
.pm-drawer .ant-drawer-footer { background: ${PM.ink}; padding: 14px 16px; border-top: 0; }
.pm-drawer .ant-drawer-footer .ant-btn:disabled { background: ${PM.raised}; border-color: ${PM.raised}; color: ${PM.muted2}; }
.pm-pill { display: inline-flex; align-items: center; gap: 6px; border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600; white-space: nowrap; }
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
const StatusPill = ({ info }) => {
    const c = PILL_COLORS[info.color] || PILL_COLORS.default;
    return <span className="pm-pill" style={{ background: c.bg, color: c.fg }}>{info.icon}{info.text}</span>;
};

// --- Main Component ---
export const PayMent = () => {
    const [open, setOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [selectedBill, setSelectedBill] = useState(null);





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

    // มือถือ: แสดงรายการค่าใช้จ่ายเป็นรายการ (ชื่อซ้าย ยอดขวา) แทนตารางที่ต้องเลื่อนซ้ายขวา
    const isNarrow = !Grid.useBreakpoint().md;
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
    const itemSubText = (it) => {
        const hasMeter = it.previousUnit !== undefined && it.previousUnit !== null && it.currentUnit !== undefined && it.currentUnit !== null;
        if (hasMeter) {
            const used = Number(it.currentUnit) - Number(it.previousUnit);
            const price = Number(it.unitPrice);
            return `${used.toLocaleString('th-TH')} หน่วย${Number.isFinite(price) && price ? ` × ${price.toLocaleString('th-TH')} บาท` : ''} · มิเตอร์ ${Number(it.previousUnit).toLocaleString('th-TH')} → ${Number(it.currentUnit).toLocaleString('th-TH')}`;
        }
        const qty = Number(it.quantity);
        const price = Number(it.unitPrice);
        const desc = it.description && it.description !== it.categoryName ? it.description : '';
        const calc = qty > 1 && Number.isFinite(price) ? `${qty.toLocaleString('th-TH')} × ${formatCurrency(price)}` : '';
        return [desc, calc].filter(Boolean).join(' · ');
    };

    // Table columns for bill items
    const itemColumns = [
        {
            title: 'รายการ',
            dataIndex: 'categoryName',
            key: 'categoryName',
            width: '25%'
        },
        {
            title: 'รายละเอียด',
            dataIndex: 'description',
            key: 'description',
            width: '25%',
            render: (description, record) => {
                if (record.previousUnit && record.currentUnit) {
                    return (
                        <div>
                            <div>{description}</div>
                            <Text type="secondary" style={{ fontSize: '12px' }}>
                                หน่วยก่อนหน้า: {record.previousUnit} → ปัจจุบัน: {record.currentUnit} = {record.currentUnit - record.previousUnit} หน่วย
                            </Text>
                            {usageChange(record) && <div style={{ marginTop: 2 }}>{usageChange(record)}</div>}
                        </div>
                    );
                }
                return description;
            }
        },
        {
            title: 'ราคา/หน่วย',
            dataIndex: 'unitPrice',
            key: 'unitPrice',
            width: '25%',
            align: 'right',
            // เดิมแสดง ฿NaN เมื่อรายการไม่มีราคาต่อหน่วย (เช่น ค่าเช่า)
            render: (price) => (price === undefined || price === null || Number.isNaN(Number(price))) ? '-' : (
                <Text style={{ color: price < 0 ? '#15803D' : 'inherit' }}>
                    {formatCurrency(price)}
                </Text>
            )
        },
        {
            title: 'จำนวนเงิน',
            dataIndex: 'amount',
            key: 'amount',
            width: '25%',
            align: 'right',
            render: (amount) => (
                <Text style={{ color: amount < 0 ? '#52c41a' : 'inherit' }}>
                    {formatCurrency(amount)}
                </Text>
            )
        }
    ];

    const todays = dayjs().format('D')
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
                styles={{ header: { display: 'none' }, body: { padding: 0, background: PM.page } }}
                footer={selectedBill && CAN_PAY.includes(st) && selectedBill?.totalAmount > 0 ? (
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
                ) : null}
            >
                {selectedBill ? (
                    <div>
                        {/* Drawer heading */}
                        <div className="pm-dhead">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                <Button
                                    type="text"
                                    aria-label="ปิด"
                                    icon={<CloseOutlined />}
                                    onClick={onClose}
                                    style={{ width: 44, height: 44, borderRadius: 12, background: PM.raised, color: '#C7D2FE' }}
                                />
                                {isPaid && (
                                    <Space wrap>
                                        <Button icon={<PrinterOutlined />} onClick={() => printReceipt(selectedBill)} className="pm-dark-btn">พิมพ์</Button>
                                        <Button icon={<DownloadOutlined />} onClick={() => downloadReceipt(selectedBill)} className="pm-dark-btn">ดาวน์โหลด</Button>
                                    </Space>
                                )}
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                                <div style={{ minWidth: 0 }}>
                                    <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#fff' }}>
                                        บิลเดือน {getThaiMonthName(selectedBill?.billingPeriod?.month)} {selectedBill?.billingPeriod?.year}
                                    </h2>
                                    <span style={{ fontSize: 13, color: PM.muted2 }}>เลขที่บิล {selectedBill.billNumber || '-'}</span>
                                </div>
                                <StatusPill info={getStatusInfo(st)} />
                            </div>
                            <div className="pm-dates">
                                <div className="pm-date"><span>วันที่ออกบิล</span><strong>{selectedBill?.billDate ? formatDate(selectedBill.billDate) : '-'}</strong></div>
                                <div className="pm-date"><span>ครบกำหนดชำระ</span><strong>{selectedBill?.dueDate ? formatDate(selectedBill.dueDate) : '-'}</strong></div>
                            </div>
                        </div>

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

                            {/* Items */}
                            {!isRecalled(selectedBill) && (
                            <section className="pm-card">
                                <h3 className="pm-h">รายการค่าใช้จ่าย</h3>
                                {isNarrow ? (
                                    <div className="pm-items">
                                        {(selectedBill.items || []).map((it, i) => {
                                            const sub = itemSubText(it);
                                            const neg = Number(it.amount) < 0;
                                            return (
                                                <div className="pm-item" key={it._id || it.itemId || i}>
                                                    <div style={{ minWidth: 0 }}>
                                                        <div className="pm-item-name">{it.categoryName}</div>
                                                        {sub && <div className="pm-item-sub">{sub}</div>}
                                                        {usageChange(it) && <div style={{ marginTop: 4 }}>{usageChange(it)}</div>}
                                                    </div>
                                                    <div className="pm-item-amt" style={neg ? { color: '#15803D' } : undefined}>{formatCurrency(it.amount)}</div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <Table
                                        dataSource={selectedBill.items}
                                        columns={itemColumns}
                                        rowKey={(r, i) => r._id || r.itemId || i}
                                        pagination={false}
                                        size="small"
                                        scroll={{ x: 520 }}
                                    />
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

                                <div className="pm-sum">
                                    <div><span>รวมทั้งหมด</span><span>{formatCurrency(totalWithFine)}</span></div>
                                    {prevBill && (
                                        <div style={{ alignItems: 'center' }}>
                                            <span>เทียบบิลเดือนก่อน ({formatCurrency(prevBill.totalAmount)})</span>
                                            <ChangeTag cur={Number(selectedBill.totalAmount) || 0} prev={Number(prevBill.totalAmount) || 0} unit="บาท" label="บิลเดือนก่อน" />
                                        </div>
                                    )}
                                    <div><span>ชำระมาแล้ว</span><span style={{ color: PM.okNum }}>{formatCurrency(selectedBill.paidAmount)}</span></div>
                                </div>

                                {UNPAID.includes(st) && (
                                    <div className="pm-total">
                                        <span>ค้างชำระ</span>
                                        <span style={{ fontSize: 24 }}>{formatCurrency(remaining)}</span>
                                    </div>
                                )}
                                {isPaid && selectedBill.paidAmount - totalWithFine > 0 && (
                                    <div className="pm-total pm-total--ok">
                                        <span>ชำระเกิน</span>
                                        <span style={{ fontSize: 24 }}>{formatCurrency(selectedBill.paidAmount - totalWithFine)}</span>
                                    </div>
                                )}
                                {isPaid && (
                                    <Button
                                        type="primary"
                                        block
                                        size="large"
                                        icon={<PrinterOutlined />}
                                        onClick={() => printReceipt(selectedBill)}
                                        style={{ fontWeight: 600, marginTop: 4 }}
                                    >
                                        พิมพ์ใบเสร็จ
                                    </Button>
                                )}
                                {st === 'waiting' && (
                                    <div className="pm-note">ส่งสลิปแล้ว กำลังรอผู้ดูแลตรวจสอบ</div>
                                )}
                            </section>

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

                            {selectedBill?.paymentHistory?.length > 0 && (
                                <section className="pm-card">
                                    <h3 className="pm-h">ประวัติการชำระของบิลนี้</h3>
                                    <PaymentHistory paymentHistory={selectedBill?.paymentHistory} />
                                </section>
                            )}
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
