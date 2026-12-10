import { CheckOutlined, CloseOutlined, CrownOutlined, StarFilled } from "@ant-design/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Descriptions, Empty, Form, Input, Modal, Progress, Segmented, Skeleton, Tag } from "antd";
import Table from "../../../components/common/ResponsiveTable"; // มือถือ = รายการการ์ด
import { useState } from "react";
import { toast } from "react-toastify";
import PageHeader from "../../../components/common/PageHeader";
import RepairImageUpload from "../../../components/repairs/RepairImageUpload";
import useSubscription from "../../../components/subscription/useSubscription";
import { cancelSubscriptionOrder, createSubscriptionOrder } from "../../../service/api/subscription";

const baht = (n) => (Number(n) || 0).toLocaleString("th-TH");
const thDate = (d) => (d ? new Date(d).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : "-");
const STATE = {
    active: { color: "green", text: "ใช้งานอยู่" },
    grace: { color: "orange", text: "หมดอายุ (ช่วงผ่อนผัน)" },
    expired: { color: "red", text: "หมดอายุ · ดูได้อย่างเดียว" },
};
const ORDER = {
    pending: { color: "gold", text: "รอตรวจ" },
    approved: { color: "green", text: "อนุมัติแล้ว" },
    rejected: { color: "red", text: "ไม่ผ่าน" },
    cancelled: { color: "default", text: "ยกเลิก" },
};
const limitText = (v, unit) => (v === null || v === undefined ? "ไม่จำกัด" : v === 0 ? "—" : `${baht(v)} ${unit}`);

const css = `
.sp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
.sp-plan { border: 1px solid #E6E8F0; border-radius: 16px; padding: 20px; background: #fff; display: flex; flex-direction: column; gap: 12px; position: relative; }
.sp-plan.rec { border: 2px solid #4F46E5; box-shadow: 0 6px 24px rgba(79,70,229,.12); }
.sp-plan.cur { background: #F7F8FC; }
.sp-badge { position: absolute; top: -12px; left: 20px; background: #4F46E5; color: #fff; font-size: 12px; font-weight: 600; padding: 2px 10px; border-radius: 999px; }
.sp-name { font-size: 18px; font-weight: 700; margin: 0; }
.sp-desc { color: #5B6478; font-size: 13px; min-height: 36px; }
.sp-price { font-size: 30px; font-weight: 700; line-height: 1.1; }
.sp-price small { font-size: 14px; font-weight: 500; color: #5B6478; }
.sp-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; font-size: 14px; }
.sp-list li { display: flex; gap: 8px; align-items: flex-start; }
.sp-yes { color: #15803D; } .sp-no { color: #CBD5E1; }
.sp-off { color: #94A3B8; }
`;

export default function SubscriptionPage() {
    const { data, isLoading, error } = useSubscription();
    const qc = useQueryClient();
    const [cycle, setCycle] = useState("monthly");
    const [buying, setBuying] = useState(null);
    const [form] = Form.useForm();

    const order = useMutation({
        mutationFn: createSubscriptionOrder,
        onSuccess: (r) => {
            toast.success(r?.message || "ส่งคำสั่งซื้อแล้ว");
            setBuying(null);
            form.resetFields();
            qc.invalidateQueries({ queryKey: ["subscription"] });
        },
        onError: (e) => toast.error(e.message),
    });
    const cancel = useMutation({
        mutationFn: cancelSubscriptionOrder,
        onSuccess: () => {
            toast.success("ยกเลิกคำสั่งซื้อแล้ว");
            qc.invalidateQueries({ queryKey: ["subscription"] });
        },
        onError: (e) => toast.error(e.message),
    });

    if (isLoading) return <div style={{ padding: "clamp(12px, 3vw, 32px)" }}><Skeleton active /></div>;
    if (error) return <div style={{ padding: "clamp(12px, 3vw, 32px)" }}><Alert type="error" showIcon message={error.message} /></div>;

    const { plans = [], usage = {}, limits = {}, featureLabels = {}, limitLabels = {}, payment = {}, orders = [] } = data;
    const pending = orders.find((o) => o.status === "pending");
    const featureKeys = Object.keys(featureLabels);
    const shown = plans.filter((p) => p.purchasable);
    const yearlySave = (p) => Math.max(0, p.price.monthly * 12 - p.price.yearly);

    const overFor = (p) => Object.entries(p.limits).filter(([k, max]) => max !== null && (usage[k] || 0) > max).map(([k]) => limitLabels[k]);

    const usageRow = (key, unit) => {
        const max = limits[key];
        const used = usage[key] || 0;
        const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
        return (
            <div key={key} style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                    <span>{limitLabels[key]}</span>
                    <span>{baht(used)} / {max === null || max === undefined ? "ไม่จำกัด" : `${baht(max)} ${unit}`}</span>
                </div>
                {max ? <Progress percent={pct} showInfo={false} size="small" status={used >= max ? "exception" : "normal"} /> : null}
            </div>
        );
    };

    return (
        <div style={{ padding: "clamp(12px, 3vw, 32px)" }}>
            <style>{css}</style>
            <PageHeader icon={<CrownOutlined />} title="แพ็กเกจ" subtitle="แพ็กเกจปัจจุบัน การใช้งาน และการต่ออายุ / อัปเกรด" />

            {!data.isOwner && (
                <Alert type="info" showIcon style={{ marginBottom: 16 }} message="เฉพาะเจ้าของหอเท่านั้นที่ซื้อหรือเปลี่ยนแพ็กเกจได้" />
            )}
            {data.state === "grace" && (
                <Alert type="warning" showIcon style={{ marginBottom: 16 }}
                    message={`แพ็กเกจหมดอายุแล้ว ยังใช้งานได้ตามปกติถึง ${thDate(data.graceEndsAt)} หลังจากนั้นจะดูข้อมูลได้อย่างเดียว`} />
            )}
            {data.state === "expired" && (
                <Alert type="error" showIcon style={{ marginBottom: 16 }}
                    message={data.plan === "trial" ? "หมดระยะทดลองใช้แล้ว ตอนนี้ดูข้อมูลได้อย่างเดียว เลือกแพ็กเกจด้านล่างเพื่อใช้งานต่อ ข้อมูลทั้งหมดยังอยู่ครบ" : "แพ็กเกจหมดอายุแล้ว ตอนนี้ดูข้อมูลได้อย่างเดียว ต่ออายุด้านล่างเพื่อใช้งานต่อ"} />
            )}

            <div className="sp-grid" style={{ marginBottom: 24 }}>
                <Card title="แพ็กเกจปัจจุบัน">
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                        <span style={{ fontSize: 22, fontWeight: 700 }}>{data.name}</span>
                        <Tag color={STATE[data.state]?.color}>{STATE[data.state]?.text}</Tag>
                    </div>
                    <div style={{ color: "#5B6478" }}>
                        {data.endsAt ? <>ใช้ได้ถึง <b>{thDate(data.endsAt)}</b>{data.daysLeft > 0 ? ` (อีก ${data.daysLeft} วัน)` : ""}</> : "ไม่มีวันหมดอายุ"}
                        {data.cycle && <> · รายจ่าย{data.cycle === "yearly" ? "ปี" : "เดือน"}</>}
                    </div>
                    {pending && <Alert type="info" showIcon style={{ marginTop: 12 }} message={`มีคำสั่งซื้อแพ็กเกจ${plans.find((p) => p.key === pending.plan)?.name || ""} รอตรวจสลิป`} />}
                </Card>
                <Card title="การใช้งาน">
                    {usageRow("apartments", "หอ")}
                    {usageRow("rooms", "ห้อง")}
                    {usageRow("staff", "บัญชี")}
                </Card>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
                <h2 style={{ margin: 0, fontSize: 20 }}>เลือกแพ็กเกจ</h2>
                <Segmented value={cycle} onChange={setCycle}
                    options={[{ value: "monthly", label: "รายเดือน" }, { value: "yearly", label: "รายปี (ประหยัด 2 เดือน)" }]} />
            </div>

            <div className="sp-grid" style={{ marginBottom: 24 }}>
                {shown.map((p) => {
                    const isCur = data.plan === p.key;
                    const over = overFor(p);
                    return (
                        <div key={p.key} className={`sp-plan${p.recommended ? " rec" : ""}${isCur ? " cur" : ""}`}>
                            {p.recommended && <span className="sp-badge"><StarFilled /> แนะนำ</span>}
                            <h3 className="sp-name">{p.name} {isCur && <Tag color="blue">ปัจจุบัน</Tag>}</h3>
                            <div className="sp-desc">{p.description}</div>
                            <div className="sp-price">
                                ฿{baht(p.price[cycle])} <small>/ {cycle === "yearly" ? "ปี" : "เดือน"}</small>
                                {cycle === "yearly" && yearlySave(p) > 0 && <div style={{ fontSize: 13, color: "#15803D", fontWeight: 600 }}>ประหยัด ฿{baht(yearlySave(p))}</div>}
                            </div>
                            <ul className="sp-list">
                                <li><CheckOutlined className="sp-yes" /> {limitText(p.limits.apartments, "หอ")}</li>
                                <li><CheckOutlined className="sp-yes" /> {limitText(p.limits.rooms, "ห้อง")}{p.limits.rooms !== null ? " (รวมทุกหอ)" : ""}</li>
                                <li>{p.limits.staff === 0 ? <CloseOutlined className="sp-no" /> : <CheckOutlined className="sp-yes" />}
                                    <span className={p.limits.staff === 0 ? "sp-off" : ""}>พนักงาน {limitText(p.limits.staff, "บัญชี")}</span></li>
                                <li><CheckOutlined className="sp-yes" /> ออกบิล ตรวจการชำระ สัญญา แจ้งซ่อม ประกาศ แจ้งเตือน Telegram</li>
                                {featureKeys.map((f) => (
                                    <li key={f}>
                                        {p.features[f] ? <CheckOutlined className="sp-yes" /> : <CloseOutlined className="sp-no" />}
                                        <span className={p.features[f] ? "" : "sp-off"}>{featureLabels[f]}{f === "paymentGateway" ? " (เร็ว ๆ นี้)" : ""}</span>
                                    </li>
                                ))}
                            </ul>
                            <div style={{ marginTop: "auto" }}>
                                {over.length > 0 && <div style={{ fontSize: 12, color: "#B45309", marginBottom: 6 }}>ใช้อยู่เกินแพ็กเกจนี้: {over.join(", ")}</div>}
                                <Button block type={p.recommended ? "primary" : "default"}
                                    disabled={!data.isOwner || !!pending || over.length > 0}
                                    onClick={() => setBuying(p)}>
                                    {isCur ? "ต่ออายุ" : "เลือกแพ็กเกจนี้"}
                                </Button>
                            </div>
                        </div>
                    );
                })}
            </div>

            <Card title="ประวัติคำสั่งซื้อ">
                {orders.length ? (
                    <Table rowKey="_id" size="small" pagination={false} dataSource={orders} scroll={{ x: 640 }}
                        columns={[
                            { title: "วันที่", dataIndex: "createdAt", render: thDate },
                            { title: "แพ็กเกจ", dataIndex: "plan", render: (v) => plans.find((p) => p.key === v)?.name || v },
                            { title: "รอบ", dataIndex: "cycle", render: (v) => (v === "yearly" ? "รายปี" : "รายเดือน") },
                            { title: "ยอด", dataIndex: "amount", align: "right", render: (v) => `฿${baht(v)}` },
                            { title: "สถานะ", dataIndex: "status", render: (v, o) => <><Tag color={ORDER[v]?.color}>{ORDER[v]?.text}</Tag>{o.review?.note ? <span style={{ fontSize: 12, color: "#5B6478" }}>{o.review.note}</span> : null}</> },
                            { title: "ใช้ได้ถึง", key: "end", render: (_, o) => (o.review?.periodEnd ? thDate(o.review.periodEnd) : "-") },
                            { title: "", key: "x", render: (_, o) => (o.status === "pending" && data.isOwner ? <Button size="small" danger loading={cancel.isPending} onClick={() => cancel.mutate(o._id)}>ยกเลิก</Button> : null) },
                        ]} />
                ) : <Empty description="ยังไม่มีคำสั่งซื้อ" />}
            </Card>

            <Modal open={!!buying} title={`ซื้อแพ็กเกจ${buying?.name || ""} (${cycle === "yearly" ? "รายปี" : "รายเดือน"})`}
                onCancel={() => setBuying(null)} okText="ส่งคำสั่งซื้อ" cancelText="ยกเลิก" confirmLoading={order.isPending}
                onOk={async () => {
                    const v = await form.validateFields();
                    order.mutate({ plan: buying.key, cycle, slip: v.slip?.[0], note: v.note });
                }} destroyOnClose>
                {buying && (
                    <>
                        <Descriptions column={1} bordered size="small" style={{ marginBottom: 16 }}>
                            <Descriptions.Item label="ยอดที่ต้องโอน"><b style={{ fontSize: 18 }}>฿{baht(buying.price[cycle])}</b></Descriptions.Item>
                            {payment.promptPay && <Descriptions.Item label="พร้อมเพย์">{payment.promptPay}</Descriptions.Item>}
                            {payment.accountNumber && <Descriptions.Item label="บัญชี">{payment.bankName} {payment.accountNumber}</Descriptions.Item>}
                            {payment.accountName && <Descriptions.Item label="ชื่อบัญชี">{payment.accountName}</Descriptions.Item>}
                            {payment.contact && <Descriptions.Item label="ติดต่อ">{payment.contact}</Descriptions.Item>}
                        </Descriptions>
                        {!payment.promptPay && !payment.accountNumber && (
                            <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="ผู้ให้บริการยังไม่ได้ตั้งบัญชีรับเงิน กรุณาติดต่อผู้ดูแลระบบ" />
                        )}
                        <Form form={form} layout="vertical">
                            <Form.Item name="slip" label="สลิปการโอนเงิน" rules={[{ required: true, message: "กรุณาแนบสลิป" }]}>
                                <RepairImageUpload max={1} />
                            </Form.Item>
                            <Form.Item name="note" label="หมายเหตุ (ถ้ามี)"><Input /></Form.Item>
                        </Form>
                        <div style={{ fontSize: 13, color: "#5B6478" }}>
                            เมื่อผู้ดูแลระบบตรวจสลิปแล้ว แพ็กเกจจะเปิดใช้ทันที{data.plan === buying.key && data.state === "active" ? " และต่อจากวันหมดอายุเดิม" : ""}
                        </div>
                    </>
                )}
            </Modal>
        </div>
    );
}
