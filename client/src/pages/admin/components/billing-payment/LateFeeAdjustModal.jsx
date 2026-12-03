/**
 * แก้ค่าปรับของบิล (ลดหรือยกเว้น) — ใช้ทั้งหน้า "บิลที่ออกแล้ว" และหน้าตรวจการชำระเงิน
 * server เป็นคนตรวจเพดาน (ไม่เกินค่าปรับตามเงื่อนไข) และเหตุผล
 */
import { Button, InputNumber, Input, Modal, message } from 'antd';
import { useEffect, useState } from 'react';
import { adjustLateFee } from '../../../../service/api/bill';

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const REASONS = ['ผู้เช่าแจ้งล่วงหน้าแล้ว', 'ธนาคาร/แอปขัดข้อง', 'ยกเว้นให้ครั้งแรก', 'ตกลงลดให้'];
const baht = (n) => (Number(n) || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });

const css = `
.lf-chips { display: flex; gap: 8px; flex-wrap: wrap; }
.lf-chip { font: inherit; font-size: 13px; border: 1px solid #E6E8F0; background: #fff; color: #0F172A; border-radius: 999px; padding: 6px 12px; cursor: pointer; }
.lf-chip[aria-pressed="true"] { border-color: #4F46E5; background: #EEF0FF; color: #3730A3; }
.lf-box { background: #F7F8FC; border-radius: 12px; padding: 12px 14px; font-size: 14px; line-height: 1.6; display: flex; flex-direction: column; gap: 2px; }
`;

/**
 * @param {object} props
 * @param {object|null} props.bill   ต้องมี _id, และ lateFee (จาก server) หรือ penaltyAmount
 * @param {string} [props.title]
 * @param {() => void} props.onClose
 * @param {() => void} [props.onDone]
 */
const LateFeeAdjustModal = ({ bill, title, onClose, onDone }) => {
    const current = Number(bill?.lateFee?.amount ?? bill?.penaltyAmount ?? 0) || 0;
    // เพดาน = ค่าปรับตามสูตรก่อนแก้ (ถ้าเคยแก้แล้ว server ส่ง original มา)
    const max = Math.max(current, Number(bill?.lateFee?.original ?? bill?.lateFeeOverride?.original ?? 0) || 0);
    const [amount, setAmount] = useState(0);
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (bill) { setAmount(0); setReason(''); }
    }, [bill?._id]); // eslint-disable-line react-hooks/exhaustive-deps

    const submit = async () => {
        setSaving(true);
        try {
            await adjustLateFee(bill._id, amount, reason.trim());
            message.success(amount === 0 ? 'ยกเว้นค่าปรับแล้ว ผู้เช่าได้รับแจ้งเตือน' : `ปรับค่าปรับเป็น ${baht(amount)} บาทแล้ว`);
            onDone?.();
            onClose();
        } catch (e) {
            message.error(e?.response?.data?.message || e?.message || 'แก้ค่าปรับไม่สำเร็จ');
        } finally {
            setSaving(false);
        }
    };

    const valid = reason.trim().length >= 3 && Number.isFinite(amount) && amount >= 0 && amount <= max;

    return (
        <Modal
            open={!!bill}
            title={title || `แก้ค่าปรับ ห้อง ${bill?.roomNumber || ''}`}
            onCancel={onClose}
            footer={[
                <Button key="c" onClick={onClose}>ปิด</Button>,
                <Button key="ok" type="primary" loading={saving} disabled={!valid} onClick={submit}>
                    {amount === 0 ? 'ยกเว้นค่าปรับ' : 'บันทึกค่าปรับ'}
                </Button>,
            ]}
        >
            <style>{css}</style>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontFamily: FONT }}>
                <div className="lf-box">
                    <span>ค่าปรับตอนนี้ <strong>{baht(current)} บาท</strong></span>
                    {bill?.lateFee?.daysLate > 0 && !bill?.lateFee?.overridden && (
                        <span style={{ color: '#5B6478', fontSize: 13 }}>
                            เลยวันครบกำหนด {bill.lateFee.daysLate} วัน × {baht(bill.lateFee.perDay)} บาท
                            {bill.lateFee.capped ? ` (ถึงเพดาน ${baht(bill.lateFee.cap)})` : ''}
                        </span>
                    )}
                    <span style={{ color: '#5B6478', fontSize: 13 }}>
                        ลดหรือยกเว้นได้ ไม่เกิน {baht(max)} บาท · หลังแก้ ค่าปรับบิลนี้จะคงที่ ไม่นับเพิ่มอีก
                    </span>
                </div>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600 }}>
                    ค่าปรับใหม่ (บาท)
                    <div style={{ display: 'flex', gap: 8 }}>
                        <InputNumber min={0} max={max} value={amount} onChange={(v) => setAmount(v ?? 0)}
                                     style={{ flex: 1 }} aria-label="ค่าปรับใหม่" />
                        <Button onClick={() => setAmount(0)}>ยกเว้นทั้งหมด</Button>
                    </div>
                </label>

                <div className="lf-chips" role="group" aria-label="เหตุผลที่พบบ่อย">
                    {REASONS.map((r) => (
                        <button key={r} type="button" className="lf-chip" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>
                    ))}
                </div>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600 }}>
                    เหตุผล (แจ้งผู้เช่าและเก็บไว้ในประวัติ)
                    <Input.TextArea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={2}
                                    placeholder="เลือกด้านบนหรือพิมพ์เอง" />
                </label>
            </div>
        </Modal>
    );
};

export default LateFeeAdjustModal;
