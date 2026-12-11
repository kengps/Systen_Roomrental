import dayjs from "dayjs";
import React from "react";

/**
 * ใบเสร็จสำหรับพิมพ์ (ฝั่งเจ้าของ) — ครึ่งหน้า A4 ต่อหนึ่งฉบับ
 * bill มาจาก PaymentsPage (lineItems = ยอดสรุป, paidItems = รายการในบิล)
 */
const css = `
.prc { font-family: 'Sarabun','Noto Sans Thai',sans-serif; color: #0F172A; font-size: 11.5px; line-height: 1.45; height: 100%;
  display: flex; flex-direction: column; box-sizing: border-box; padding: 2mm 1mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.prc * { box-sizing: border-box; }
.prc-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding-bottom: 8px; border-bottom: 2px solid #4F46E5; }
.prc-apt { display: flex; gap: 10px; align-items: flex-start; min-width: 0; }
.prc-apt img { width: 44px; height: 44px; object-fit: contain; border-radius: 8px; }
.prc-apt-name { font-size: 15px; font-weight: 700; color: #4F46E5; }
.prc-apt-sub { font-size: 10.5px; color: #64748B; }
.prc-title { text-align: right; flex: none; }
.prc-title h2 { margin: 0; font-size: 17px; font-weight: 700; }
.prc-title .en { font-size: 9.5px; letter-spacing: .2em; color: #64748B; }
.prc-copy { display: inline-block; margin-top: 3px; padding: 1px 8px; border-radius: 99px; background: #EEF0FF; color: #3730A3; font-size: 10px; font-weight: 700; }
.prc-info { display: grid; grid-template-columns: 0.7fr 1.6fr 1fr 1.3fr 1fr; gap: 6px; margin: 8px 0; }
.prc-box { border: 1px solid #E6E8F0; border-radius: 7px; padding: 4px 8px; background: #F8F9FC; min-width: 0; }
.prc-box small { display: block; font-size: 9.5px; color: #64748B; }
.prc-box b { display: block; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.prc-box.room { background: #EEF0FF; border-color: #C7CCF5; }
.prc-box.room b { color: #4F46E5; font-size: 15px; }
.prc-main { display: grid; grid-template-columns: 1fr 230px; gap: 12px; align-items: start; }
.prc-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.prc-table th { font-size: 10px; font-weight: 600; color: #64748B; text-align: left; padding: 4px 6px; border-bottom: 1.5px solid #E2E8F0; }
.prc-table td { padding: 3px 6px; border-bottom: 1px solid #F1F3F8; }
.prc-table .num { text-align: right; width: 100px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.prc-table .neg { color: #BE123C; }
.prc-sum { border: 1px solid #E6E8F0; border-radius: 8px; padding: 6px 10px; }
.prc-sum div { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; font-variant-numeric: tabular-nums; }
.prc-sum .grand { margin: 4px -4px; padding: 5px 6px; background: #4F46E5; color: #fff; border-radius: 6px; font-weight: 700; font-size: 13px; }
.prc-sum .ok { color: #15803D; font-weight: 600; }
.prc-sum .bad { color: #BE123C; font-weight: 600; }
.prc-sum .muted { color: #64748B; }
.prc-foot { margin-top: auto; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; padding-top: 8px; font-size: 10.5px; color: #64748B; }
.prc-sign { text-align: center; color: #0F172A; }
.prc-sign .line { width: 150px; border-bottom: 1px dotted #94A3B8; height: 22px; margin-bottom: 2px; }
`;

const money = (n) => (Number(n) || 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pick = (items, name) => (items || []).find((i) => i.description === name);

const PrintableReceiptPage = ({ bill, apartmentData, copyTitle }) => {
    const apt = apartmentData?.result || {};
    const logo = apt.logo && !/placehold\.co/.test(apt.logo) ? apt.logo : null;
    const phones = (apt.phones || []).map((p) => p.number).filter(Boolean).join(", ");

    const billDoc = bill.billId || {};
    const no = String(billDoc.billId || bill.paymentId || "").replace("BILL", "RCPT").replace("PAY", "RCPT");
    const period = `${bill.billingPeriod?.month || "-"} ${bill.billingPeriod?.year ? Number(bill.billingPeriod.year) + 543 : ""}`;

    // ยอดสรุป (มาจาก lineItems ที่หน้า PaymentsPage เตรียมไว้)
    const items = bill.lineItems || [];
    const thisPayment = Number(pick(items, "ค่าบริการตามบิล")?.amount ?? bill.totalAmount) || 0;
    const penalty = Number(pick(items, "ค่าปรับ")?.amount) || 0;
    const received = Number(pick(items, "ยอดรวมทั้งหมด")?.amount ?? bill.totalAmount) || 0;
    const billTotal = Number(billDoc.totalAmount) || 0;
    const paidSoFar = Number(pick(items, "ยอดชำระแล้ว")?.amount ?? billDoc.paidAmount) || 0;
    const excess = Number(pick(items, "ชำระเกิน")?.amount) || 0;
    const remaining = Math.max(0, Math.round((billTotal + penalty - paidSoFar) * 100) / 100);

    const rows = (bill.paidItems || []).length
        ? bill.paidItems.map((p) => ({ name: p.categoryName || p.description || "-", amount: Number(p.paidAmount ?? p.amount) || 0 }))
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
                                <td>{r.name}</td>
                                <td className={`num${r.amount < 0 ? " neg" : ""}`}>{money(r.amount)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                <div className="prc-sum">
                    {billTotal > 0 && <div className="muted"><span>ยอดบิล</span><span>{money(billTotal)}</span></div>}
                    <div><span>ชำระครั้งนี้</span><span>{money(thisPayment)}</span></div>
                    {penalty > 0 && <div><span>ค่าปรับ</span><span>{money(penalty)}</span></div>}
                    <div className="grand"><span>รับเงินทั้งสิ้น</span><span>{money(received)}</span></div>
                    {paidSoFar > 0 && <div className="muted"><span>ชำระสะสมของบิล</span><span>{money(paidSoFar)}</span></div>}
                    {excess > 0 && <div className="ok"><span>ชำระเกิน</span><span>{money(excess)}</span></div>}
                    {excess <= 0 && remaining > 0 && <div className="bad"><span>ค้างชำระ</span><span>{money(remaining)}</span></div>}
                </div>
            </div>

            <div className="prc-foot">
                <div>ชำระโดย: {bill.paymentMethod || "-"}<br />พิมพ์เมื่อ {dayjs().format("DD/MM/BBBB HH:mm")}</div>
                <div className="prc-sign"><div className="line" />ผู้รับเงิน</div>
            </div>
        </div>
    );
};

export default PrintableReceiptPage;
