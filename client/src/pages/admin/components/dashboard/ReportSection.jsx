import { DownloadOutlined, FileExcelOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Skeleton, Switch, Tabs, Tooltip } from "antd";
import Table from "../../../../components/common/ResponsiveTable"; // มือถือ = รายการการ์ด
import ChangeTag from "../../../../components/common/ChangeTag";
import dayjs from "dayjs";
import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { getReportSummary } from "../../../../service/api/reports";

const TH_M = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const ymLabel = (ym) => { const [y, m] = ym.split("-").map(Number); return `${TH_M[m - 1]} ${String(y + 543).slice(2)}`; };
const baht = (n) => (Number(n) || 0).toLocaleString("th-TH", { maximumFractionDigits: 2 });
const METHOD = { transfer: "โอน", cash: "เงินสด", card: "บัตร", cheque: "เช็ค" };

const loadExcelJS = async () => {
    const mod = await import("exceljs/dist/exceljs.min.js");
    return mod.default || mod.ExcelJS || mod;
};

async function exportExcel(data, apartmentName) {
    const ExcelJS = await loadExcelJS();
    const wb = new ExcelJS.Workbook();
    const money = "#,##0.00";
    const head = (ws) => { ws.getRow(1).font = { bold: true }; ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF0FF" } }; };

    const s1 = wb.addWorksheet("สรุปตามรอบบิล", { state: "visible" });
    s1.columns = [
        { header: "รอบบิล", key: "m", width: 12 }, { header: "จำนวนบิล", key: "bills", width: 10 }, { header: "ชำระครบ", key: "paid", width: 10 },
        { header: "ยอดออกบิล", key: "billed", width: 14, style: { numFmt: money } }, { header: "ค่าปรับ", key: "fee", width: 12, style: { numFmt: money } },
        { header: "เก็บได้", key: "col", width: 14, style: { numFmt: money } }, { header: "ค้างชำระ", key: "out", width: 14, style: { numFmt: money } },
    ];
    data.months.forEach((r) => s1.addRow({ m: ymLabel(r.month), bills: r.bills, paid: r.paidBills, billed: r.billed, fee: r.lateFee, col: r.collected, out: r.outstanding }));
    const t = data.totals;
    s1.addRow({ m: "รวม", bills: t.bills, paid: t.paidBills, billed: t.billed, fee: t.lateFee, col: t.collected, out: t.outstanding }).font = { bold: true };
    head(s1);

    const s2 = wb.addWorksheet("รายรับแยกบัญชี", { state: "visible" });
    s2.columns = [
        { header: "บัญชี", key: "acc", width: 28 }, { header: "ชื่อบัญชี", key: "name", width: 24 },
        ...data.range.months.map((m) => ({ header: ymLabel(m), key: m, width: 12, style: { numFmt: money } })),
        { header: "รวม", key: "total", width: 14, style: { numFmt: money } }, { header: "จำนวนรายการ", key: "count", width: 12 },
    ];
    data.accounts.forEach((a) => s2.addRow({ acc: a.label, name: a.accountName || "", ...Object.fromEntries(data.range.months.map((m) => [m, a.byMonth[m] || 0])), total: a.total, count: a.count }));
    const totRow = { acc: "รวมทุกบัญชี", total: t.received, count: data.accounts.reduce((s, a) => s + a.count, 0) };
    data.range.months.forEach((m) => { totRow[m] = data.accounts.reduce((s, a) => s + (a.byMonth[m] || 0), 0); });
    s2.addRow(totRow).font = { bold: true };
    head(s2);

    const accLabel = Object.fromEntries(data.accounts.map((a) => [a.key, a.label]));
    const s3 = wb.addWorksheet("รายการรับชำระ", { state: "visible" });
    s3.columns = [
        { header: "วันที่ยืนยัน", key: "date", width: 18 }, { header: "ห้อง", key: "room", width: 8 }, { header: "ผู้เช่า", key: "tenant", width: 24 },
        { header: "เลขที่บิล", key: "bill", width: 16 }, { header: "รอบบิล", key: "period", width: 10 }, { header: "วิธีชำระ", key: "method", width: 10 },
        { header: "บัญชีที่รับ", key: "acc", width: 24 }, { header: "ยอด", key: "amount", width: 14, style: { numFmt: money } },
        { header: "ยืนยันโดย", key: "by", width: 12 }, { header: "รหัสการชำระ", key: "pid", width: 22 },
    ];
    data.payments.forEach((p) => s3.addRow({
        date: dayjs(p.date).format("DD/MM/") + (dayjs(p.date).year() + 543) + dayjs(p.date).format(" HH:mm"),
        room: p.room, tenant: p.tenant, bill: p.billNumber, period: p.billPeriod, method: METHOD[p.method] || p.method,
        acc: accLabel[p.account] || "", amount: p.amount, by: p.auto ? "ระบบอัตโนมัติ" : "เจ้าหน้าที่", pid: p.paymentId,
    }));
    head(s3);

    if (data.usage?.rooms?.length) {
        const s4 = wb.addWorksheet("การใช้น้ำ-ไฟรายห้อง", { state: "visible" });
        const cm = ymLabel(data.usage.month);
        const pm = data.usage.previousMonth ? ymLabel(data.usage.previousMonth) : "เดือนก่อน";
        s4.columns = [
            { header: "ห้อง", key: "room", width: 8 }, { header: "ผู้เช่า", key: "tenant", width: 24 },
            { header: `น้ำ ${pm}`, key: "wp", width: 11 }, { header: `น้ำ ${cm}`, key: "wc", width: 11 }, { header: "น้ำ %", key: "wpct", width: 9 },
            { header: `ไฟ ${pm}`, key: "ep", width: 11 }, { header: `ไฟ ${cm}`, key: "ec", width: 11 }, { header: "ไฟ %", key: "epct", width: 9 },
        ];
        data.usage.rooms.forEach((r) => s4.addRow({
            room: r.roomNumber, tenant: r.tenant,
            wp: r.water.previous, wc: r.water.current, wpct: r.water.pct,
            ep: r.electric.previous, ec: r.electric.current, epct: r.electric.pct,
        }));
        head(s4);
    }

    const buf = await wb.xlsx.writeBuffer();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    a.download = `รายงาน-${(apartmentName || "หอพัก").replace(/[\\/:*?"<>|]/g, "")}-${data.range.from}_${data.range.to}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export default function ReportSection({ apartmentId, apartmentName, C = {} }) {
    const [range, setRange] = useState(() => [dayjs().subtract(5, "month").startOf("month"), dayjs().startOf("month")]);
    const [busy, setBusy] = useState(false);
    const from = range[0].format("YYYY-MM");
    const to = range[1].format("YYYY-MM");
    const { data, isLoading, error } = useQuery({
        queryKey: ["report-summary", apartmentId, from, to],
        queryFn: () => getReportSummary(apartmentId, from, to),
        enabled: !!apartmentId,
    });

    const accountColumns = useMemo(() => {
        if (!data) return [];
        return [
            { title: "บัญชีที่รับเงิน", key: "acc", fixed: "left", width: 190, render: (_, a) => <><div style={{ fontWeight: 600 }}>{a.label}</div>{a.accountName && <div style={{ fontSize: 12, color: "#64748B" }}>{a.accountName}</div>}</> },
            ...data.range.months.map((m) => ({ title: ymLabel(m), key: m, align: "right", width: 100, render: (_, a) => (a.byMonth[m] ? baht(a.byMonth[m]) : <span style={{ color: "#CBD5E1" }}>–</span>) })),
            { title: "รวม", key: "total", align: "right", fixed: "right", width: 120, render: (_, a) => <strong>{baht(a.total)}</strong> },
        ];
    }, [data]);

    const prevMonthRow = (r) => { const i = (data?.months || []).findIndex((x) => x.month === r.month); return i > 0 ? data.months[i - 1] : null; };
    const withChange = (k, kind) => (v, r) => {
        const p = prevMonthRow(r);
        return (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
                <span>{v ? baht(v) : "–"}</span>
                {p && (p[k] || v) ? <ChangeTag cur={v} prev={p[k]} kind={kind} unit="บาท" showDiff={false} size={11} /> : null}
            </div>
        );
    };
    const monthColumns = [
        { title: "รอบบิล", dataIndex: "month", render: ymLabel, width: 90 },
        { title: "บิล (ครบ/ทั้งหมด)", key: "b", align: "center", render: (_, r) => `${r.paidBills}/${r.bills}` },
        { title: "ยอดออกบิล", dataIndex: "billed", align: "right", render: withChange("billed", "income") },
        { title: "ค่าปรับ", dataIndex: "lateFee", align: "right", render: (v) => (v ? baht(v) : "–") },
        { title: "เก็บได้", dataIndex: "collected", align: "right", render: withChange("collected", "income") },
        { title: "ค้างชำระ", dataIndex: "outstanding", align: "right", render: withChange("outstanding", "cost") },
    ];

    // การใช้น้ำ-ไฟรายห้อง เทียบเดือนก่อน
    const [onlyBig, setOnlyBig] = useState(false);
    const bigChange = (u) => u.pct !== null && Math.abs(u.pct) >= 30;
    const usageRows = (data?.usage?.rooms || [])
        .filter((r) => !onlyBig || bigChange(r.water) || bigChange(r.electric))
        .map((r) => ({ ...r, key: `${r.roomNumber}-${r.tenant}` }));
    const usageCell = (k) => (_, r) => (r[k].current === null ? "–" : (
        <div style={{ display: "flex", gap: 6, alignItems: "center", justifyContent: "flex-end", flexWrap: "wrap" }}>
            <span>{r[k].current.toLocaleString("th-TH")}</span>
            {r[k].previous !== null && <ChangeTag cur={r[k].current} prev={r[k].previous} unit="หน่วย" size={11} />}
        </div>
    ));
    const usageColumns = [
        { title: "ห้อง", dataIndex: "roomNumber", width: 70 },
        { title: "ผู้เช่า", dataIndex: "tenant" },
        { title: "น้ำ (หน่วย)", key: "w", align: "right", render: usageCell("water"), sorter: (a, b) => (a.water.pct ?? -1e9) - (b.water.pct ?? -1e9) },
        { title: "ไฟ (หน่วย)", key: "e", align: "right", render: usageCell("electric"), sorter: (a, b) => (a.electric.pct ?? -1e9) - (b.electric.pct ?? -1e9) },
    ];

    const onExport = async () => {
        setBusy(true);
        try { await exportExcel(data, apartmentName); } catch (e) { toast.error(`ส่งออกไม่สำเร็จ: ${e.message}`); } finally { setBusy(false); }
    };

    const totalsRow = data && {
        key: "__total", label: "รวมทุกบัญชี", total: data.totals.received,
        byMonth: Object.fromEntries(data.range.months.map((m) => [m, data.accounts.reduce((s, a) => s + (a.byMonth[m] || 0), 0)])),
    };

    return (
        <section className="db-card" aria-labelledby="db-report-h">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                <h2 id="db-report-h" style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>สรุปรายรับและรายงาน</h2>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <DatePicker.RangePicker picker="month" allowClear={false} value={range}
                        format={(d) => `${TH_M[d.month()]} ${d.year() + 543}`}
                        disabledDate={(d) => d.isAfter(dayjs(), "month")}
                        onChange={(v) => v && setRange(v)} />
                    <Tooltip title="ไฟล์ Excel: สรุปตามรอบบิล · รายรับแยกบัญชี · รายการรับชำระ · การใช้น้ำ-ไฟรายห้อง">
                        <Button type="primary" icon={<FileExcelOutlined />} loading={busy} disabled={!data} onClick={onExport}>Export Excel</Button>
                    </Tooltip>
                </div>
            </div>

            {isLoading ? <Skeleton active /> : error ? <Alert type="error" showIcon message={error.message} /> : data && (
                <>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 16 }}>
                        {[
                            ["ยอดออกบิล", data.totals.billed + data.totals.lateFee, null],
                            ["เก็บได้ (ตามรอบบิล)", data.totals.collected, "#15803D"],
                            ["ค้างชำระ", data.totals.outstanding, data.totals.outstanding ? "#BE123C" : null],
                            ["รับเงินเข้าทุกบัญชี", data.totals.received, C.primary || "#4F46E5"],
                        ].map(([label, v, color]) => (
                            <div key={label} style={{ background: "#F7F8FC", border: "1px solid #E6E8F0", borderRadius: 14, padding: "12px 14px" }}>
                                <div style={{ fontSize: 13, color: "#5B6478" }}>{label}</div>
                                <div style={{ fontSize: 20, fontWeight: 700, color: color || undefined }}>฿{baht(v)}</div>
                            </div>
                        ))}
                    </div>
                    <Tabs items={[
                        {
                            key: "acc", label: "รายรับแยกตามบัญชี",
                            children: (
                                <>
                                    <Table rowKey="key" size="small" pagination={false} columns={accountColumns}
                                        dataSource={[...data.accounts, totalsRow]} scroll={{ x: "max-content" }}
                                        rowClassName={(r) => (r.key === "__total" ? "db-total-row" : "")} />
                                    <div style={{ fontSize: 12, color: "#64748B", marginTop: 8 }}>
                                        นับตามวันที่ยืนยันการชำระ · บัญชีมาจากบัญชีที่เลือกตอนตรวจสลิป หรือเลขบัญชีผู้รับบนสลิป รายการเก่าที่ระบุไม่ได้อยู่ในแถว "ไม่ระบุบัญชี"
                                    </div>
                                </>
                            ),
                        },
                        {
                            key: "month", label: "สรุปตามรอบบิล",
                            children: <Table rowKey="month" size="small" pagination={false} columns={monthColumns} dataSource={data.months} scroll={{ x: 640 }} />,
                        },
                        {
                            key: "usage", label: "การใช้น้ำ-ไฟรายห้อง",
                            children: (
                                <>
                                    <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 8, fontSize: 13, color: "#5B6478" }}>
                                        <span>รอบบิล {ymLabel(data.usage.month)}{data.usage.previousMonth ? ` เทียบ ${ymLabel(data.usage.previousMonth)}` : ""} · กดหัวคอลัมน์เพื่อเรียงตาม %</span>
                                        <label style={{ display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
                                            <Switch size="small" checked={onlyBig} onChange={setOnlyBig} /> เฉพาะห้องที่เปลี่ยน ≥ 30%
                                        </label>
                                    </div>
                                    <Table rowKey="key" size="small" columns={usageColumns} dataSource={usageRows} scroll={{ x: 520 }}
                                        pagination={{ pageSize: 20, hideOnSinglePage: true }} locale={{ emptyText: "ไม่มีข้อมูลมิเตอร์ในรอบบิลนี้" }} />
                                </>
                            ),
                        },
                    ]} />
                    <style>{`.db-total-row td { font-weight: 700; background: #F7F8FC !important; }`}</style>
                </>
            )}
        </section>
    );
}
