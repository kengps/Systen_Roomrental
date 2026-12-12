// TC-BILL-005 (bill integrity sign/verify) — Unit tests (pure, no DB)
const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'qa-test-secret';

const { canonical, signatureOf, verify } = require('../adapters/services/billIntegrity.js');

const bill = () => ({
    _id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
    apartment: 'bbbbbbbbbbbbbbbbbbbbbbbb',
    tenant: 'cccccccccccccccccccccccc',
    billingPeriod: { month: 1, year: 2569 },
    dueDate: new Date('2026-02-05T16:59:59.999Z'),
    items: [{ itemId: 'i1', categoryName: 'ค่าเช่า', description: '', quantity: 1, unitPrice: 3500, amount: 3500 }],
    totalAmount: 3500,
    lateFeePolicy: { paymentDueDate: 5, lateFeePerDay: 100, maxLateFee: 0 },
});

test('TC-BILL-005 canonical: คงที่ (ไม่ขึ้นลำดับฟิลด์)', () => {
    assert.equal(canonical(bill()), canonical(bill()));
});

test('TC-BILL-005 canonical: เปลี่ยนเมื่อแก้ยอด', () => {
    const a = bill();
    const b = bill();
    b.totalAmount = 9999;
    assert.notEqual(canonical(a), canonical(b));
});

test('TC-BILL-005 sign + verify: ok', () => {
    const b = bill();
    const sig = signatureOf(b);
    assert.ok(sig);
    assert.equal(verify({ ...b, integrity: { sig } }), 'ok');
});

test('TC-BILL-005 verify: mismatch หลังแก้ยอด', () => {
    const b = bill();
    const sig = signatureOf(b);
    const tampered = bill();
    tampered.totalAmount = 9999;
    assert.equal(verify({ ...tampered, integrity: { sig } }), 'mismatch');
});

test('TC-BILL-005 verify: unsigned (ไม่มี integrity.sig)', () => {
    assert.equal(verify(bill()), 'unsigned');
});

test('TC-BILL-005 signature: ไม่มี secret → null / nokey', () => {
    const savedJ = process.env.JWT_SECRET;
    const savedB = process.env.BILL_SIGNING_SECRET;
    process.env.JWT_SECRET = '';
    process.env.BILL_SIGNING_SECRET = '';
    try {
        assert.equal(signatureOf(bill()), null);
        assert.equal(verify(bill()), 'nokey');
    } finally {
        if (savedJ === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = savedJ;
        if (savedB === undefined) delete process.env.BILL_SIGNING_SECRET; else process.env.BILL_SIGNING_SECRET = savedB;
    }
});
