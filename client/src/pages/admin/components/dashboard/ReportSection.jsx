import { FileExcelOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Skeleton, Switch, Tabs, Tooltip } from "antd";
import { ArcElement, Chart as ChartJS, DoughnutController, Tooltip as ChartTooltip } from "chart.js";
import dayjs from "dayjs";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import ChangeTag from "../../../../components/common/ChangeTag";
import Table from "../../../../components/common/ResponsiveTable"; // มือถือ = รายการการ์ด
import { getReportSummary } from "../../../../service/api/reports";

ChartJS.register(DoughnutController, ArcElement, ChartTooltip);

const TH_M = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const ymLabel = (ym) => { const [y, m] = ym.split("-").map(Number); return `${TH_M[m - 1]} ${String(y + 543).slice(2)}`; };
const baht = (n) => (Number(n) || 0).toLocaleString("th-TH", { maximumFractionDigits: 2 });
const METHOD = { transfer: "โอน", cash: "เงินสด", card: "บัตร", cheque: "เช็ค" };
const CHART_COLORS = ["#4F46E5", "#7C3AED", "#0EA5E9", "#10B981", "#F59E0B", "#EC4899"];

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

function AccountDoughnutCard({ accounts, totalReceived, primaryColor }) {
    const canvasRef = useRef(null);

    const { activeAccounts, zeroLabel } = useMemo(() => {
        const active = accounts
            .filter((a) => a.total > 0)
            .sort((a, b) => b.total - a.total);

        const zeroNames = accounts
            .filter((a) => !a.total || a.total <= 0)
            .map((a) => a.label.split(" ")[0])
            .filter(Boolean);

        return {
            activeAccounts: active,
            zeroLabel: zeroNames.length > 0 ? zeroNames.join(" / ") : null,
        };
    }, [accounts]);

    useEffect(() => {
        if (!canvasRef.current) return;
        const ctx = canvasRef.current.getContext("2d");

        const hasData = activeAccounts.length > 0 && totalReceived > 0;
        const labels = hasData ? activeAccounts.map((a) => a.label) : ["ไม่มีข้อมูล"];
        const values = hasData ? activeAccounts.map((a) => a.total) : [1];
        const bgColors = hasData
            ? activeAccounts.map((_, i) => (i === 0 && primaryColor ? primaryColor : CHART_COLORS[i % CHART_COLORS.length]))
            : ["#E2E8F0"];

        const chart = new ChartJS(ctx, {
            type: "doughnut",
            data: {
                labels,
                datasets: [{
                    data: values,
                    backgroundColor: bgColors,
                    borderWidth: hasData && activeAccounts.length > 1 ? 2 : 0,
                    borderColor: "#FFFFFF",
                    hoverOffset: 4,
                }],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "66%",
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        enabled: hasData,
                        callbacks: {
                            label: (item) => {
                                const val = Number(item.raw) || 0;
                                const pct = totalReceived > 0 ? ((val / totalReceived) * 100).toFixed(1) : "0.0";
                                return ` ฿${baht(val)} (${pct}%)`;
                            },
                        },
                    },
                },
            },
        });

        return () => chart.destroy();
    }, [activeAccounts, totalReceived, primaryColor]);

    return (
        <div className="flex flex-col justify-between rounded-2xl border border-[#E6E8F0] bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-800">สัดส่วนเงินเข้าแต่ละบัญชี</span>
                <span className="text-sm font-bold" style={{ color: primaryColor }}>฿{baht(totalReceived)}</span>
            </div>

            <div className="relative mx-auto my-2 h-[185px] w-full">
                <canvas ref={canvasRef} />
            </div>

            <div className="mt-4 flex flex-col gap-2 text-[13px]">
                {activeAccounts.map((a, idx) => {
                    const color = idx === 0 && primaryColor ? primaryColor : CHART_COLORS[idx % CHART_COLORS.length];
                    const pct = totalReceived > 0 ? ((a.total / totalReceived) * 100).toFixed(1) : "0.0";
                    return (
                        <div key={a.key} className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                <span className="truncate text-slate-700">{a.label}</span>
                            </div>
                            <span className="shrink-0 font-semibold text-slate-800">
                                ฿{baht(a.total)} ({pct}%)
                            </span>
                        </div>
                    );
                })}

                {zeroLabel && (
                    <div className="flex items-center justify-between gap-2 text-slate-400">
                        <div className="flex min-w-0 items-center gap-2">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-300" />
                            <span className="truncate">{zeroLabel}</span>
                        </div>
                        <span className="shrink-0">฿0 (0%)</span>
                    </div>
                )}
            </div>
        </div>
    );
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

    const primaryColor = C.primary || "#4F46E5";

    const accountColumns = useMemo(() => {
        if (!data) return [];
        return [
            {
                title: "บัญชีที่รับเงิน",
                key: "acc",
                fixed: "left",
                width: 190,
                render: (_, a) => (
                    <>
                        <div className="font-semibold text-slate-900">{a.label}</div>
                        {a.accountName && <div className="text-xs text-slate-500">{a.accountName}</div>}
                    </>
                ),
            },
            ...data.range.months.map((m) => ({
                title: ymLabel(m),
                key: m,
                align: "right",
                width: 100,
                render: (_, a) => (a.byMonth[m] ? baht(a.byMonth[m]) : <span className="text-slate-300">–</span>),
            })),
            {
                title: "รวม",
                key: "total",
                align: "right",
                fixed: "right",
                width: 120,
                render: (_, a) => (
                    <strong style={{ color: a.key === "__total" ? primaryColor : undefined }}>
                        {baht(a.total)}
                    </strong>
                ),
            },
        ];
    }, [data, primaryColor]);

    const prevMonthRow = (r) => { const i = (data?.months || []).findIndex((x) => x.month === r.month); return i > 0 ? data.months[i - 1] : null; };
    const withChange = (k, kind) => (v, r) => {
        const p = prevMonthRow(r);
        return (
            <div className="flex flex-col items-end gap-0.5">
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
        <div className="flex flex-wrap items-center justify-end gap-1.5">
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
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 id="db-report-h" className="m-0 text-lg font-bold text-slate-900">สรุปรายรับและรายงาน</h2>
                    <p className="mt-0.5 mb-0 text-[13px] text-slate-500">ข้อมูลสรุปทางการเงิน บัญชีรับเงิน และมิเตอร์น้ำ-ไฟรายห้อง</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <DatePicker.RangePicker
                        picker="month"
                        allowClear={false}
                        value={range}
                        format={(d) => `${TH_M[d.month()]} ${d.year() + 543}`}
                        disabledDate={(d) => d.isAfter(dayjs(), "month")}
                        onChange={(v) => v && setRange(v)}
                    />
                    <Tooltip title="ไฟล์ Excel: สรุปตามรอบบิล · รายรับแยกบัญชี · รายการรับชำระ · การใช้น้ำ-ไฟรายห้อง">
                        <Button type="primary" icon={<FileExcelOutlined />} loading={busy} disabled={!data} onClick={onExport}>
                            Export Excel
                        </Button>
                    </Tooltip>
                </div>
            </div>

            {isLoading ? <Skeleton active /> : error ? <Alert type="error" showIcon message={error.message} /> : data && (
                <>
                    <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
                        {[
                            ["ยอดออกบิล", data.totals.billed + data.totals.lateFee, "#0F172A"],
                            ["เก็บได้ (ตามรอบบิล)", data.totals.collected, "#15803D"],
                            ["ค้างชำระ", data.totals.outstanding, data.totals.outstanding ? "#BE123C" : "#0F172A"],
                            ["รับเงินเข้าทุกบัญชี", data.totals.received, primaryColor],
                        ].map(([label, v, color]) => (
                            <div key={label} className="rounded-2xl border border-[#E6E8F0] bg-white px-4 py-3.5">
                                <div className="mb-1 text-[13px] text-[#5B6478]">{label}</div>
                                <div className="text-[22px] font-bold leading-tight" style={{ color }}>฿{baht(v)}</div>
                            </div>
                        ))}
                    </div>

                    <Tabs
                        items={[
                            {
                                key: "acc",
                                label: "รายรับแยกตามบัญชี",
                                children: (
                                    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(290px,340px)_minmax(0,1fr)]">
                                        <AccountDoughnutCard
                                            accounts={data.accounts}
                                            totalReceived={data.totals.received}
                                            primaryColor={primaryColor}
                                        />
                                        <div className="min-w-0">
                                            <Table
                                                rowKey="key"
                                                size="small"
                                                pagination={false}
                                                columns={accountColumns}
                                                dataSource={[...data.accounts, totalsRow]}
                                                scroll={{ x: "max-content" }}
                                                rowClassName={(r) => (r.key === "__total" ? "[&>td]:!bg-[#F7F8FC] [&>td]:!font-bold" : "")}
                                            />
                                            <p className="mt-2.5 mb-0 text-xs text-slate-500">
                                                นับตามวันที่ยืนยันการชำระ · บัญชีมาจากบัญชีที่เลือกตอนตรวจสลิป หรือเลขบัญชีผู้รับบนสลิป รายการเก่าที่ระบุไม่ได้อยู่ในแถว &quot;ไม่ระบุบัญชี&quot;
                                            </p>
                                        </div>
                                    </div>
                                ),
                            },
                            {
                                key: "month",
                                label: "สรุปตามรอบบิล",
                                children: (
                                    <Table
                                        rowKey="month"
                                        size="small"
                                        pagination={false}
                                        columns={monthColumns}
                                        dataSource={data.months}
                                        scroll={{ x: 640 }}
                                    />
                                ),
                            },
                            {
                                key: "usage",
                                label: "การใช้น้ำ-ไฟรายห้อง",
                                children: (
                                    <>
                                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#5B6478]">
                                            <span>
                                                รอบบิล {ymLabel(data.usage.month)}
                                                {data.usage.previousMonth ? ` เทียบ ${ymLabel(data.usage.previousMonth)}` : ""} · กดหัวคอลัมน์เพื่อเรียงตาม %
                                            </span>
                                            <label className="flex cursor-pointer items-center gap-1.5">
                                                <Switch size="small" checked={onlyBig} onChange={setOnlyBig} /> เฉพาะห้องที่เปลี่ยน ≥ 30%
                                            </label>
                                        </div>
                                        <Table
                                            rowKey="key"
                                            size="small"
                                            columns={usageColumns}
                                            dataSource={usageRows}
                                            scroll={{ x: 520 }}
                                            pagination={{ pageSize: 20, hideOnSinglePage: true }}
                                            locale={{ emptyText: "ไม่มีข้อมูลมิเตอร์ในรอบบิลนี้" }}
                                        />
                                    </>
                                ),
                            },
                        ]}
                    />
                </>
            )}
        </section>
    );
}