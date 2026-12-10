import { CreditCardOutlined, SaveOutlined, WalletOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, ConfigProvider, Skeleton, Tag, message } from 'antd';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../../../components/common/PageHeader';
import PlanLock from '../../../components/subscription/PlanLock';
import { getPaymentMethods, updatePaymentMethods, METHOD_LABEL } from '../../../service/api/paymentGateway.js';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import SlipOkGuide from '../../../components/guides/SlipOkGuide';

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const C = { ink: '#0F172A', line: '#E6E8F0', muted: '#5B6478', primary: '#4F46E5', soft: '#EEF0FF' };

const css = `
.pmm { font-family: ${FONT}; color: ${C.ink}; padding: clamp(12px, 3vw, 32px); }
.pmm-group { font-size: 13px; font-weight: 700; color: ${C.muted}; margin: 18px 0 10px; letter-spacing: .3px; }
.pmm-modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); gap: 14px; }
.pmm-mode { text-align: left; background: #fff; border: 1.5px solid ${C.line}; border-radius: 16px; padding: 16px 18px; cursor: pointer;
  display: flex; flex-direction: column; gap: 8px; font: inherit; color: inherit; transition: border-color .15s, box-shadow .15s; }
.pmm-mode:hover:not(:disabled) { border-color: #C7CCF5; }
.pmm-mode:focus-visible { outline: 2px solid ${C.primary}; outline-offset: 2px; }
.pmm-mode.is-active { border-color: ${C.primary}; box-shadow: 0 0 0 3px ${C.soft}; }
.pmm-mode:disabled { cursor: not-allowed; background: #F7F8FC; }
.pmm-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.pmm-radio { width: 18px; height: 18px; border-radius: 50%; border: 2px solid #A5B0C6; flex: none; display: inline-flex; align-items: center; justify-content: center; }
.is-active .pmm-radio { border-color: ${C.primary}; }
.is-active .pmm-radio::after { content: ''; width: 8px; height: 8px; border-radius: 50%; background: ${C.primary}; }
.pmm-title { font-size: 16px; font-weight: 700; }
.pmm-desc { font-size: 14px; color: ${C.muted}; line-height: 1.6; }
.pmm-list { display: flex; flex-direction: column; gap: 2px; font-size: 13px; }
.pmm-pro { color: #166534; } .pmm-con { color: #92400E; }
.pmm-bar { position: sticky; bottom: 0; margin-top: 20px; background: #fff; border: 1px solid ${C.line}; border-radius: 14px; padding: 12px 16px;
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
`;

const MODES = [
    {
        key: 'manual',
        group: 'โอนเข้าบัญชีแล้วแนบสลิป',
        title: 'เจ้าของหอตรวจสลิปเอง',
        desc: 'ทุกสลิปเข้าคิว "ตรวจการชำระเงิน" ให้คุณดูและกดยืนยันเองทีละรายการ',
        pros: ['ควบคุมเองทุกรายการ', 'ไม่มีค่าบริการ'],
        cons: ['ผู้เช่าต้องรอจนกว่าคุณจะตรวจ', 'สลิปที่ถูกแต่งรูปดูด้วยตาได้ยาก'],
    },
    {
        key: 'auto',
        group: 'โอนเข้าบัญชีแล้วแนบสลิป',
        title: 'ระบบตรวจสลิปอัตโนมัติ',
        badge: 'แนะนำ',
        desc: 'ระบบเช็คสลิปกับธนาคารทันทีที่ผู้เช่าส่ง: บัญชีผู้รับ ยอดเงิน วันที่โอน และสลิปซ้ำ ถูกต้องครบ → "ชำระแล้ว" ทันที ไม่ตรง → ส่งให้คุณตรวจพร้อมเหตุผล',
        pros: ['ผู้เช่ารู้ผลทันที', 'จับสลิปปลอมและสลิปที่ใช้ซ้ำได้', 'คุณตรวจเองเฉพาะรายการที่มีปัญหา'],
        cons: ['ต้องสมัคร SlipOK และมีค่าบริการตามจำนวนสลิป'],
    },
    {
        key: 'gateway',
        group: 'ชำระออนไลน์',
        title: 'ชำระออนไลน์ (Payment Gateway)',
        desc: 'ผู้เช่าจ่ายผ่าน QR พร้อมเพย์ บัตร หรือแอปธนาคารจากหน้าบิล ระบบยืนยันให้ทันทีโดยไม่ต้องแนบสลิป',
        pros: ['ไม่ต้องตรวจสลิปเลย', 'เงินเข้าและบิลปิดอัตโนมัติ'],
        cons: ['มีค่าธรรมเนียมต่อรายการตามผู้ให้บริการ'],
    },
];

export default function PaymentMethodsPage() {
    const qc = useQueryClient();
    const { currentApartmentId: apartmentId } = persistMiddleware();
    const { data, isLoading, error } = useQuery({
        queryKey: ['payment-methods', apartmentId],
        queryFn: () => getPaymentMethods(apartmentId),
        enabled: !!apartmentId,
    });
    const [mode, setMode] = useState(null);
    useEffect(() => { if (data?.slipCheckMode) setMode(data.slipCheckMode); }, [data?.slipCheckMode]);

    const save = useMutation({
        mutationFn: () => updatePaymentMethods(apartmentId, { slipCheckMode: mode }),
        onSuccess: (d) => { qc.setQueryData(['payment-methods', apartmentId], d); message.success('บันทึกวิธีรับชำระเงินแล้ว'); },
        onError: (e) => message.error(e.message || 'บันทึกไม่สำเร็จ'),
    });

    const gatewayOpen = !!data?.gateway?.available;
    const dirty = data && mode && mode !== data.slipCheckMode;
    let lastGroup = null;

    return (
        <ConfigProvider theme={{ token: { fontFamily: FONT, colorPrimary: C.primary, borderRadius: 12 } }}>
            <style>{css}</style>
            <div className="pmm">
                <PageHeader
                    icon={<WalletOutlined />}
                    title="วิธีรับชำระเงิน"
                    subtitle="เลือกวิธีที่ผู้เช่าใช้ชำระค่าเช่า และวิธีตรวจสอบการชำระ"
                />
                {!apartmentId ? <Alert type="info" showIcon message="กรุณาเลือกหอพักก่อน" /> : isLoading ? <Skeleton active /> : error ? (
                    <Alert type="error" showIcon message={error.message} />
                ) : (
                    <>
                        <div className="pmm-modes" role="radiogroup" aria-label="วิธีรับชำระเงิน">
                            {MODES.map((m) => {
                                const disabled = m.key === 'gateway' && !gatewayOpen;
                                const active = mode === m.key;
                                const header = m.group !== lastGroup ? m.group : null;
                                lastGroup = m.group;
                                return (
                                    <div key={m.key} style={{ display: 'flex', flexDirection: 'column' }}>
                                        <div className="pmm-group" style={{ visibility: header ? 'visible' : 'hidden' }}>{m.group}</div>
                                        <button
                                            type="button"
                                            role="radio"
                                            aria-checked={active}
                                            aria-disabled={disabled}
                                            disabled={disabled}
                                            className={`pmm-mode${active ? ' is-active' : ''}`}
                                            onClick={() => setMode(m.key)}
                                            style={{ flex: 1 }}
                                        >
                                            <div className="pmm-head">
                                                <span className="pmm-radio" aria-hidden="true" />
                                                {m.key === 'gateway' && <CreditCardOutlined />}
                                                <span className="pmm-title">{m.title}</span>
                                                {m.badge && <Tag color="purple" style={{ marginInlineEnd: 0 }}>{m.badge}</Tag>}
                                                {disabled && <Tag style={{ marginInlineEnd: 0 }}>ยังไม่เปิดใช้บริการ</Tag>}
                                            </div>
                                            <div className="pmm-desc">{m.desc}</div>
                                            <div className="pmm-list">
                                                {m.pros.map((p) => <span key={p} className="pmm-pro">✓ {p}</span>)}
                                                {m.cons.map((x) => <span key={x} className="pmm-con">• {x}</span>)}
                                            </div>
                                            {m.key === 'gateway' && (
                                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                                    {['promptpay', 'card', 'mobile_banking'].map((k) => <Tag key={k}>{METHOD_LABEL[k]}</Tag>)}
                                                </div>
                                            )}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>

                        {mode === 'auto' && <div style={{ marginTop: 16 }}><PlanLock feature="slipAutoCheck" compact /></div>}
                        {mode === 'auto' && <div style={{ marginTop: 12 }}><SlipOkGuide label="วิธีสมัคร SlipOK และเชื่อมกับระบบ" /></div>}
                        {mode === 'auto' && data.banks.readyForAuto === 0 && (
                            <Alert style={{ marginTop: 16 }} type="warning" showIcon
                                message="ยังไม่มีบัญชีที่กรอก API Key และ Branch ID ของ SlipOK"
                                description={<>กรอกได้ที่หน้า <Link to="/apartment/bank">บัญชีธนาคาร</Link> ถ้ายังไม่กรอก ทุกสลิปจะถูกส่งให้คุณตรวจเองแทน</>} />
                        )}
                        {!gatewayOpen && (
                            <Alert style={{ marginTop: 16 }} type="info" showIcon
                                message="ชำระออนไลน์ยังไม่เปิดใช้บริการ"
                                description={`ระหว่างนี้ผู้เช่าโอนและแนบสลิปตามวิธีที่เลือกด้านบน (ผู้ให้บริการที่รองรับได้: ${(data.gateway?.providers || []).map((p) => p.name).join(', ')})`} />
                        )}

                        <div className="pmm-bar">
                            <span style={{ fontSize: 13, color: dirty ? '#92400E' : C.muted, fontWeight: dirty ? 600 : 400 }}>
                                {dirty ? 'มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก' : 'ข้อมูลเป็นปัจจุบันแล้ว'}
                            </span>
                            <Button type="primary" icon={<SaveOutlined />} disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
                                บันทึก
                            </Button>
                        </div>
                    </>
                )}
            </div>
        </ConfigProvider>
    );
}
