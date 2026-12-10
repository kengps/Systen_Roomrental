import { PlusOutlined } from "@ant-design/icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    Alert,
    Button,
    Empty,
    Form,
    Input,
    InputNumber,
    Modal,
    Select,
    Skeleton,
    Tabs,
    Tag,
    Timeline,
} from "antd";
import Table from "../../../../components/common/ResponsiveTable"; // มือถือ = รายการการ์ด
import dayjs from "dayjs";
import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { addRoomHistory, getRoomHistory } from "../../../../service/api/rooms";
import ChangeTag from "../../../../components/common/ChangeTag";

const TH_MONTH = ["", "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const TH_MONTH_FULL = ["", "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const FIELD = { water: "มิเตอร์น้ำ", electric: "มิเตอร์ไฟ", rent: "ค่าเช่า" };
const n = (v) => (v === null || v === undefined || v === "" ? "-" : Number(v).toLocaleString("th-TH"));
const fmtAt = (d) => (d ? `${dayjs(d).format("D")} ${TH_MONTH[dayjs(d).month() + 1]} ${dayjs(d).year() + 543} · ${dayjs(d).format("HH:mm")} น.` : "");

const EVENT_TEXT = {
    move_in: { color: "green", label: "ย้ายเข้า" },
    move_out: { color: "red", label: "ย้ายออก" },
    room_change: { color: "purple", label: "ย้ายห้อง" },
    rent_change: { color: "blue", label: "เปลี่ยนค่าเช่า" },
    rent_correction: { color: "orange", label: "แก้ค่าเช่าในบิล" },
    meter_reading: { color: "cyan", label: "บันทึกมิเตอร์" },
    meter_correction: { color: "orange", label: "แก้เลขมิเตอร์" },
    meter_set: { color: "geekblue", label: "ตั้งเลขมิเตอร์" },
    manual: { color: "default", label: "กรอกย้อนหลัง" },
};

const eventDetail = (e) => {
    switch (e.type) {
        case "move_in":
        case "move_out":
            return e.tenantName || "";
        case "room_change":
            return `${e.tenantName || ""} ${e.note ? `· ${e.note}` : ""}`;
        case "manual": {
            const d = e.data || {};
            const parts = [];
            if (d.tenantName) parts.push(d.tenantName);
            if (d.rent != null) parts.push(`ค่าเช่า ${n(d.rent)}`);
            if (d.water?.current != null) parts.push(`น้ำ ${n(d.water.previous)} → ${n(d.water.current)}`);
            if (d.electric?.current != null) parts.push(`ไฟ ${n(d.electric.previous)} → ${n(d.electric.current)}`);
            return `${TH_MONTH_FULL[e.month]} ${e.year}: ${parts.join(" · ")}${e.note ? ` (${e.note})` : ""}`;
        }
        default:
            return `${FIELD[e.field] || ""} ${n(e.from)} → ${n(e.to)}${e.note ? ` · ${e.note}` : ""}`;
    }
};

const used = (v) => (v && v.previous !== null && v.previous !== undefined && v.current !== null && v.current !== undefined ? Number(v.current) - Number(v.previous) : null);
const Meter = ({ v, prev, corrections }) => (
    <div>
        <span style={{ whiteSpace: "nowrap" }}>{v ? `${n(v.previous)} → ${n(v.current)}` : "-"}</span>
        {used(v) !== null && (
            <div style={{ fontSize: 12, color: "#5B6478", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                ใช้ {n(used(v))} หน่วย
                {used(prev) !== null && <ChangeTag cur={used(v)} prev={used(prev)} unit="หน่วย" size={11} />}
            </div>
        )}
        {corrections?.map((c) => (
            <div key={c._id} style={{ fontSize: 12, color: "#B45309", whiteSpace: "nowrap" }}>
                แก้จาก {n(c.from)} เป็น {n(c.to)}
            </div>
        ))}
    </div>
);

export default function RoomHistoryView({ rooms = [], roomId, onRoomChange }) {
    const [manualOpen, setManualOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form] = Form.useForm();
    const qc = useQueryClient();

    const { data, isLoading, isError, error } = useQuery({
        queryKey: ["roomHistory", roomId],
        queryFn: () => getRoomHistory(roomId),
        enabled: !!roomId,
    });

    const roomOptions = useMemo(() => {
        const byFloor = new Map();
        [...rooms]
            .sort((a, b) => (a.floor ?? 0) - (b.floor ?? 0)
                || String(a.roomNumber).localeCompare(String(b.roomNumber), "th", { numeric: true }))
            .forEach((r) => {
                const k = r.floor ?? "-";
                if (!byFloor.has(k)) byFloor.set(k, []);
                byFloor.get(k).push({ value: r._id, label: `ห้อง ${r.roomNumber}${r.status === "unavailable" ? "" : " (ว่าง)"}` });
            });
        return [...byFloor.entries()].map(([floor, options]) => ({ label: `ชั้น ${floor}`, options }));
    }, [rooms]);

    // เดือนก่อนหน้า (ตามลำดับเดือนจริง) ไว้เทียบการใช้น้ำ-ไฟ
    const byKey = new Map((data?.months || []).map((r) => [r.key, r]));
    const prevOf = (r) => byKey.get(r.key - 1);

    const columns = [
        {
            title: "เดือน", key: "month", width: 110,
            render: (_, r) => <strong style={{ whiteSpace: "nowrap" }}>{TH_MONTH[r.month]} {r.year}</strong>,
        },
        {
            title: "ผู้เช่า", key: "tenants",
            render: (_, r) => (r.tenants.length ? r.tenants.join(", ") : <span style={{ color: "#94A3B8" }}>ว่าง</span>),
        },
        {
            title: "ค่าเช่า (บาท)", key: "rent", align: "right",
            render: (_, r) => (
                <div style={{ whiteSpace: "nowrap" }}>
                    {r.rentFrom != null ? `${n(r.rentFrom)} → ${n(r.rentTo ?? r.rent)}` : n(r.rent)}
                    {r.rentEstimated && <div style={{ fontSize: 11, color: "#94A3B8" }}>ยังไม่มีบิล</div>}
                    {r.corrections.filter((c) => c.field === "rent").map((c) => (
                        <div key={c._id} style={{ fontSize: 12, color: "#B45309" }}>แก้จาก {n(c.from)} เป็น {n(c.to)}</div>
                    ))}
                </div>
            ),
        },
        {
            title: "มิเตอร์น้ำ", key: "water",
            render: (_, r) => <Meter v={r.water} prev={prevOf(r)?.water} corrections={r.corrections.filter((c) => c.field === "water")} />,
        },
        {
            title: "มิเตอร์ไฟ", key: "electric",
            render: (_, r) => <Meter v={r.electric} prev={prevOf(r)?.electric} corrections={r.corrections.filter((c) => c.field === "electric")} />,
        },
        {
            title: "ที่มา", key: "source", width: 90,
            render: (_, r) => (r.bill
                ? <Tag color="blue" title={r.bill.billNumber}>บิล</Tag>
                : r.source === "reading" ? <Tag color="cyan">มิเตอร์</Tag>
                    : r.source === "manual" ? <Tag>กรอกเอง</Tag> : <Tag color="default">-</Tag>),
        },
    ];

    const saveManual = async () => {
        const v = await form.validateFields();
        setSaving(true);
        try {
            await addRoomHistory(roomId, {
                month: v.month,
                year: v.year,
                tenantName: v.tenantName,
                rent: v.rent,
                water: { previous: v.waterPrev, current: v.waterCur },
                electric: { previous: v.elecPrev, current: v.elecCur },
                note: v.note,
            });
            toast.success("บันทึกข้อมูลย้อนหลังแล้ว");
            setManualOpen(false);
            form.resetFields();
            qc.invalidateQueries({ queryKey: ["roomHistory", roomId] });
        } catch (e) {
            toast.error(e?.message || "บันทึกไม่สำเร็จ");
        } finally {
            setSaving(false);
        }
    };

    const nowBE = dayjs().year() + 543;

    return (
        <div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
                <Select
                    showSearch
                    style={{ minWidth: 220 }}
                    value={roomId || undefined}
                    onChange={onRoomChange}
                    options={roomOptions}
                    optionFilterProp="label"
                    placeholder="เลือกห้อง"
                />
                {data?.room && (
                    <span style={{ color: "#5B6478" }}>
                        ชั้น {data.room.floor ?? "-"} · ค่าเช่าปัจจุบัน {n(data.room.price)} บาท
                        {data.currentTenants?.length ? ` · ผู้เช่าปัจจุบัน: ${data.currentTenants.join(", ")}` : " · ห้องว่าง"}
                    </span>
                )}
                <Button icon={<PlusOutlined />} style={{ marginLeft: "auto" }} disabled={!roomId} onClick={() => setManualOpen(true)}>
                    เพิ่มข้อมูลย้อนหลัง
                </Button>
            </div>

            {!roomId ? (
                <Empty description="เลือกห้องเพื่อดูประวัติ" />
            ) : isLoading ? (
                <Skeleton active paragraph={{ rows: 6 }} />
            ) : isError ? (
                <Alert type="error" showIcon message={error?.message || "โหลดประวัติห้องไม่สำเร็จ"} />
            ) : (
                <Tabs
                    items={[
                        {
                            key: "months",
                            label: "รายเดือน",
                            children: data?.months?.length ? (
                                <Table
                                    rowKey="key"
                                    size="small"
                                    columns={columns}
                                    dataSource={data.months}
                                    pagination={{ pageSize: 12, hideOnSinglePage: true }}
                                    scroll={{ x: 760 }}
                                />
                            ) : (
                                <Empty description="ยังไม่มีประวัติของห้องนี้" />
                            ),
                        },
                        {
                            key: "log",
                            label: `บันทึกการเปลี่ยนแปลง${data?.events?.length ? ` (${data.events.length})` : ""}`,
                            children: data?.events?.length ? (
                                <Timeline
                                    style={{ marginTop: 8 }}
                                    items={data.events.map((e) => ({
                                        color: EVENT_TEXT[e.type]?.color === "default" ? "gray" : EVENT_TEXT[e.type]?.color,
                                        children: (
                                            <div>
                                                <Tag color={EVENT_TEXT[e.type]?.color}>{EVENT_TEXT[e.type]?.label || e.type}</Tag>
                                                <span>{eventDetail(e)}</span>
                                                <div style={{ fontSize: 12, color: "#94A3B8", marginTop: 2 }}>
                                                    {fmtAt(e.at)}{e.by ? ` · โดย ${e.by}` : ""}
                                                </div>
                                            </div>
                                        ),
                                    }))}
                                />
                            ) : (
                                <Empty description="ยังไม่มีการเปลี่ยนแปลงที่บันทึกไว้" />
                            ),
                        },
                    ]}
                />
            )}

            <Alert
                type="info"
                showIcon
                style={{ marginTop: 12 }}
                message="ตัวเลขแต่ละเดือนมาจากบิลและเลขมิเตอร์ของเดือนนั้น การเปลี่ยนแปลงจะบันทึกอัตโนมัติตั้งแต่วันที่เพิ่มฟีเจอร์นี้ เดือนก่อนหน้าที่ไม่มีบิลกรอกย้อนหลังได้"
            />

            <Modal
                open={manualOpen}
                onCancel={() => setManualOpen(false)}
                onOk={saveManual}
                confirmLoading={saving}
                okText="บันทึก"
                cancelText="ยกเลิก"
                title="เพิ่มข้อมูลย้อนหลัง"
                destroyOnClose
            >
                <Form form={form} layout="vertical" initialValues={{ month: dayjs().month() + 1, year: nowBE }}>
                    <div style={{ display: "flex", gap: 12 }}>
                        <Form.Item name="month" label="เดือน" rules={[{ required: true }]} style={{ flex: 1 }}>
                            <Select options={TH_MONTH_FULL.slice(1).map((m, i) => ({ value: i + 1, label: m }))} />
                        </Form.Item>
                        <Form.Item name="year" label="ปี (พ.ศ.)" rules={[{ required: true }]} style={{ flex: 1 }}>
                            <InputNumber min={2500} max={nowBE} style={{ width: "100%" }} />
                        </Form.Item>
                    </div>
                    <Form.Item name="tenantName" label="ผู้เช่า">
                        <Input placeholder="ชื่อผู้เช่าในเดือนนั้น" />
                    </Form.Item>
                    <Form.Item name="rent" label="ค่าเช่า (บาท)">
                        <InputNumber min={0} style={{ width: "100%" }} />
                    </Form.Item>
                    <div style={{ display: "flex", gap: 12 }}>
                        <Form.Item name="waterPrev" label="มิเตอร์น้ำ เลขเดิม" style={{ flex: 1 }}><InputNumber min={0} style={{ width: "100%" }} /></Form.Item>
                        <Form.Item name="waterCur" label="มิเตอร์น้ำ เลขใหม่" style={{ flex: 1 }}><InputNumber min={0} style={{ width: "100%" }} /></Form.Item>
                    </div>
                    <div style={{ display: "flex", gap: 12 }}>
                        <Form.Item name="elecPrev" label="มิเตอร์ไฟ เลขเดิม" style={{ flex: 1 }}><InputNumber min={0} style={{ width: "100%" }} /></Form.Item>
                        <Form.Item name="elecCur" label="มิเตอร์ไฟ เลขใหม่" style={{ flex: 1 }}><InputNumber min={0} style={{ width: "100%" }} /></Form.Item>
                    </div>
                    <Form.Item name="note" label="หมายเหตุ">
                        <Input />
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
}
