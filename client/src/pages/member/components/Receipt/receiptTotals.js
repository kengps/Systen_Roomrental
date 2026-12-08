/** ยอดสรุปท้ายใบเสร็จ: ยอดรวมที่ต้องชำระ / ชำระแล้ว / ส่วนเกิน (หรือค้างชำระ) */
export function receiptTotals(bill = {}) {
    const total = Number(bill.totalAmount) || 0;
    const penalty = Number(bill.penaltyAmount) || 0;
    const due = total + penalty;
    const paid = Number(bill.paidAmount) || 0;
    const diff = Math.round((paid - due) * 100) / 100;
    return { total, penalty, due, paid, excess: diff > 0 ? diff : 0, remaining: diff < 0 ? -diff : 0 };
}
