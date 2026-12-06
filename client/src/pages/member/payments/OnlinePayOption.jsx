import { CreditCardOutlined } from '@ant-design/icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Space, Tag, Tooltip, message } from 'antd';
import { METHOD_LABEL, createCheckout, getMyGatewayStatus } from '../../../service/api/paymentGateway.js';

/** ผู้เช่า: ตัวเลือก "ชำระออนไลน์" (ยังไม่เปิดใช้บริการ → แสดงแต่กดไม่ได้) */
export default function OnlinePayOption({ billId }) {
    const { data } = useQuery({ queryKey: ['my-payment-gateway'], queryFn: getMyGatewayStatus, staleTime: 5 * 60_000 });
    const enabled = !!data?.enabled;
    const checkout = useMutation({
        mutationFn: (method) => createCheckout(billId, method),
        onSuccess: (d) => { if (d?.redirectUrl) window.location.assign(d.redirectUrl); },
        onError: (e) => message.error(e.message || 'ชำระออนไลน์ไม่สำเร็จ'),
    });
    const methods = enabled ? data.methods : ['promptpay', 'card'];

    return (
        <section className="pm-card" style={enabled ? undefined : { opacity: 0.75 }}>
            <h3 className="pm-h" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <CreditCardOutlined /> ชำระออนไลน์
                {!enabled && <Tag color="default" style={{ marginInlineEnd: 0 }}>ยังไม่เปิดใช้บริการ</Tag>}
            </h3>
            <span style={{ fontSize: 13, color: '#5B6478' }}>
                {enabled ? 'จ่ายแล้วระบบยืนยันให้ทันที ไม่ต้องแนบสลิป' : (data?.message || 'ระบบชำระเงินออนไลน์ยังไม่เปิดใช้บริการ')}
                {!enabled && ' ระหว่างนี้กรุณาโอนเข้าบัญชีและแนบสลิปด้านล่าง'}
            </span>
            <Space wrap>
                {methods.map((m) => (
                    <Tooltip key={m} title={enabled ? '' : 'ยังไม่เปิดใช้บริการ'}>
                        <Button
                            size="large"
                            disabled={!enabled}
                            loading={checkout.isPending && checkout.variables === m}
                            onClick={() => checkout.mutate(m)}
                        >
                            {METHOD_LABEL[m] || m}
                        </Button>
                    </Tooltip>
                ))}
            </Space>
        </section>
    );
}
