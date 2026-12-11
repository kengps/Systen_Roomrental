import { receiptTotals } from './receiptTotals';
import dayjs from 'dayjs';

const money = (n) => (Number(n) || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const thaiDate = (d) => (d ? new Date(d).toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' }) : '-');
const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const period = (p) => {
    if (!p?.month) return '-';
    const y = Number(p.year) || 0;
    return `${MONTHS[p.month - 1] || p.month} ${y && y < 2400 ? y + 543 : y}`;
};
const hasUnits = (it) => it?.previousUnit !== undefined && it?.previousUnit !== null && it?.currentUnit !== undefined && it?.currentUnit !== null;

/**
 * HTML ใบเสร็จสำหรับพิมพ์ (ฝั่งผู้เช่า)
 * extra.roomNumber — เลขห้องสำรองเมื่อบิลไม่ได้เก็บไว้ ; extra.apartment — ข้อมูลหอ (ชื่อ ที่อยู่ เบอร์)
 */
export const generateReceiptHtml = (bill = {}, extra = {}) => {
    const t = receiptTotals(bill);
    const apt = extra.apartment || {};
    const room = bill.roomNumber || extra.roomNumber || '-';
    const tenantName = `${bill.tenant?.firstName || ''} ${bill.tenant?.lastName || ''}`.trim() || '-';
    const no = String(bill.billNumber || bill.billId || '').replace(/^BILL/, 'RCPT');
    const phones = (apt.phones || []).map((p) => esc(p.number)).filter(Boolean).join(', ');
    const paidOff = t.remaining <= 0 && t.paid > 0;

    const rows = (bill.items || []).map((it) => `
        <tr>
            <td>
                <div class="it-name">${esc(it.categoryName || it.description || '-')}</div>
                ${it.description && it.description !== it.categoryName ? `<div class="it-sub">${esc(it.description)}</div>` : ''}
                ${hasUnits(it) ? `<div class="it-sub">หน่วยก่อนหน้า: ${esc(it.previousUnit)} → ปัจจุบัน: ${esc(it.currentUnit)} = <b>${esc(it.currentUnit - it.previousUnit)}</b> หน่วย</div>` : ''}
            </td>
            <td class="num">${it.unitPrice ? money(it.unitPrice) : '-'}</td>
            <td class="num strong">${money(it.amount)}</td>
        </tr>`).join('');

    return `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ใบเสร็จ ${esc(no)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 24px; background: #F4F5F9; color: #0F172A; font-family: 'Sarabun', 'Noto Sans Thai', sans-serif; font-size: 14px; line-height: 1.5;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .rc { max-width: 680px; margin: 0 auto; background: #fff; border: 1px solid #E6E8F0; border-radius: 16px; overflow: hidden; }
  .rc-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding: 22px 26px; background: #0F172A; color: #fff; }
  .rc-apt { font-size: 18px; font-weight: 700; }
  .rc-apt-sub { font-size: 12px; color: #A5B0C6; margin-top: 2px; }
  .rc-title { text-align: right; }
  .rc-title h1 { margin: 0; font-size: 20px; font-weight: 700; }
  .rc-title div { font-size: 11px; letter-spacing: .2em; color: #A5B4FC; }
  .rc-body { padding: 22px 26px 26px; }
  .rc-info { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 18px; }
  .rc-box { background: #F8F9FC; border: 1px solid #EEF0F5; border-radius: 10px; padding: 8px 12px; }
  .rc-box small { display: block; font-size: 11px; color: #64748B; }
  .rc-box b { font-size: 14px; }
  .rc-box.room { background: #EEF0FF; border-color: #C7CCF5; }
  .rc-box.room b { color: #4F46E5; font-size: 18px; }
  table { width: 100%; border-collapse: collapse; }
  thead th { font-size: 12px; font-weight: 600; color: #64748B; text-align: left; padding: 8px 10px; border-bottom: 2px solid #E6E8F0; }
  tbody td { padding: 10px; border-bottom: 1px solid #F1F3F8; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  th.num { text-align: right; }
  .strong { font-weight: 700; }
  .it-name { font-weight: 600; }
  .it-sub { font-size: 12px; color: #64748B; }
  .rc-sum { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-top: 16px; }
  .rc-stamp { border: 2px solid #16A34A; color: #16A34A; border-radius: 10px; padding: 6px 14px; font-weight: 700; font-size: 16px; transform: rotate(-6deg); }
  .rc-stamp.part { border-color: #D97706; color: #D97706; }
  .rc-tot { min-width: 280px; margin-left: auto; }
  .rc-tot div { display: flex; justify-content: space-between; padding: 4px 0; }
  .rc-tot .grand { margin-top: 6px; padding: 10px 12px; background: #4F46E5; color: #fff; border-radius: 10px; font-size: 16px; font-weight: 700; }
  .rc-tot .ok { color: #15803D; font-weight: 600; }
  .rc-tot .bad { color: #BE123C; font-weight: 600; }
  .rc-foot { display: flex; justify-content: space-between; gap: 12px; margin-top: 22px; padding-top: 12px; border-top: 1px dashed #E2E8F0; font-size: 12px; color: #64748B; }
  @media print { body { background: #fff; padding: 0; } .rc { border-color: #E6E8F0; } }
  @media (max-width: 560px) { body { padding: 12px; } .rc-info { grid-template-columns: 1fr 1fr; } .rc-top { flex-direction: column; } .rc-title { text-align: left; } .rc-tot { min-width: 0; width: 100%; } }
</style>
</head>
<body>
<div class="rc">
  <div class="rc-top">
    <div>
      <div class="rc-apt">${esc(apt.apartmentName || 'ใบเสร็จรับเงิน')}</div>
      ${apt.addressLine ? `<div class="rc-apt-sub">${esc(apt.addressLine)}</div>` : ''}
      ${phones ? `<div class="rc-apt-sub">โทร ${phones}</div>` : ''}
    </div>
    <div class="rc-title"><h1>ใบเสร็จรับเงิน</h1><div>RECEIPT</div></div>
  </div>
  <div class="rc-body">
    <div class="rc-info">
      <div class="rc-box room"><small>ห้อง</small><b>${esc(room)}</b></div>
      <div class="rc-box"><small>ผู้เช่า</small><b>${esc(tenantName)}</b></div>
      <div class="rc-box"><small>รอบบิล</small><b>${esc(period(bill.billingPeriod))}</b></div>
      <div class="rc-box"><small>เลขที่</small><b>${esc(no || '-')}</b></div>
      <div class="rc-box"><small>วันที่ชำระ</small><b>${esc(thaiDate(bill.paidDate || bill.paymentHistory?.at?.(-1)?.paymentDate || bill.billDate))}</b></div>
      <div class="rc-box"><small>ครบกำหนด</small><b>${esc(thaiDate(bill.dueDate))}</b></div>
    </div>

    <table>
      <thead><tr><th>รายการ</th><th class="num">ราคา/หน่วย</th><th class="num">จำนวนเงิน (บาท)</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>

    <div class="rc-sum">
      ${t.paid > 0 ? `<div class="rc-stamp${paidOff ? '' : ' part'}">${paidOff ? 'ชำระแล้ว' : 'ชำระบางส่วน'}</div>` : '<div></div>'}
      <div class="rc-tot">
        <div><span>รวมค่าใช้จ่าย</span><span class="num">${money(t.total)}</span></div>
        ${t.penalty > 0 ? `<div><span>ค่าปรับ</span><span class="num">${money(t.penalty)}</span></div>` : ''}
        <div class="grand"><span>ยอดที่ต้องชำระ</span><span class="num">${money(t.due)} ฿</span></div>
        <div><span>ชำระแล้ว</span><span class="num strong">${money(t.paid)}</span></div>
        ${t.excess > 0 ? `<div class="ok"><span>ส่วนเกิน (ชำระเกิน)</span><span class="num">${money(t.excess)}</span></div>` : ''}
        ${t.remaining > 0 ? `<div class="bad"><span>ค้างชำระ</span><span class="num">${money(t.remaining)}</span></div>` : ''}
      </div>
    </div>

    <div class="rc-foot">
      <span>ขอบคุณที่ชำระเงิน</span>
      <span>พิมพ์เมื่อ ${dayjs().format('DD/MM/YYYY HH:mm')}</span>
    </div>
  </div>
</div>
<script>
  window.onload = function () {
    var go = function () { window.print(); setTimeout(function () { window.close(); }, 500); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
  };
</script>
</body>
</html>`;
};
