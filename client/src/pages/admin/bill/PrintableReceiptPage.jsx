import dayjs from "dayjs";
import React from "react";

/**
 * ใบเสร็จสำหรับพิมพ์ (ฝั่งเจ้าของ) — ครึ่งหน้า A4 ต่อหนึ่งฉบับ
 * bill มาจาก PaymentsPage (lineItems = ยอดสรุป, paidItems = รายการในบิล)
 */
const css = `
.prc { font-family: 'Sarabun','Noto Sans Thai',sans-serif; color: #0F172A; font-size: 13px; line-height: 1.45; height: 100%;
  display: flex; flex-direction: column; box-sizing: border-box; padding: 2mm 1mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.prc * { box-sizing: border-box; }
.prc table, .prc td, .prc th { font-family: inherit; }
.prc-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding-bottom: 8px; border-bottom: 2px solid #4F46E5; }
.prc-apt { display: flex; gap: 10px; align-items: flex-start; min-width: 0; }
.prc-apt img { width: 44px; height: 44px; object-fit: contain; border-radius: 8px; }
.prc-apt-name { font-size: 17px; font-weight: 700; color: #4F46E5; }
.prc-apt-sub { font-size: 11.5px; color: #64748B; }
.prc-title { text-align: right; flex: none; }
.prc-title h2 { margin: 0; font-size: 20px; font-weight: 700; }
.prc-title .en { font-size: 9.5px; letter-spacing: .2em; color: #64748B; }
.prc-copy { display: inline-block; margin-top: 3px; padding: 1px 8px; border-radius: 99px; background: #EEF0FF; color: #3730A3; font-size: 10px; font-weight: 700; }
.prc-info { display: grid; grid-template-columns: 0.6fr 1.4fr 0.9fr 1.7fr 0.9fr; gap: 8px; margin: 12px 0; }
.prc-box { border: 1px solid #E6E8F0; border-radius: 8px; padding: 6px 10px; background: #F8F9FC; min-width: 0; }
.prc-box small { display: block; font-size: 10.5px; color: #64748B; }
.prc-box b { display: block; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.prc-box.room { background: #EEF0FF; border-color: #C7CCF5; }
.prc-box.room b { color: #4F46E5; font-size: 17px; }
.prc-main { display: grid; grid-template-columns: 1fr 250px; gap: 14px; align-items: start; }
.prc-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.prc-table th { font-size: 11px; font-weight: 600; color: #64748B; text-align: left; padding: 4px 6px; border-bottom: 1.5px solid #E2E8F0; }
.prc-table td { padding: 6px 8px; font-size: 13.5px; border-bottom: 1px solid #EEF0F5; }
.prc-table tbody tr:nth-child(even) td { background: #FAFBFD; }
.prc-table tfoot td { font-weight: 700; border-top: 1.5px solid #E2E8F0; border-bottom: none; }
.prc-table .num { text-align: right; width: 130px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.prc-table .neg { color: #BE123C; }
.prc-table .unit { display: block; font-size: 11px; color: #64748B; }
.prc-sum { border: 1px solid #E6E8F0; border-radius: 10px; padding: 8px 12px; }
.prc-sum div { display: flex; justify-content: space-between; gap: 8px; padding: 3px 0; font-variant-numeric: tabular-nums; }
.prc-sum .grand { margin: 5px -5px; padding: 7px 8px; background: #4F46E5; color: #fff; border-radius: 8px; font-weight: 700; font-size: 15px; }
.prc-pay { margin-top: 8px; border: 1px dashed #CBD5E1; border-radius: 10px; padding: 6px 12px; font-size: 12px; }
.prc-pay div { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; }
.prc-pay span:first-child { color: #64748B; }
.prc-note { margin-top: 10px; font-size: 12px; color: #64748B; }
.prc-note .ln { border-bottom: 1px dotted #CBD5E1; height: 22px; }
.prc-sum .ok { color: #15803D; font-weight: 600; }
.prc-sum .bad { color: #BE123C; font-weight: 600; }
.prc-sum .muted { color: #64748B; }
.prc-foot { margin-top: auto; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; padding-top: 10px; font-size: 11px; color: #64748B; }
.prc-signs { display: flex; gap: 28px; }
.prc-sign { text-align: center; color: #0F172A; }
.prc-sign .line { width: 160px; border-bottom: 1px dotted #94A3B8; height: 22px; margin-bottom: 2px; }
`;

const money = (n) => (Number(n) || 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pick = (items, name) => (items || []).find((i) => i.description === name);

const PrintableReceiptPage = ({ bill, apartmentData, copyTitle }) => {
    const apt = apartmentData?.result || {};
    const logo = apt.logo && !/placehold\.co/.test(apt.logo) ? apt.logo : null;
    const phones = (apt.phones || []).map((p) => p.number).filter(Boolean).join(", ");

    const billDoc = bill.billId || {};
    const no = String(billDoc.billId || bill.paymentId || "").replace("BILL", "RCPT").replace("PAY", "RCPT");
    const TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
    const bp = billDoc.billingPeriod?.month ? { month: TH[billDoc.billingPeriod.month - 1], year: billDoc.billingPeriod.year } : bill.billingPeriod;
    const bpMonth = bp?.month && bp.month !== "ไม่ระบุ" ? bp.month : "";
    const bpYear = Number(bp?.year) ? (Number(bp.year) < 2400 ? Number(bp.year) + 543 : Number(bp.year)) : "";
    const period = `${bpMonth} ${bpYear}`.trim() || "-";

    // ยอดสรุป (มาจาก lineItems ที่หน้า PaymentsPage เตรียมไว้)
    const items = bill.lineItems || [];
    const thisPayment = Number(pick(items, "ค่าบริการตามบิล")?.amount ?? bill.totalAmount) || 0;
    const penalty = Number(pick(items, "ค่าปรับ")?.amount) || 0;
    const received = Number(pick(items, "ยอดรวมทั้งหมด")?.amount ?? bill.totalAmount) || 0;
    const billTotal = Number(billDoc.totalAmount) || 0;
    const paidSoFar = Number(pick(items, "ยอดชำระแล้ว")?.amount ?? billDoc.paidAmount) || 0;
    const excess = Number(pick(items, "ชำระเกิน")?.amount) || 0;
    const remaining = Math.max(0, Math.round((billTotal + penalty - paidSoFar) * 100) / 100);

    // เลขมิเตอร์จากรายการในบิล (จับคู่ด้วย itemId หรือชื่อรายการ)
    const billItems = billDoc.items || [];
    const unitsOf = (p) => {
        const it = billItems.find((x) => (p.itemId && x.itemId === p.itemId)) || billItems.find((x) => x.categoryName === p.categoryName);
        const prev = it?.previousUnit ?? p.previousUnit, cur = it?.currentUnit ?? p.currentUnit;
        const price = Number(it?.unitPrice ?? p.unitPrice) || 0;
        return prev !== undefined && prev !== null && cur !== undefined && cur !== null ? { prev: Number(prev), cur: Number(cur), price } : null;
    };
    const rows = (bill.paidItems || []).length
        ? bill.paidItems.map((p) => ({ name: p.categoryName || p.description || "-", amount: Number(p.paidAmount ?? p.amount) || 0, units: unitsOf(p) }))
        : [{ name: "ค่าบริการตามบิล", amount: thisPayment }];

    return (
        <div className="prc">
            <style>{css}</style>

            <div className="prc-head">
                <div className="prc-apt">
                    {logo && <img src={logo} alt="" />}
                    <div style={{ minWidth: 0 }}>
                        <div className="prc-apt-name">{apt.apartmentName || "หอพัก"}</div>
                        {apt.addressLine && <div className="prc-apt-sub">{apt.addressLine}</div>}
                        {phones && <div className="prc-apt-sub">โทร {phones}</div>}
                    </div>
                </div>
                <div className="prc-title">
                    <h2>ใบเสร็จรับเงิน</h2>
                    <div className="en">RECEIPT</div>
                    {copyTitle && <div className="prc-copy">{copyTitle.trim()}</div>}
                </div>
            </div>

            <div className="prc-info">
                <div className="prc-box room"><small>ห้อง</small><b>{bill.tenantInfo?.roomNumber || "-"}</b></div>
                <div className="prc-box"><small>ผู้เช่า</small><b>{bill.tenantInfo?.name || "-"}</b></div>
                <div className="prc-box"><small>รอบบิล</small><b>{period}</b></div>
                <div className="prc-box"><small>เลขที่</small><b>{no || "-"}</b></div>
                <div className="prc-box"><small>วันที่ชำระ</small><b>{bill.paymentDate ? dayjs(bill.paymentDate).format("DD/MM/BBBB") : "-"}</b></div>
            </div>

            <div className="prc-main">
                <table className="prc-table">
                    <thead><tr><th>รายการ</th><th className="num">จำนวนเงิน (บาท)</th></tr></thead>
                    <tbody>
                        {rows.map((r, i) => (
                            <tr key={`${r.name}-${i}`}>
                                <td>
                                    {r.name}
                                    {r.units && (
                                        <span className="unit">
                                            หน่วยก่อนหน้า: {r.units.prev} → ปัจจุบัน: {r.units.cur} = {r.units.cur - r.units.prev} หน่วย
                                            {r.units.price > 0 && <> × {r.units.price.toLocaleString("th-TH")} บาท</>}
                                        </span>
                                    )}
                                </td>
                                <td className={`num${r.amount < 0 ? " neg" : ""}`}>{money(r.amount)}</td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr><td>รวม {rows.length} รายการ</td><td className="num">{money(rows.reduce((s, r) => s + r.amount, 0))}</td></tr>
                    </tfoot>
                </table>

                <div className="prc-sum">
                    {billTotal > 0 && <div className="muted"><span>ยอดบิล</span><span>{money(billTotal)}</span></div>}
                    <div><span>ชำระครั้งนี้</span><span>{money(thisPayment)}</span></div>
                    {penalty > 0 && <div><span>ค่าปรับ</span><span>{money(penalty)}</span></div>}
                    <div className="grand"><span>รับเงินทั้งสิ้น</span><span>{money(received)}</span></div>
                    {paidSoFar > 0 && <div className="muted"><span>ชำระสะสมของบิล</span><span>{money(paidSoFar)}</span></div>}
                    {excess > 0 && <div className="ok"><span>ชำระเกิน</span><span>{money(excess)}</span></div>}
                    {excess <= 0 && remaining > 0 && <div className="bad"><span>ค้างชำระ</span><span>{money(remaining)}</span></div>}
                    {excess <= 0 && remaining <= 0 && paidSoFar > 0 && <div className="ok"><span>สถานะ</span><span>ชำระครบแล้ว</span></div>}
                </div>
            </div>

            <div className="prc-main" style={{ marginTop: 4 }}>
                <div className="prc-note">
                    หมายเหตุ
                    <div className="ln" /><div className="ln" />
                </div>
                <div className="prc-pay">
                    <div><span>ช่องทางชำระ</span><span>{bill.paymentMethod || "-"}</span></div>
                    {bill.confirmedBy?.name && <div><span>ยืนยันโดย</span><span>{bill.confirmedBy.auto ? "ระบบตรวจสลิป" : bill.confirmedBy.name}</span></div>}
                    {bill.confirmedBy?.at && <div><span>ยืนยันเมื่อ</span><span>{dayjs(bill.confirmedBy.at).format("DD/MM/BBBB HH:mm")}</span></div>}
                </div>
            </div>

            <div className="prc-foot">
                <div>พิมพ์เมื่อ {dayjs().format("DD/MM/BBBB HH:mm")}</div>
                <div className="prc-signs">
                    <div className="prc-sign"><div className="line" />ผู้จ่ายเงิน</div>
                    <div className="prc-sign"><div className="line" />ผู้รับเงิน</div>
                </div>
            </div>
        </div>
    );
};

export default PrintableReceiptPage;
