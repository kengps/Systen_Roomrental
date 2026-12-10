import { FileDoneOutlined, PrinterOutlined, ReloadOutlined, StopOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    Alert,
    Button,
    Card,
    DatePicker,
    Form,
    Input,
    InputNumber,
    Modal,
    Radio,
    Segmented,
    Space,
    Tag,
    Tooltip,
} from "antd";
import Table from "../../../components/common/ResponsiveTable"; // มือถือ = รายการการ์ด
import dayjs from "dayjs";
import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import PageHeader from "../../../components/common/PageHeader";
import { createContract, endContract, getContract, getContractSettings, listContracts, renewContract, saveContractSettings } from "../../../service/api/contracts";
import persistMiddleware from "../../../service/zustand/middleware/persistMiddleware";

const TH_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const TH_MONTH_FULL = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const thDate = (d) => (d ? `${dayjs(d).date()} ${TH_MONTH[dayjs(d).month()]} ${dayjs(d).year() + 543}` : "-");
const thDateFull = (d) => (d ? `${dayjs(d).date()} ${TH_MONTH_FULL[dayjs(d).month()]} พ.ศ. ${dayjs(d).year() + 543}` : "-");
const baht = (n) => (Number(n) || 0).toLocaleString("th-TH");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

const STATE = {
    active: { color: "green", label: "ใช้งานอยู่" },
    expiring: { color: "orange", label: "ใกล้ครบกำหนด" },
    continuing: { color: "geekblue", label: "ต่อเนื่อง (ครบระยะแล้ว)" },
    expired: { color: "red", label: "หมดอายุ (ยังไม่ต่อ)" },
    renewed: { color: "blue", label: "ต่อสัญญาแล้ว" },
    ended: { color: "default", label: "สิ้นสุดแล้ว" },
    cancelled: { color: "default", label: "ยกเลิก" },
};

const tenantName = (c) => c.snapshot?.tenantName
    || `${c.tenant?.prefix || ""} ${c.tenant?.firstName || ""} ${c.tenant?.lastName || ""}`.trim();

function printContract(c) {
    const apt = c.apartmentId || {};
    const address = [apt.addressLine, apt.tambon, apt.amphure, apt.province, apt.zipCode].filter(Boolean).join(" ");
    const w = window.open("", "_blank");
    if (!w) {
        toast.error("เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาตป๊อปอัป");
        return;
    }
    w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>สัญญาเช่า ${esc(c.contractNumber)}</title>
<style>
  @page { size: A4; margin: 20mm; }
  body { font-family: "Sarabun", "TH Sarabun New", "Noto Sans Thai", sans-serif; font-size: 16px; line-height: 1.8; color: #111; max-width: 760px; margin: 0 auto; padding: 24px; }
  h1 { text-align: center; font-size: 22px; margin: 0 0 4px; }
  .sub { text-align: center; color: #444; margin-bottom: 24px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 20px; }
  td { border: 1px solid #999; padding: 6px 10px; vertical-align: top; }
  td:first-child { width: 34%; background: #f5f5f5; }
  .terms { white-space: pre-wrap; }
  .sign { display: flex; justify-content: space-between; margin-top: 64px; gap: 40px; }
  .sign div { flex: 1; text-align: center; }
  .line { border-bottom: 1px dotted #000; height: 40px; margin-bottom: 6px; }
  @media print { .noprint { display: none; } body { padding: 0; } }
</style></head><body>
<div class="noprint" style="text-align:right;margin-bottom:12px"><button onclick="window.print()">พิมพ์ / บันทึกเป็น PDF</button></div>
<h1>สัญญาเช่าห้องพัก</h1>
<div class="sub">${esc(apt.apartmentName || "")}${address ? `<br>${esc(address)}` : ""}</div>
<p>สัญญาเลขที่ <b>${esc(c.contractNumber)}</b> ทำขึ้นเมื่อวันที่ ${esc(thDateFull(c.createdAt))}
${c.renewedFrom ? ` (ต่อจากสัญญาเลขที่ ${esc(c.renewedFrom.contractNumber)})` : ""}</p>
<table>
  <tr><td>ผู้เช่า</td><td>${esc(tenantName(c))}</td></tr>
  ${c.snapshot?.nationalId ? `<tr><td>เลขบัตรประชาชน</td><td>${esc(c.snapshot.nationalId)}</td></tr>` : ""}
  ${c.snapshot?.phone ? `<tr><td>เบอร์โทร</td><td>${esc(c.snapshot.phone)}</td></tr>` : ""}
  ${c.snapshot?.address ? `<tr><td>ที่อยู่ตามบัตร</td><td>${esc(c.snapshot.address)}</td></tr>` : ""}
  <tr><td>ห้องเช่า</td><td>ห้อง ${esc(c.snapshot?.roomNumber || c.room?.roomNumber || "-")} ชั้น ${esc(c.snapshot?.floor ?? c.room?.floor ?? "-")}</td></tr>
  <tr><td>ระยะเวลาเช่า</td><td>${esc(c.durationMonths || "-")} เดือน ตั้งแต่วันที่ ${esc(thDateFull(c.startDate))} ถึงวันที่ ${esc(thDateFull(c.endDate))}</td></tr>
  <tr><td>ค่าเช่ารายเดือน</td><td>${esc(baht(c.monthlyRent))} บาท</td></tr>
  <tr><td>เงินประกัน / มัดจำ</td><td>${esc(baht(c.deposit))} บาท</td></tr>
</table>
<p>${c.afterEnd === "renew"
        ? "เมื่อครบกำหนดตามสัญญานี้ หากประสงค์จะเช่าต่อ คู่สัญญาจะทำสัญญาฉบับใหม่"
        : "เมื่อครบกำหนดตามสัญญานี้ สัญญานี้มีผลต่อเนื่องไปเป็นรายเดือนตามเงื่อนไขเดิม จนกว่าฝ่ายใดฝ่ายหนึ่งจะบอกเลิก โดยผู้เช่าย้ายออกได้โดยไม่ถือว่าผิดสัญญา"}</p>
${c.terms ? `<p><b>ข้อตกลงและเงื่อนไข</b></p><div class="terms">${esc(c.terms)}</div>` : ""}
${c.remarks ? `<p><b>หมายเหตุ</b> ${esc(c.remarks)}</p>` : ""}
<p>คู่สัญญาทั้งสองฝ่ายได้อ่านและเข้าใจข้อความในสัญญานี้โดยตลอดแล้ว จึงลงลายมือชื่อไว้เป็นสำคัญ</p>
<div class="sign">
  <div><div class="line"></div>ผู้ให้เช่า<br>(..................................................)</div>
  <div><div class="line"></div>ผู้เช่า<br>(${esc(tenantName(c))})</div>
</div>
<div class="sign" style="margin-top:40px">
  <div><div class="line"></div>พยาน</div>
  <div><div class="line"></div>พยาน</div>
</div>
</body></html>`);
    w.document.close();
}

export default function RentalContractPage() {
    const { currentApartmentId } = persistMiddleware();
    const qc = useQueryClient();
    const [state, setState] = useState(() => sessionStorage.getItem("ct-state") || "current");
    const [q, setQ] = useState("");
    const [renewing, setRenewing] = useState(null);
    const [ending, setEnding] = useState(null);
    const [renewForm] = Form.useForm();
    const [endForm] = Form.useForm();

    const { data, isLoading, error } = useQuery({
        queryKey: ["contracts", currentApartmentId],
        queryFn: () => listContracts(currentApartmentId, "all"),
        enabled: !!currentApartmentId,
    });
    const all = data?.list || [];

    const settingsQ = useQuery({
        queryKey: ["contract-settings", currentApartmentId],
        queryFn: () => getContractSettings(currentApartmentId),
        enabled: !!currentApartmentId,
    });
    const [draft, setDraft] = useState(null);
    const settings = draft || settingsQ.data;
    const settingsDirty = !!draft && settingsQ.data && draft.afterEnd !== settingsQ.data.afterEnd;
    const saveSettings = useMutation({
        mutationFn: () => saveContractSettings({ apartmentId: currentApartmentId, afterEnd: draft.afterEnd }),
        onSuccess: (r) => {
            toast.success(r?.message || "บันทึกแล้ว");
            setDraft(null);
            qc.invalidateQueries({ queryKey: ["contract-settings", currentApartmentId] });
            qc.invalidateQueries({ queryKey: ["contracts", currentApartmentId] });
        },
        onError: (e) => toast.error(e.message),
    });
    const counts = data?.counts || {};

    const list = useMemo(() => {
        const s = q.trim().toLowerCase();
        return all
            .filter((c) => (state === "all" ? true
                : state === "current" ? ["active", "expiring", "expired", "continuing"].includes(c.state)
                    : state === "closed" ? ["renewed", "ended", "cancelled"].includes(c.state)
                        : c.state === state))
            .filter((c) => !s || `${c.contractNumber} ${tenantName(c)} ${c.snapshot?.roomNumber || c.room?.roomNumber || ""}`.toLowerCase().includes(s));
    }, [all, state, q]);

    // ผู้เช่าที่ยังเช่าอยู่ แต่สัญญาล่าสุดถูกปิดไปแล้ว (ไม่มีฉบับใช้งาน)
    const hasActive = useMemo(() => new Set(all.filter((c) => c.status === "active").map((c) => String(c.tenant?._id))), [all]);

    const refresh = () => qc.invalidateQueries({ queryKey: ["contracts", currentApartmentId] });

    const renew = useMutation({
        mutationFn: (v) => (renewing?.newFor
            ? createContract(renewing.tenant._id, v)
            : renewContract(renewing._id, v)),
        onSuccess: (r) => {
            toast.success(r?.message || "บันทึกแล้ว");
            setRenewing(null);
            refresh();
            qc.invalidateQueries({ queryKey: ["listRoom"] });
        },
        onError: (e) => toast.error(e.message),
    });

    const end = useMutation({
        mutationFn: (v) => endContract(ending._id, v),
        onSuccess: (r) => {
            toast.success(r?.message || "บันทึกแล้ว");
            setEnding(null);
            refresh();
        },
        onError: (e) => toast.error(e.message),
    });

    const openRenew = (c, newFor = false) => {
        setRenewing({ ...c, newFor });
        const start = newFor ? dayjs() : dayjs(c.endDate).add(1, "day");
        renewForm.setFieldsValue({
            startDate: start,
            months: c.durationMonths || 12,
            monthlyRent: c.room?.price ?? c.monthlyRent,
            deposit: c.deposit,
            terms: c.terms,
            remarks: "",
        });
    };

    const doPrint = async (c) => {
        try {
            printContract(await getContract(c._id));
        } catch (e) {
            toast.error(e.message);
        }
    };

    const columns = [
        { title: "เลขที่สัญญา", dataIndex: "contractNumber", width: 150, render: (v, c) => <span>{v}{c.backfilled && <Tooltip title={c.remarks || "สร้างจากข้อมูลผู้เช่าเดิม"}><Tag style={{ marginLeft: 6 }}>ย้อนหลัง</Tag></Tooltip>}</span> },
        { title: "ห้อง", key: "room", width: 80, render: (_, c) => c.snapshot?.roomNumber || c.room?.roomNumber || "-" },
        { title: "ผู้เช่า", key: "tenant", render: (_, c) => tenantName(c) },
        { title: "เริ่ม", dataIndex: "startDate", width: 110, render: thDate },
        { title: "สิ้นสุด", dataIndex: "endDate", width: 110, render: thDate },
        {
            title: "เหลือ", key: "left", width: 90, align: "right",
            render: (_, c) => (c.state === "continuing" ? <span style={{ color: "#4F46E5" }}>ครบแล้ว</span>
                : ["active", "expiring", "expired"].includes(c.state)
                ? <span style={{ color: c.daysLeft < 0 ? "#DC2626" : c.daysLeft <= 30 ? "#D97706" : undefined }}>
                    {c.daysLeft < 0 ? `เกิน ${-c.daysLeft} วัน` : `${c.daysLeft} วัน`}
                </span>
                : "-"),
        },
        { title: "ค่าเช่า", dataIndex: "monthlyRent", width: 100, align: "right", render: baht },
        { title: "มัดจำ", dataIndex: "deposit", width: 100, align: "right", render: baht },
        { title: "สถานะ", key: "state", width: 140, render: (_, c) => <Tag color={STATE[c.state]?.color}>{STATE[c.state]?.label || c.state}</Tag> },
        {
            title: "", key: "act", width: 220, fixed: "right",
            render: (_, c) => {
                const live = c.status === "active";
                const canNew = !live && c.tenant?.tenancyStatus === "renting" && !hasActive.has(String(c.tenant?._id))
                    && c.status !== "renewed";
                return (
                    <Space size={4} wrap>
                        {live && <Button size="small" type="primary" icon={<ReloadOutlined />} onClick={() => openRenew(c)}>ต่อสัญญา</Button>}
                        {canNew && <Button size="small" icon={<FileDoneOutlined />} onClick={() => openRenew(c, true)}>ทำสัญญาใหม่</Button>}
                        <Tooltip title="พิมพ์ / PDF"><Button size="small" icon={<PrinterOutlined />} onClick={() => doPrint(c)} /></Tooltip>
                        {live && <Tooltip title="สิ้นสุด / ยกเลิกสัญญา"><Button size="small" danger icon={<StopOutlined />} onClick={() => { setEnding(c); endForm.setFieldsValue({ mode: "end", reason: "", at: dayjs() }); }} /></Tooltip>}
                    </Space>
                );
            },
        },
    ];

    const tabs = [
        { value: "current", label: `ใช้งานอยู่ (${(counts.active || 0) + (counts.expiring || 0) + (counts.expired || 0) + (counts.continuing || 0)})` },
        { value: "expiring", label: `ใกล้ครบกำหนด ≤30 วัน (${counts.expiring || 0})` },
        ...(settings?.afterEnd === "renew" || counts.expired
            ? [{ value: "expired", label: `หมดอายุ (${counts.expired || 0})` }]
            : [{ value: "continuing", label: `ต่อเนื่อง (${counts.continuing || 0})` }]),
        { value: "closed", label: `ปิดแล้ว (${(counts.renewed || 0) + (counts.ended || 0) + (counts.cancelled || 0)})` },
        { value: "all", label: `ทั้งหมด (${counts.all || 0})` },
    ];

    return (
        <div style={{ padding: "clamp(12px, 3vw, 32px)" }}>
            <PageHeader
                icon={<FileDoneOutlined />}
                title="สัญญาเช่า"
                subtitle="สัญญาเปิดอัตโนมัติเมื่อเพิ่มผู้เช่า ตั้งได้ว่าครบระยะแล้วสัญญาต่อเนื่องหรือต้องทำฉบับใหม่ พิมพ์ และติดตามสัญญา"
            />
            {!currentApartmentId ? <Alert type="info" showIcon message="กรุณาเลือกหอพักก่อน" /> : (
                <>
                <Card size="small" style={{ marginBottom: 16 }} title="เมื่อครบระยะสัญญา">
                    {settings ? (
                        <Space wrap size={16} align="center" style={{ width: "100%" }}>
                            <Radio.Group value={settings.afterEnd} onChange={(e) => setDraft({ afterEnd: e.target.value })}>
                                <Radio value="continue">สัญญาเดิมมีผลต่อเนื่อง ย้ายออกได้ทุกเมื่อ</Radio>
                                <Radio value="renew">ต้องต่อสัญญาฉบับใหม่</Radio>
                            </Radio.Group>
                            <Button type="primary" disabled={!settingsDirty} loading={saveSettings.isPending} onClick={() => saveSettings.mutate()}>บันทึก</Button>
                            <span style={{ color: "#5B6478", fontSize: 13 }}>
                                {settings.afterEnd === "continue"
                                    ? "ครบระยะแล้วไม่ต้องทำสัญญาใหม่ สถานะเป็น ต่อเนื่อง ผู้เช่าอยู่ต่อหรือย้ายออกเมื่อไหร่ก็ได้ (ระยะสัญญาใช้เป็นระยะเช่าขั้นต่ำ)"
                                    : "สัญญาที่ครบกำหนดจะอยู่ในแท็บ หมดอายุ จนกว่าจะกดต่อสัญญาหรือสิ้นสุดสัญญา และเตือนผู้เช่าล่วงหน้า 30 / 7 วัน"}
                            </span>
                        </Space>
                    ) : <span style={{ color: "#5B6478" }}>กำลังโหลด…</span>}
                </Card>
                <Card>
                    <Space direction="vertical" size={12} style={{ width: "100%" }}>
                        <div style={{ overflowX: "auto" }}>
                            <Segmented block value={state} options={tabs}
                                onChange={(v) => { setState(v); sessionStorage.setItem("ct-state", v); }} />
                        </div>
                        <Input.Search allowClear placeholder="ค้นหาเลขที่สัญญา ห้อง หรือชื่อผู้เช่า" style={{ maxWidth: 340 }}
                            value={q} onChange={(e) => setQ(e.target.value)} />
                        {error ? <Alert type="error" showIcon message={error.message} /> : (
                            <Table rowKey="_id" size="middle" loading={isLoading} columns={columns} dataSource={list}
                                scroll={{ x: 1150 }} pagination={{ pageSize: 20, hideOnSinglePage: true }}
                                locale={{ emptyText: "ไม่มีสัญญาในหมวดนี้" }} />
                        )}
                    </Space>
                </Card>
                </>
            )}

            <Modal
                open={!!renewing}
                title={renewing?.newFor ? `ทำสัญญาใหม่ · ห้อง ${renewing?.snapshot?.roomNumber || ""}` : `ต่อสัญญา ${renewing?.contractNumber || ""}`}
                onCancel={() => setRenewing(null)}
                okText={renewing?.newFor ? "สร้างสัญญา" : "ต่อสัญญา"}
                cancelText="ยกเลิก"
                confirmLoading={renew.isPending}
                onOk={async () => {
                    const v = await renewForm.validateFields();
                    renew.mutate({ ...v, startDate: v.startDate.format("YYYY-MM-DD") });
                }}
                destroyOnClose
            >
                {renewing && (
                    <Form form={renewForm} layout="vertical">
                        <Alert type="info" showIcon style={{ marginBottom: 12 }}
                            message={`${tenantName(renewing)} · สัญญาเดิม ${thDate(renewing.startDate)} – ${thDate(renewing.endDate)} · ค่าเช่า ${baht(renewing.monthlyRent)} บาท`} />
                        <Space size={12} style={{ display: "flex" }} wrap>
                            <Form.Item name="startDate" label="วันเริ่มสัญญาใหม่" rules={[{ required: true }]}>
                                <DatePicker format={(d) => thDate(d)} />
                            </Form.Item>
                            <Form.Item name="months" label="ระยะเวลา (เดือน)" rules={[{ required: true }]}>
                                <InputNumber min={1} max={120} />
                            </Form.Item>
                        </Space>
                        <Space size={12} style={{ display: "flex" }} wrap>
                            <Form.Item name="monthlyRent" label="ค่าเช่ารายเดือน (บาท)" rules={[{ required: true }]}
                                extra="ถ้าเปลี่ยน ค่าเช่าของห้องจะปรับตาม และบันทึกลงประวัติห้อง">
                                <InputNumber min={0} style={{ width: 180 }} />
                            </Form.Item>
                            <Form.Item name="deposit" label="มัดจำ (บาท)">
                                <InputNumber min={0} style={{ width: 160 }} />
                            </Form.Item>
                        </Space>
                        <Form.Item name="terms" label="ข้อตกลงและเงื่อนไข">
                            <Input.TextArea rows={4} placeholder="เช่น ห้ามเลี้ยงสัตว์, แจ้งย้ายออกล่วงหน้า 30 วัน" />
                        </Form.Item>
                        <Form.Item name="remarks" label="หมายเหตุ">
                            <Input />
                        </Form.Item>
                    </Form>
                )}
            </Modal>

            <Modal
                open={!!ending}
                title={`สิ้นสุดสัญญา ${ending?.contractNumber || ""}`}
                onCancel={() => setEnding(null)}
                okText="ยืนยัน"
                okButtonProps={{ danger: true }}
                cancelText="ปิด"
                confirmLoading={end.isPending}
                onOk={async () => {
                    const v = await endForm.validateFields();
                    end.mutate(v.mode === "cancel" ? { cancel: true } : { reason: v.reason, at: v.at?.format("YYYY-MM-DD") });
                }}
                destroyOnClose
            >
                <Form form={endForm} layout="vertical">
                    <Form.Item name="mode">
                        <Radio.Group>
                            <Space direction="vertical">
                                <Radio value="end">สิ้นสุดสัญญา (ยุติก่อนกำหนด / หมดแล้วไม่ต่อ)</Radio>
                                <Radio value="cancel">ยกเลิก (สร้างผิด)</Radio>
                            </Space>
                        </Radio.Group>
                    </Form.Item>
                    <Form.Item noStyle shouldUpdate={(a, b) => a.mode !== b.mode}>
                        {({ getFieldValue }) => getFieldValue("mode") === "end" && (
                            <>
                                <Form.Item name="at" label="วันที่สิ้นสุด"><DatePicker format={(d) => thDate(d)} /></Form.Item>
                                <Form.Item name="reason" label="เหตุผล"><Input /></Form.Item>
                            </>
                        )}
                    </Form.Item>
                    <Alert type="warning" showIcon message="การสิ้นสุดสัญญาไม่ได้ย้ายผู้เช่าออก ถ้าผู้เช่าย้ายออก ให้ทำที่หน้าผู้เช่า (สัญญาจะปิดให้อัตโนมัติ)" />
                </Form>
            </Modal>
        </div>
    );
}
