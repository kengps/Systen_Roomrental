import { CreditCardOutlined, LockOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Card, Radio, Skeleton, Space, Switch, Tag, Typography } from 'antd';
import { METHOD_LABEL, getGatewaySettings } from '../../../service/api/paymentGateway.js';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';

const { Title, Text, Paragraph } = Typography;

/** เจ้าของหอ: รับชำระออนไลน์ (Payment Gateway) — เตรียมไว้ ยังไม่เปิดใช้บริการ */
export default function PaymentGatewayPage() {
    const { currentApartmentId: apartmentId } = persistMiddleware();
    const { data, isLoading, error } = useQuery({
        queryKey: ['payment-gateway', apartmentId],
        queryFn: () => getGatewaySettings(apartmentId),
        enabled: !!apartmentId,
    });
    const available = !!data?.available;

    return (
        <div style={{ padding: 16, maxWidth: 820, margin: '0 auto' }}>
            <Title level={3} style={{ marginTop: 0 }}>
                <CreditCardOutlined /> ชำระออนไลน์ {!available && <Tag style={{ verticalAlign: 'middle' }}>ยังไม่เปิดใช้บริการ</Tag>}
            </Title>
            {!apartmentId ? <Alert type="info" showIcon message="กรุณาเลือกหอพักก่อน" /> : isLoading ? <Skeleton active /> : error ? (
                <Alert type="error" showIcon message={error.message} />
            ) : (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    {!available && (
                        <Alert
                            type="info"
                            showIcon
                            icon={<LockOutlined />}
                            message="ระบบชำระเงินออนไลน์ยังไม่เปิดใช้บริการ"
                            description="เมื่อเปิดบริการ ผู้เช่าจะจ่ายค่าเช่าผ่าน QR พร้อมเพย์หรือบัตรได้จากหน้าบิล ระบบยืนยันการชำระให้ทันทีโดยไม่ต้องตรวจสลิป ระหว่างนี้ผู้เช่ายังโอนและแนบสลิปได้ตามปกติ"
                        />
                    )}
                    <Card size="small" title="เปิดรับชำระออนไลน์สำหรับหอนี้">
                        <Space direction="vertical" size={14} style={{ width: '100%' }}>
                            <Space>
                                <Switch checked={!!data?.enabled} disabled={!available} />
                                <Text>{data?.enabled ? 'เปิดใช้อยู่' : 'ปิดอยู่'}</Text>
                            </Space>
                            <div>
                                <Text strong>ค่าธรรมเนียมการชำระ</Text>
                                <div style={{ marginTop: 6 }}>
                                    <Radio.Group value={data?.feePolicy || 'owner'} disabled={!available}
                                        options={[{ value: 'owner', label: 'หอพักรับผิดชอบ' }, { value: 'tenant', label: 'บวกเพิ่มในยอดที่ผู้เช่าจ่าย' }]} />
                                </div>
                            </div>
                            <div>
                                <Text strong>ช่องทางที่จะรองรับ</Text>
                                <div style={{ marginTop: 6 }}>
                                    <Space wrap>
                                        {(available ? data.methods : ['promptpay', 'card', 'mobile_banking']).map((m) => (
                                            <Tag key={m}>{METHOD_LABEL[m] || m}</Tag>
                                        ))}
                                    </Space>
                                </div>
                            </div>
                        </Space>
                    </Card>
                    {!available && (
                        <Card size="small" title="ผู้ให้บริการที่รองรับได้ (อยู่ระหว่างเลือก)">
                            <Paragraph type="secondary" style={{ marginBottom: 8 }}>
                                ระบบเตรียมโครงไว้ให้เชื่อมกับผู้ให้บริการรายใดก็ได้ เมื่อเลือกได้แล้วจะเปิดให้ใช้งาน
                            </Paragraph>
                            <Space wrap>
                                {(data?.providers || []).map((p) => <Tag key={p.id}>{p.name}</Tag>)}
                            </Space>
                        </Card>
                    )}
                </Space>
            )}
        </div>
    );
}
