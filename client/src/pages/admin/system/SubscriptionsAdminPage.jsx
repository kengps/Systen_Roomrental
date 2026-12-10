import { CrownOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, DatePicker, Form, Image, Input, Modal, Segmented, Select, Space, Tabs, Tag } from "antd";
import Table from "../../../components/common/ResponsiveTable"; // มือถือ = รายการการ์ด
import dayjs from "dayjs";
import { useState } from "react";
import { toast } from "react-toastify";
import PageHeader from "../../../components/common/PageHeader";
import { adminListOrders, adminListOwners, adminReviewOrder, adminSetOwnerPlan } from "../../../service/api/subscription";

const baht = (n) => (Number(n) || 0).toLocaleString("th-TH");
const thDate = (d) => (d ? new Date(d).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : "-");
const STATE = { active: "green", grace: "orange", expired: "red" };
const ORDER = { pending: ["gold", "รอตรวจ"], approved: ["green", "อนุมัติ"], rejected: ["red", "ไม่ผ่าน"], cancelled: ["default", "ยกเลิก"] };
const limit = (used, max) => `${baht(used)} / ${max === null || max === undefined ? "∞" : baht(max)}`;

export default function SubscriptionsAdminPage() {
    const qc = useQueryClient();
    const [orderStatus, setOrderStatus] = useState("pending");
    const [editing, setEditing] = useState(null);
    const [form] = Form.useForm();

    const owners = useQuery({ queryKey: ["sub-owners"], queryFn: adminListOwners });
    const orders = useQuery({ queryKey: ["sub-orders", orderStatus], queryFn: () => adminListOrders(orderStatus) });
    const plans = owners.data?.plans || [];
    const planName = (k) => plans.find((p) => p.key === k)?.name || k;
    const refresh = () => {
        qc.invalidateQueries({ queryKey: ["sub-owners"] });
        qc.invalidateQueries({ queryKey: ["sub-orders"] });
    };

    const review = useMutation({
        mutationFn: ({ id, action, note }) => adminReviewOrder(id, action, note),
        onSuccess: (r) => { toast.success(r?.message || "บันทึกแล้ว"); refresh(); },
        onError: (e) => toast.error(e.message),
    });
    const setPlan = useMutation({
        mutationFn: ({ id, body }) => adminSetOwnerPlan(id, body),
        onSuccess: () => { toast.success("บันทึกแล้ว"); setEditing(null); refresh(); },
        onError: (e) => toast.error(e.message),
    });

    const askReject = (o) => {
        let note = "";
        Modal.confirm({
            title: "ปฏิเสธคำสั่งซื้อ",
            content: <Input placeholder="เหตุผล (ส่งให้เจ้าของหอ)" onChange={(e) => { note = e.target.value; }} />,
            okText: "ปฏิเสธ", okButtonProps: { danger: true }, cancelText: "ปิด",
            onOk: () => review.mutateAsync({ id: o._id, action: "reject", note }),
        });
    };

    const orderCols = [
        { title: "วันที่", dataIndex: "createdAt", render: thDate, width: 110 },
        { title: "เจ้าของ", key: "o", render: (_, o) => <>{o.owner?.username}<div style={{ fontSize: 12, color: "#5B6478" }}>{o.owner?.signupInfo?.name} {o.owner?.signupInfo?.phone}</div></> },
        { title: "แพ็กเกจ", key: "p", render: (_, o) => `${planName(o.plan)} · ${o.cycle === "yearly" ? "รายปี" : "รายเดือน"}` },
        { title: "ยอด", dataIndex: "amount", align: "right", render: (v) => `฿${baht(v)}` },
        { title: "สลิป", key: "s", render: (_, o) => (o.slip?.url ? <Image src={o.slip.url} width={56} /> : "-") },
        { title: "หมายเหตุ", dataIndex: "note" },
        { title: "สถานะ", key: "st", render: (_, o) => <><Tag color={ORDER[o.status]?.[0]}>{ORDER[o.status]?.[1]}</Tag>{o.review?.periodEnd && <div style={{ fontSize: 12 }}>ถึง {thDate(o.review.periodEnd)}</div>}</> },
        {
            title: "", key: "a", render: (_, o) => (o.status === "pending" ? (
                <Space>
                    <Button size="small" type="primary" loading={review.isPending}
                        onClick={() => Modal.confirm({ title: `อนุมัติ ${planName(o.plan)} ให้ ${o.owner?.username}?`, content: `ยอด ฿${baht(o.amount)} — ตรวจสลิปแล้วว่าเงินเข้าจริง`, okText: "อนุมัติ", cancelText: "ปิด", onOk: () => review.mutateAsync({ id: o._id, action: "approve" }) })}>
                        อนุมัติ
                    </Button>
                    <Button size="small" danger onClick={() => askReject(o)}>ปฏิเสธ</Button>
                </Space>
            ) : null),
        },
    ];

    const ownerCols = [
        { title: "เจ้าของ", key: "u", render: (_, o) => <>{o.username}<div style={{ fontSize: 12, color: "#5B6478" }}>{o.name} {o.phone}</div></> },
        { title: "แพ็กเกจ", key: "p", render: (_, o) => <>{o.name}{o.pendingOrder && <Tag color="gold" style={{ marginLeft: 6 }}>มีคำสั่งรอตรวจ</Tag>}</> },
        { title: "สถานะ", key: "s", render: (_, o) => <Tag color={STATE[o.state]}>{o.state}</Tag> },
        { title: "หมดอายุ", key: "e", render: (_, o) => (o.endsAt ? `${thDate(o.endsAt)}${o.daysLeft != null ? ` (${o.daysLeft} วัน)` : ""}` : "ไม่หมดอายุ") },
        { title: "หอ", key: "a", render: (_, o) => limit(o.usage.apartments, o.limits.apartments) },
        { title: "ห้อง", key: "r", render: (_, o) => limit(o.usage.rooms, o.limits.rooms) },
        { title: "พนักงาน", key: "st", render: (_, o) => limit(o.usage.staff, o.limits.staff) },
        { title: "", key: "x", render: (_, o) => <Button size="small" onClick={() => { setEditing(o); form.setFieldsValue({ plan: o.plan, endsAt: o.endsAt ? dayjs(o.endsAt) : dayjs().add(1, "month"), cycle: o.cycle || "monthly" }); }}>ตั้งแพ็กเกจ</Button> },
    ];

    return (
        <div style={{ padding: "clamp(12px, 3vw, 32px)" }}>
            <PageHeader icon={<CrownOutlined />} title="แพ็กเกจลูกค้า" subtitle="ตรวจสลิปค่าแพ็กเกจ และตั้งแพ็กเกจให้เจ้าของหอ" />
            <Card>
                <Tabs items={[
                    {
                        key: "orders", label: "คำสั่งซื้อ",
                        children: (
                            <Space direction="vertical" style={{ width: "100%" }}>
                                <Segmented block value={orderStatus} onChange={setOrderStatus}
                                    options={[{ value: "pending", label: "รอตรวจ" }, { value: "approved", label: "อนุมัติ" }, { value: "rejected", label: "ไม่ผ่าน" }, { value: "all", label: "ทั้งหมด" }]} />
                                {orders.error ? <Alert type="error" showIcon message={orders.error.message} /> : (
                                    <Table rowKey="_id" size="small" loading={orders.isLoading} dataSource={orders.data || []} columns={orderCols} scroll={{ x: 900 }} />
                                )}
                            </Space>
                        ),
                    },
                    {
                        key: "owners", label: "เจ้าของหอ",
                        children: owners.error ? <Alert type="error" showIcon message={owners.error.message} /> : (
                            <Table rowKey="_id" size="small" loading={owners.isLoading} dataSource={owners.data?.owners || []} columns={ownerCols} scroll={{ x: 900 }} />
                        ),
                    },
                ]} />
            </Card>

            <Modal open={!!editing} title={`ตั้งแพ็กเกจ · ${editing?.username || ""}`} onCancel={() => setEditing(null)}
                okText="บันทึก" cancelText="ยกเลิก" confirmLoading={setPlan.isPending}
                onOk={async () => {
                    const v = await form.validateFields();
                    setPlan.mutate({ id: editing._id, body: { plan: v.plan, cycle: v.cycle, endsAt: v.endsAt?.endOf("day").toISOString() } });
                }} destroyOnClose>
                <Form form={form} layout="vertical">
                    <Form.Item name="plan" label="แพ็กเกจ" rules={[{ required: true }]}>
                        <Select options={plans.map((p) => ({ value: p.key, label: p.name }))} />
                    </Form.Item>
                    <Form.Item noStyle shouldUpdate={(a, b) => a.plan !== b.plan}>
                        {({ getFieldValue }) => getFieldValue("plan") !== "legacy" && (
                            <>
                                <Form.Item name="endsAt" label="ใช้ได้ถึง" rules={[{ required: true }]}><DatePicker /></Form.Item>
                                {getFieldValue("plan") !== "trial" && (
                                    <Form.Item name="cycle" label="รอบ"><Select options={[{ value: "monthly", label: "รายเดือน" }, { value: "yearly", label: "รายปี" }]} /></Form.Item>
                                )}
                            </>
                        )}
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
}
