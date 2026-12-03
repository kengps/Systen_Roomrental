import {
    DeleteOutlined, EditOutlined, FileTextOutlined, PlusOutlined, RollbackOutlined, SendOutlined, StopOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Alert, Button, ConfigProvider, DatePicker, Empty, Input, InputNumber, Modal, Spin, Tooltip, message,
} from 'antd';
import dayjs from 'dayjs';
import buddhistEra from 'dayjs/plugin/buddhistEra';
import React, { useEffect, useMemo, useState } from 'react';
import { cancelBill, getBilling, recallBill, resendBill, updateRecalledBill } from '../../../../service/api/bill';
import LateFeeAdjustModal from './LateFeeAdjustModal';

dayjs.extend(buddhistEra);

/* ------------------------------------------------------------------ */
/* Design tokens (ตาม STYLE_GUIDE.md)                                  */
/* ------------------------------------------------------------------ */
const C = {
    ink: '#0F172A', line: '#E6E8F0', muted: '#5B6478', sunken: '#F7F8FC', primary: '#4F46E5',
    soft: '#EEF0FF', softLine: '#C7CCF5', softText: '#3730A3', okNum: '#15803D', badNum: '#BE123C',
};
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const theme = { token: { colorPrimary: C.primary, borderRadius: 12, fontFamily: FONT, controlHeight: 44 } };

const THAI_MONTHS = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const RECALLABLE = ['pending', 'overdue', 'unpaid', 'rejected'];
const CANCELLABLE = ['pending', 'overdue', 'unpaid', 'rejected', 'outstanding', 'partial', 'recalled'];
const CANCEL_REASONS = ['ผู้เช่าย้ายออกโดยไม่ชำระ', 'ออกบิลผิด/ออกซ้ำ', 'ยกเว้นค่าเช่าเดือนนี้'];
const STATUS = {
    pending: { bg: '#FEF1DC', fg: '#92400E', text: 'รอชำระ' },
    unpaid: { bg: '#FEF1DC', fg: '#92400E', text: 'รอชำระ' },
    overdue: { bg: '#FFE4E9', fg: '#9F1239', text: 'เกินกำหนด' },
    rejected: { bg: '#FFE4E9', fg: '#9F1239', text: 'สลิปถูกปฏิเสธ' },
    partial: { bg: '#FEF1DC', fg: '#92400E', text: 'ชำระบางส่วน' },
    outstanding: { bg: '#FEF1DC', fg: '#92400E', text: 'ค้างชำระบางส่วน' },
    paid: { bg: '#DCFCE7', fg: '#166534', text: 'ชำระแล้ว' },
    recalled: { bg: '#EEF0FF', fg: '#3730A3', text: 'ดึงกลับ · กำลังแก้ไข' },
    cancelled: { bg: '#F1F3F9', fg: '#5B6478', text: 'ยกเลิก' },
};
const baht = (n) => (Number(n) || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });
const errMsg = (e, fallback) => e?.response?.data?.message || e?.message || fallback;

const css = `
.ib-wrap { max-width: 1200px; margin: 24px auto 0; font-family: ${FONT}; color: ${C.ink}; }
.ib-card { background: #fff; border: 1px solid ${C.line}; border-radius: 20px; padding: 24px; display: flex; flex-direction: column; gap: 16px; }
.ib-head { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; }
.ib-h { margin: 0; font-size: 16px; font-weight: 700; display: flex; align-items: center; gap: 10px; }
.ib-h-icon { width: 36px; height: 36px; border-radius: 10px; background: ${C.soft}; color: ${C.primary}; display: flex; align-items: center; justify-content: center; }
.ib-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 12px; }
.ib-bill { border: 1px solid ${C.line}; border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
.ib-bill--recalled { border-color: ${C.softLine}; background: ${C.soft}; }
.ib-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.ib-pill { border-radius: 999px; padding: 3px 10px; font-size: 12px; font-weight: 600; white-space: nowrap; }
.ib-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.ib-reasons { display: flex; gap: 8px; flex-wrap: wrap; }
.ib-chip { font: inherit; font-size: 13px; border: 1px solid ${C.line}; background: #fff; color: ${C.ink}; border-radius: 999px; padding: 6px 12px; cursor: pointer; }
.ib-chip[aria-pressed="true"] { border-color: #BE123C; background: #FFE4E9; color: #9F1239; }
.ib-actions .ant-btn { flex: 1 1 120px; font-weight: 600; }
.ib-items { display: flex; flex-direction: column; gap: 8px; }
.ib-item { display: grid; grid-template-columns: minmax(min(140px, 100%), 2fr) minmax(min(70px, 100%), .7fr) minmax(min(100px, 100%), 1fr) minmax(min(90px, 100%), .9fr) 44px; gap: 8px; align-items: center; }
.ib-item-head { font-size: 12px; color: ${C.muted}; font-weight: 600; }
.ib-sum { display: flex; justify-content: space-between; align-items: center; background: ${C.soft}; border: 1px solid ${C.softLine}; border-radius: 14px; padding: 12px 16px; color: ${C.softText}; font-weight: 700; }
@media (max-width: 640px) {
  .ib-card { padding: 16px; }
  .ib-item { grid-template-columns: 1fr 1fr; }
  .ib-item > :first-child { grid-column: 1 / -1; }
  .ib-item-head { display: none; }
}
`;

/* ------------------------------------------------------------------ */
/* หน้าต่างแก้ไขบิล (ใช้ได้เฉพาะบิลที่ดึงกลับแล้ว)                        */
/* ------------------------------------------------------------------ */
const toRows = (items = []) => items.map((it) => ({
    key: it.itemId || Math.random().toString(36).slice(2),
    itemId: it.itemId,
    categoryName: it.categoryName || '',
    description: it.description || '',
    quantity: it.quantity ?? 1,
    unitPrice: it.unitPrice ?? it.amount ?? 0,
    unit: it.unit,
    previousUnit: it.previousUnit,
    currentUnit: it.currentUnit,
}));

const BillEditModal = ({ bill, tenantName, open, onClose, onSaved }) => {
    const queryClient = useQueryClient();
    const [rows, setRows] = useState([]);
    const [dueDate, setDueDate] = useState(null);
    const [notes, setNotes] = useState('');

    useEffect(() => {
        if (open && bill) {
            setRows(toRows(bill.items));
            setDueDate(bill.dueDate ? dayjs(bill.dueDate) : null);
            setNotes(bill.notes || '');
        }
    }, [open, bill]);

    const lastSent = (bill?.revisions || [])[bill?.revisions?.length - 1];
    const sentTotal = lastSent?.totalAmount ?? bill?.totalAmount;
    const newTotal = rows.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.unitPrice) || 0), 0);
    const diff = newTotal - (Number(sentTotal) || 0);

    const setRow = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    const addRow = () => setRows((rs) => [...rs, { key: Math.random().toString(36).slice(2), categoryName: '', description: '', quantity: 1, unitPrice: 0 }]);
    const removeRow = (key) => setRows((rs) => rs.filter((r) => r.key !== key));

    const payload = () => ({
        items: rows.map(({ key, ...r }) => r),
        dueDate: dueDate ? dueDate.toISOString() : undefined,
        notes,
    });

    const invalidate = () => {
        queryClient.invalidateQueries({ queryKey: ['issuedBills'] });
        queryClient.invalidateQueries({ queryKey: ['listBilling'] });
        queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
    };

    const save = useMutation({
        mutationFn: () => updateRecalledBill(bill._id, payload()),
        onSuccess: () => { message.success('บันทึกการแก้ไขแล้ว (ผู้เช่ายังไม่เห็นจนกว่าจะส่งใหม่)'); invalidate(); onSaved?.(); },
        onError: (e) => message.error(errMsg(e, 'บันทึกไม่สำเร็จ')),
    });
    const saveAndSend = useMutation({
        mutationFn: async () => {
            await updateRecalledBill(bill._id, payload());
            return resendBill(bill._id);
        },
        onSuccess: () => { message.success('ส่งบิลฉบับแก้ไขให้ผู้เช่าแล้ว'); invalidate(); onClose(); },
        onError: (e) => message.error(errMsg(e, 'ส่งบิลไม่สำเร็จ')),
    });

    const invalid = rows.length === 0 || rows.some((r) => !String(r.categoryName).trim() || !(Number(r.quantity) > 0) || !Number.isFinite(Number(r.unitPrice)));
    const busy = save.isPending || saveAndSend.isPending;

    if (!bill) return null;
    return (
        <Modal
            open={open}
            onCancel={busy ? undefined : onClose}
            title={`แก้ไขบิล ห้อง ${bill.roomNumber || ''} · ${THAI_MONTHS[bill.billingPeriod?.month] || ''} ${bill.billingPeriod?.year || ''}`}
            width={820}
            destroyOnClose
            footer={[
                <Button key="close" onClick={onClose} disabled={busy}>ปิด</Button>,
                <Button key="save" onClick={() => save.mutate()} loading={save.isPending} disabled={invalid || busy}
                        style={{ background: C.soft, borderColor: C.softLine, color: C.softText, fontWeight: 600 }}>
                    บันทึก (ยังไม่ส่ง)
                </Button>,
                <Button key="send" type="primary" icon={<SendOutlined />} onClick={() => saveAndSend.mutate()}
                        loading={saveAndSend.isPending} disabled={invalid || busy} style={{ fontWeight: 600 }}>
                    บันทึกและส่งใหม่
                </Button>,
            ]}
        >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontFamily: FONT }}>
                <Alert
                    type="info"
                    showIcon
                    message={`บิลนี้ถูกดึงกลับแล้ว ${tenantName ? `(${tenantName})` : ''}`}
                    description={`ผู้เช่าเห็นว่า "กำลังแก้ไข" และยังชำระไม่ได้ จนกว่าคุณจะกด "บันทึกและส่งใหม่"${bill.recall?.reason ? ` · เหตุผล: ${bill.recall.reason}` : ''}`}
                />

                <div className="ib-items">
                    <div className="ib-item ib-item-head">
                        <span>รายการ</span><span>จำนวน</span><span>ราคา/หน่วย</span><span style={{ textAlign: 'right' }}>รวม</span><span />
                    </div>
                    {rows.map((r) => (
                        <div key={r.key} className="ib-item">
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                <Input
                                    value={r.categoryName}
                                    placeholder="ชื่อรายการ เช่น ค่าน้ำ"
                                    aria-label="ชื่อรายการ"
                                    onChange={(e) => setRow(r.key, { categoryName: e.target.value })}
                                    status={!String(r.categoryName).trim() ? 'error' : undefined}
                                />
                                <Input
                                    size="small"
                                    value={r.description}
                                    placeholder="รายละเอียด (ถ้ามี)"
                                    aria-label="รายละเอียด"
                                    onChange={(e) => setRow(r.key, { description: e.target.value })}
                                    style={{ height: 32 }}
                                />
                            </div>
                            <InputNumber min={0.01} value={r.quantity} aria-label="จำนวน" style={{ width: '100%' }}
                                         onChange={(v) => setRow(r.key, { quantity: v })} />
                            <InputNumber value={r.unitPrice} aria-label="ราคาต่อหน่วย" style={{ width: '100%' }} prefix="฿"
                                         onChange={(v) => setRow(r.key, { unitPrice: v })} />
                            <span style={{ textAlign: 'right', fontWeight: 600, color: (Number(r.quantity) || 0) * (Number(r.unitPrice) || 0) < 0 ? C.okNum : C.ink }}>
                                {baht((Number(r.quantity) || 0) * (Number(r.unitPrice) || 0))}
                            </span>
                            <Button aria-label="ลบรายการ" icon={<DeleteOutlined />} danger type="text" onClick={() => removeRow(r.key)} />
                        </div>
                    ))}
                    <Button type="dashed" icon={<PlusOutlined />} onClick={addRow}>เพิ่มรายการ (ใส่ราคาติดลบสำหรับส่วนลด)</Button>
                </div>

                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 200px', fontSize: 14, fontWeight: 600 }}>
                        วันครบกำหนดชำระ
                        <DatePicker value={dueDate} onChange={setDueDate} format="D MMM BBBB" style={{ width: '100%' }} />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '2 1 280px', fontSize: 14, fontWeight: 600 }}>
                        หมายเหตุถึงผู้เช่า
                        <Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="เช่น แก้ไขค่าน้ำตามมิเตอร์จริง" />
                    </label>
                </div>

                <div className="ib-sum">
                    <span>ยอดรวมใหม่</span>
                    <span style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: 22 }}>{baht(newTotal)} บาท</span>
                        <br />
                        <span style={{ fontSize: 12, fontWeight: 500, color: C.muted }}>
                            ฉบับที่ส่งไป {baht(sentTotal)} บาท
                            {diff !== 0 && ` (${diff > 0 ? '+' : ''}${baht(diff)})`}
                        </span>
                    </span>
                </div>
                {invalid && <span style={{ fontSize: 13, color: C.badNum }}>กรุณากรอกชื่อรายการ จำนวน และราคาให้ครบทุกแถว</span>}
            </div>
        </Modal>
    );
};

/* ------------------------------------------------------------------ */
/* รายการบิลที่ออกแล้ว + ปุ่ม ดึงกลับ / แก้ไข / ส่งใหม่                   */
/* ------------------------------------------------------------------ */
const IssuedBills = ({ accountId, apartmentId, tenants = [] }) => {
    const queryClient = useQueryClient();
    const [month, setMonth] = useState(dayjs());
    const [editing, setEditing] = useState(null);
    const [recallTarget, setRecallTarget] = useState(null);
    const [reason, setReason] = useState('');
    const [cancelTarget, setCancelTarget] = useState(null);
    const [feeTarget, setFeeTarget] = useState(null);
    const [cancelReason, setCancelReason] = useState('');

    const monthNumber = month.month() + 1;
    const yearBE = month.year() + 543;

    const { data, isLoading } = useQuery({
        queryKey: ['issuedBills', accountId, apartmentId, monthNumber, yearBE],
        queryFn: () => getBilling(accountId, monthNumber, yearBE, apartmentId),
        enabled: !!accountId && !!apartmentId,
    });
    const bills = Array.isArray(data?.data) ? data.data : [];

    const tenantName = useMemo(() => {
        const map = new Map((tenants || []).map((t) => [String(t._id), `${t.firstName || ''} ${t.lastName || ''}`.trim()]));
        return (id) => map.get(String(id)) || '';
    }, [tenants]);

    const invalidate = () => {
        queryClient.invalidateQueries({ queryKey: ['issuedBills'] });
        queryClient.invalidateQueries({ queryKey: ['listBilling'] });
        queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
    };

    const recall = useMutation({
        mutationFn: ({ bill, why }) => recallBill(bill._id, why),
        onSuccess: (res) => {
            message.success('ดึงบิลกลับแล้ว แก้ไขรายการแล้วกดส่งใหม่');
            setRecallTarget(null);
            setReason('');
            invalidate();
            if (res?.result) setEditing(res.result); // เปิดหน้าต่างแก้ไขต่อทันที
        },
        onError: (e) => message.error(errMsg(e, 'ดึงบิลกลับไม่สำเร็จ')),
    });
    const resend = useMutation({
        mutationFn: (bill) => resendBill(bill._id),
        onSuccess: () => { message.success('ส่งบิลฉบับแก้ไขให้ผู้เช่าแล้ว'); invalidate(); },
        onError: (e) => message.error(errMsg(e, 'ส่งบิลไม่สำเร็จ')),
    });

    const cancel = useMutation({
        mutationFn: ({ bill, why }) => cancelBill(bill._id, why),
        onSuccess: () => {
            message.success('ยกเลิกบิลแล้ว ผู้เช่าได้รับแจ้งเตือน');
            setCancelTarget(null);
            setCancelReason('');
            invalidate();
        },
        onError: (e) => message.error(errMsg(e, 'ยกเลิกบิลไม่สำเร็จ')),
    });
    const cancelBlocked = (b) => {
        const st = String(b.status || '').trim();
        if (b.isCheckPayment === 'waiting' || st === 'waiting') return 'ผู้เช่าส่งสลิปแล้ว ยืนยันหรือปฏิเสธสลิปก่อน';
        if (!CANCELLABLE.includes(st)) return 'สถานะนี้ยกเลิกไม่ได้';
        return null;
    };

    const blockedReason = (b) => {
        const st = String(b.status || '').trim();
        if (st === 'paid') return 'ชำระแล้ว แก้ไขไม่ได้';
        if (Number(b.paidAmount) > 0) return 'มีการชำระบางส่วนแล้ว แก้ไขไม่ได้';
        if (b.isCheckPayment === 'waiting') return 'ผู้เช่าส่งสลิปแล้ว ปฏิเสธสลิปก่อนจึงจะดึงกลับได้';
        if (!RECALLABLE.includes(st)) return 'สถานะนี้แก้ไขไม่ได้';
        return null;
    };

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>
            <section className="ib-wrap" aria-labelledby="ib-title">
                <div className="ib-card">
                    <div className="ib-head">
                        <h2 id="ib-title" className="ib-h">
                            <span className="ib-h-icon" aria-hidden="true"><FileTextOutlined /></span>
                            บิลที่ออกแล้ว
                        </h2>
                        <DatePicker picker="month" value={month} onChange={(v) => setMonth(v || dayjs())}
                                    format="MMMM BBBB" allowClear={false} aria-label="เลือกเดือน" />
                    </div>
                    <p style={{ margin: 0, fontSize: 14, color: C.muted }}>
                        ใส่ค่าใช้จ่ายผิดหรือไม่ครบ? กด "ดึงกลับเพื่อแก้ไข" ก่อน ผู้เช่าจะเห็นว่ากำลังแก้ไขและยังจ่ายไม่ได้ แก้เสร็จแล้วกด "ส่งใหม่"
                    </p>

                    {isLoading ? (
                        <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}><Spin /></div>
                    ) : bills.length === 0 ? (
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีบิลในเดือนนี้" />
                    ) : (
                        <div className="ib-list">
                            {bills.map((b) => {
                                const st = String(b.status || '').trim();
                                const s = STATUS[st] || { bg: '#F1F3F9', fg: C.muted, text: st || '-' };
                                const recalled = st === 'recalled';
                                const blocked = recalled ? null : blockedReason(b);
                                const name = tenantName(b.tenant);
                                return (
                                    <article key={b._id} className={`ib-bill${recalled ? ' ib-bill--recalled' : ''}`}>
                                        <div className="ib-row">
                                            <span style={{ fontWeight: 700 }}>ห้อง {b.roomNumber || '-'}{name ? ` · ${name}` : ''}</span>
                                            <span className="ib-pill" style={{ background: s.bg, color: s.fg }}>{s.text}</span>
                                        </div>
                                        <div className="ib-row" style={{ fontSize: 13, color: C.muted }}>
                                            <span>
                                                {b.billNumber || b.billId}
                                                {Number(b.revision) > 1 && ` · ฉบับแก้ไขครั้งที่ ${Number(b.revision) - 1}`}
                                            </span>
                                            <span style={{ fontSize: 18, fontWeight: 700, color: C.ink }}>{baht(b.totalAmount)} บาท</span>
                                        </div>
                                        {recalled && b.recall?.reason && (
                                            <span style={{ fontSize: 13, color: C.softText }}>เหตุผล: {b.recall.reason}</span>
                                        )}
                                        {(Number(b.lateFee?.amount) > 0 || b.lateFee?.overridden) && !['cancelled', 'recalled'].includes(st) && (
                                            <div className="ib-row" style={{ fontSize: 13 }}>
                                                <span style={{ color: b.lateFee?.overridden ? C.muted : '#9F1239' }}>
                                                    {b.lateFee?.overridden
                                                        ? `ค่าปรับ ${baht(b.lateFee.amount)} บาท (แก้แล้ว${b.lateFee.overrideReason ? ` · ${b.lateFee.overrideReason}` : ''})`
                                                        : `ค่าปรับ ${baht(b.lateFee.amount)} บาท · เลยกำหนด ${b.lateFee.daysLate} วัน${b.lateFee.capped ? ' (ถึงเพดาน)' : ''}`}
                                                </span>
                                                {st !== 'paid' && (
                                                    <Button size="small" type="link" style={{ padding: 0 }} onClick={() => setFeeTarget(b)}>
                                                        แก้ค่าปรับ
                                                    </Button>
                                                )}
                                            </div>
                                        )}
                                        {st === 'cancelled' && (
                                            <span style={{ fontSize: 13, color: C.muted }}>
                                                ยกเลิกแล้ว{b.cancel?.reason ? ` · ${b.cancel.reason}` : ''}
                                                {Number(b.cancel?.writtenOff) > 0 ? ` · ยอดที่ไม่ได้รับ ${baht(b.cancel.writtenOff)} บาท` : ''}
                                            </span>
                                        )}
                                        <div className="ib-actions">
                                            {recalled ? (
                                                <>
                                                    <Button icon={<EditOutlined />} onClick={() => setEditing(b)}>แก้ไข</Button>
                                                    <Button type="primary" icon={<SendOutlined />} loading={resend.isPending && resend.variables?._id === b._id}
                                                            onClick={() => Modal.confirm({
                                                                title: 'ส่งบิลฉบับนี้ให้ผู้เช่า?',
                                                                content: `ยอด ${baht(b.totalAmount)} บาท ผู้เช่าจะได้รับแจ้งเตือนและชำระได้ทันที`,
                                                                okText: 'ส่งใหม่', cancelText: 'ยกเลิก',
                                                                onOk: () => resend.mutateAsync(b),
                                                            })}>
                                                        ส่งใหม่
                                                    </Button>
                                                </>
                                            ) : st === 'cancelled' || st === 'paid' ? null : (
                                                <Tooltip title={blocked || ''}>
                                                    <span style={{ flex: '1 1 160px', display: 'flex' }}>
                                                        <Button block icon={<RollbackOutlined />} disabled={!!blocked}
                                                                onClick={() => { setRecallTarget(b); setReason(''); }}>
                                                            ดึงกลับเพื่อแก้ไข
                                                        </Button>
                                                    </span>
                                                </Tooltip>
                                            )}
                                            {CANCELLABLE.includes(st) && (
                                                <Tooltip title={cancelBlocked(b) || ''}>
                                                    <span style={{ flex: recalled ? '0 0 auto' : '1 1 120px', display: 'flex' }}>
                                                        <Button block danger icon={<StopOutlined />} disabled={!!cancelBlocked(b)}
                                                                onClick={() => { setCancelTarget(b); setCancelReason(''); }}>
                                                            ยกเลิกบิล
                                                        </Button>
                                                    </span>
                                                </Tooltip>
                                            )}
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </div>
            </section>

            {/* ยืนยันการดึงกลับ */}
            <Modal
                open={!!recallTarget}
                title={`ดึงบิลห้อง ${recallTarget?.roomNumber || ''} กลับเพื่อแก้ไข?`}
                okText="ดึงกลับ"
                cancelText="ยกเลิก"
                okButtonProps={{ danger: true, loading: recall.isPending }}
                onOk={() => recall.mutate({ bill: recallTarget, why: reason })}
                onCancel={() => setRecallTarget(null)}
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontFamily: FONT }}>
                    <span style={{ fontSize: 14, color: C.muted }}>
                        ผู้เช่าจะได้รับแจ้งว่าบิลนี้ถูกดึงกลับ และจะชำระไม่ได้จนกว่าคุณจะส่งฉบับใหม่
                    </span>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600 }}>
                        เหตุผล (แจ้งผู้เช่า)
                        <Input.TextArea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={3}
                                        placeholder="เช่น ใส่ค่าน้ำผิด / ลืมใส่ค่าจอดรถ" />
                    </label>
                </div>
            </Modal>

            <LateFeeAdjustModal bill={feeTarget} onClose={() => setFeeTarget(null)} onDone={invalidate} />

            {/* ยืนยันการยกเลิกบิล */}
            <Modal
                open={!!cancelTarget}
                title={`ยกเลิกบิลห้อง ${cancelTarget?.roomNumber || ''}?`}
                okText="ยกเลิกบิล"
                cancelText="ปิด"
                okButtonProps={{ danger: true, loading: cancel.isPending, disabled: cancelReason.trim().length < 3 }}
                onOk={() => cancel.mutate({ bill: cancelTarget, why: cancelReason.trim() })}
                onCancel={() => setCancelTarget(null)}
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontFamily: FONT }}>
                    <span style={{ fontSize: 14, color: C.muted, lineHeight: 1.6 }}>
                        บิลจะไม่ค้างในระบบอีก ผู้เช่าจะเห็นว่า "ยกเลิกแล้ว" และไม่ต้องชำระ
                        {Number(cancelTarget?.paidAmount) > 0 ? ` (ยอดที่ชำระมาแล้ว ${baht(cancelTarget.paidAmount)} บาท ยังบันทึกไว้)` : ''}
                        {' '}ยอดที่ยังไม่ได้รับจะถูกบันทึกเป็นยอดที่ไม่ได้รับ (หนี้สูญ) ยกเลิกแล้วย้อนกลับไม่ได้
                    </span>
                    <div className="ib-reasons" role="group" aria-label="เหตุผลที่พบบ่อย">
                        {CANCEL_REASONS.map((r) => (
                            <button key={r} type="button" className="ib-chip" aria-pressed={cancelReason === r}
                                    onClick={() => setCancelReason(r)}>{r}</button>
                        ))}
                    </div>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600 }}>
                        เหตุผล (แจ้งผู้เช่าและเก็บไว้ในประวัติ)
                        <Input.TextArea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} maxLength={300} rows={2}
                                        placeholder="เลือกด้านบนหรือพิมพ์เอง" />
                    </label>
                </div>
            </Modal>

            <BillEditModal
                bill={editing}
                tenantName={editing ? tenantName(editing.tenant) : ''}
                open={!!editing}
                onClose={() => setEditing(null)}
                onSaved={() => {}}
            />
        </ConfigProvider>
    );
};

export default IssuedBills;
