import { FileTextOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Card, Empty, Space, Spin, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { listBillingTenant } from '../../../service/api/tenants/informations.api';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import PaymentHistory from '../components/paments/PaymentHistory';

const { Title, Text } = Typography;

const THAI_MONTHS = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

const STATUS = {
    paid: { color: 'green', text: 'ชำระแล้ว' },
    partial: { color: 'orange', text: 'ชำระบางส่วน' },
    outstanding: { color: 'orange', text: 'ค้างชำระบางส่วน' },
    waiting: { color: 'blue', text: 'รอตรวจสอบ' },
    pending: { color: 'gold', text: 'รอชำระ' },
    unpaid: { color: 'gold', text: 'รอชำระ' },
    overdue: { color: 'red', text: 'เกินกำหนด' },
    rejected: { color: 'red', text: 'ถูกปฏิเสธ' },
    cancelled: { color: 'default', text: 'ยกเลิก' },
};

const baht = (n) => `${(Number(n) || 0).toLocaleString('th-TH')} บาท`;

// ประวัติการชำระเงินของผู้เช่า: แสดงบิลทุกเดือน พร้อมรายการชำระของแต่ละบิล
const History = () => {
    const navigate = useNavigate();
    const { user } = persistMiddleware();
    const accountId = user?.userPayLoad?.user?.id;

    const { data: bills = [], isLoading, isError, error } = useQuery({
        queryKey: ['listBilling', accountId],
        queryFn: () => listBillingTenant(accountId),
        select: (res) => res?.data?.result || [],
        enabled: !!accountId,
    });

    if (isLoading) {
        return <div style={{ display: 'flex', justifyContent: 'center', margin: 48 }}><Spin size="large" /></div>;
    }
    if (isError) {
        return <Alert type="error" showIcon message="โหลดประวัติการชำระเงินไม่สำเร็จ" description={error?.message} />;
    }

    const sorted = [...bills].sort((a, b) => {
        const ka = (a.billingPeriod?.year || 0) * 100 + (a.billingPeriod?.month || 0);
        const kb = (b.billingPeriod?.year || 0) * 100 + (b.billingPeriod?.month || 0);
        return kb - ka;
    });

    const totalPaid = bills.reduce((s, b) => s + (Number(b.paidAmount) || 0), 0);

    const columns = [
        {
            title: 'รอบบิล',
            key: 'period',
            render: (_, b) => `${THAI_MONTHS[b.billingPeriod?.month] || '-'} ${b.billingPeriod?.year || ''}`,
        },
        { title: 'เลขที่บิล', dataIndex: 'billNumber', key: 'billNumber', responsive: ['md'] },
        {
            title: 'ยอดบิล',
            key: 'total',
            align: 'right',
            render: (_, b) => baht((Number(b.totalAmount) || 0) + (Number(b.penaltyAmount) || 0)),
        },
        { title: 'ชำระแล้ว', dataIndex: 'paidAmount', key: 'paid', align: 'right', render: baht },
        {
            title: 'สถานะ',
            dataIndex: 'status',
            key: 'status',
            render: (s) => {
                const st = STATUS[String(s || '').trim()] || { color: 'default', text: s || '-' };
                return <Tag color={st.color}>{st.text}</Tag>;
            },
        },
        {
            title: 'ครบกำหนด',
            dataIndex: 'dueDate',
            key: 'dueDate',
            responsive: ['md'],
            render: (d) => (d ? dayjs(d).format('DD/MM/YYYY') : '-'),
        },
    ];

    return (
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <div>
                <Title level={4} style={{ marginBottom: 4 }}>ประวัติการชำระเงิน</Title>
                <Text type="secondary">ยอดที่ชำระแล้วทั้งหมด {baht(totalPaid)} จาก {bills.length} บิล</Text>
            </div>

            {sorted.length === 0 ? (
                <Card>
                    <Empty image={<FileTextOutlined style={{ fontSize: 40, color: '#bfbfbf' }} />} description="ยังไม่มีบิลค่าเช่า" />
                </Card>
            ) : (
                <Table
                    rowKey={(b) => b._id}
                    columns={columns}
                    dataSource={sorted}
                    pagination={{ pageSize: 12, hideOnSinglePage: true }}
                    scroll={{ x: true }}
                    expandable={{
                        rowExpandable: (b) => Array.isArray(b.paymentHistory) && b.paymentHistory.length > 0,
                        expandedRowRender: (b) => <PaymentHistory paymentHistory={b.paymentHistory} />,
                    }}
                    onRow={(b) => ({
                        onDoubleClick: () => navigate(`/member/listbills/bills/${b.billId || b._id}`),
                    })}
                />
            )}
        </Space>
    );
};

export default History;
