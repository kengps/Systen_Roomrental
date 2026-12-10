import { SafetyCertificateOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Card, Space, Statistic, Tag, Typography } from 'antd';
import Table from '../../../components/common/ResponsiveTable'; // มือถือ = รายการการ์ด
import PageHeader from '../../../components/common/PageHeader';
import { scanBillIntegrity } from '../../../service/api/bill';

const { Text } = Typography;
const TH_MONTHS = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/** Developer: ตรวจลายเซ็นของบิลทั้งระบบ หาบิลที่ถูกแก้ในฐานข้อมูลโดยตรง */
export default function BillIntegrityPage() {
    const scan = useMutation({ mutationFn: () => scanBillIntegrity() });
    const d = scan.data;

    return (
        <div style={{ padding: 'clamp(12px, 3vw, 32px)' }}>
            <PageHeader
                icon={<SafetyCertificateOutlined />}
                title="ตรวจความถูกต้องของบิล"
                subtitle="เทียบลายเซ็นของทุกบิลกับข้อมูลปัจจุบัน — ไม่ตรง = ยอด/รายการถูกแก้นอกระบบ"
                action={<Button type="primary" loading={scan.isPending} onClick={() => scan.mutate()}>ตรวจทั้งระบบ</Button>}
            />
            {scan.error && <Alert type="error" showIcon message={scan.error.message} style={{ marginBottom: 16 }} />}
            {d && (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    <Card size="small">
                        <Space size={32} wrap>
                            <Statistic title="บิลทั้งหมด" value={d.total} />
                            <Statistic title="ถูกต้อง" value={d.ok} valueStyle={{ color: '#15803D' }} />
                            <Statistic title="ถูกแก้นอกระบบ" value={d.mismatch} valueStyle={{ color: d.mismatch ? '#B91C1C' : undefined }} />
                            <Statistic title="ยังไม่มีลายเซ็น" value={d.unsigned} />
                        </Space>
                    </Card>
                    {d.mismatch === 0 ? (
                        <Alert type="success" showIcon message="ไม่พบบิลที่ถูกแก้นอกระบบ" />
                    ) : (
                        <Table
                            rowKey="_id"
                            size="small"
                            dataSource={d.items}
                            pagination={{ pageSize: 50 }}
                            columns={[
                                { title: 'เลขบิล', render: (_, b) => b.billNumber || b.billId },
                                { title: 'ห้อง', dataIndex: 'roomNumber' },
                                { title: 'รอบบิล', render: (_, b) => `${TH_MONTHS[b.billingPeriod?.month] || ''} ${b.billingPeriod?.year || ''}` },
                                { title: 'ยอดปัจจุบันในฐานข้อมูล', dataIndex: 'totalAmount', render: (v) => Number(v || 0).toLocaleString('th-TH') },
                                { title: 'สถานะบิล', dataIndex: 'status', render: (v) => <Tag>{v}</Tag> },
                                { title: 'หอ', dataIndex: 'apartment', render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{String(v)}</Text> },
                            ]}
                        />
                    )}
                    {d.unsigned > 0 && (
                        <Text type="secondary">บิลที่ยังไม่มีลายเซ็นจะถูกเซ็นอัตโนมัติตอนเปิด server ครั้งถัดไป</Text>
                    )}
                </Space>
            )}
        </div>
    );
}
