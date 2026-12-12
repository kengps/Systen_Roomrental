// TC-BILL-002, TC-BILL-003, TC-BILL-* (late fee) — Unit tests (pure functions)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
    normalizePolicy, computeDueDate, computeLateFee, lateFeeForBill, validateLateFeeAdjust,
} = require('../adapters/services/lateFee.js');

test('TC-BILL-002 normalizePolicy: ค่าเริ่มต้น', () => {
    assert.deepEqual(normalizePolicy({}), { paymentDueDate: 5, lateFeePerDay: 0, maxLateFee: 0 });
});

test('TC-BILL-002 normalizePolicy: clamp ค่าต่ำสุด', () => {
    assert.deepEqual(
        normalizePolicy({ paymentDueDate: 0, lateFeePerDay: -5, maxLateFee: -10 }),
        { paymentDueDate: 1, lateFeePerDay: 0, maxLateFee: 0 },
    );
});

test('TC-BILL-002 normalizePolicy: clamp ค่าสูงสุด', () => {
    assert.deepEqual(
        normalizePolicy({ paymentDueDate: 40, lateFeePerDay: 100, maxLateFee: 500 }),
        { paymentDueDate: 31, lateFeePerDay: 100, maxLateFee: 500 },
    );
});

test('TC-BILL-002 computeDueDate: เดือนถัดไป (พ.ศ.)', () => {
    const due = computeDueDate({ month: 1, year: 2569 }, 5, new Date('2026-01-15T00:00:00Z'));
    assert.equal(due.toISOString(), '2026-02-05T16:59:59.999Z');
});

test('TC-BILL-002 computeDueDate: ธันวาคมข้ามปี', () => {
    const due = computeDueDate({ month: 12, year: 2569 }, 5, new Date('2026-12-01T00:00:00Z'));
    assert.equal(due.toISOString(), '2027-01-05T16:59:59.999Z');
});

test('TC-BILL-002 computeDueDate: ปี ค.ศ.', () => {
    const due = computeDueDate({ month: 1, year: 2026 }, 5, new Date('2026-01-15T00:00:00Z'));
    assert.equal(due.toISOString(), '2026-02-05T16:59:59.999Z');
});

test('TC-BILL-003 computeLateFee: ไม่มี dueDate', () => {
    assert.deepEqual(
        computeLateFee({ dueDate: null, lateFeePerDay: 100, maxLateFee: 0 }),
        { amount: 0, daysLate: 0, perDay: 100, cap: 0, capped: false, dueDate: null },
    );
});

test('TC-BILL-003 computeLateFee: ถึงเพดาน (capped)', () => {
    const r = computeLateFee(
        { dueDate: new Date('2020-01-01T00:00:00Z'), lateFeePerDay: 50, maxLateFee: 100 },
        new Date('2020-01-05T00:00:00Z'),
    );
    assert.equal(r.daysLate, 4);
    assert.equal(r.amount, 100);
    assert.equal(r.capped, true);
});

test('TC-BILL-003 computeLateFee: ไม่จำกัดเพดาน', () => {
    const r = computeLateFee(
        { dueDate: new Date('2020-01-01T00:00:00Z'), lateFeePerDay: 50, maxLateFee: 0 },
        new Date('2020-01-05T00:00:00Z'),
    );
    assert.equal(r.amount, 200);
    assert.equal(r.capped, false);
});

test('TC-BILL-* lateFeeForBill: cancelled → 0 + frozen', () => {
    const r = lateFeeForBill({ status: 'cancelled', dueDate: new Date('2020-01-01'), totalAmount: 100, penaltyAmount: 50 }, { lateFeePerDay: 10 });
    assert.equal(r.amount, 0);
    assert.equal(r.frozen, true);
});

test('TC-BILL-* lateFeeForBill: live pending ยังเดิน', () => {
    const r = lateFeeForBill({ status: 'pending', dueDate: new Date('2020-01-01T00:00:00Z') }, { lateFeePerDay: 10, maxLateFee: 0 }, new Date('2020-01-03T00:00:00Z'));
    assert.equal(r.frozen, false);
    assert.equal(r.daysLate, 2);
});

test('TC-BILL-* lateFeeForBill: paid → ใช้ penaltyAmount + frozen', () => {
    const r = lateFeeForBill({ status: 'paid', dueDate: new Date('2020-01-01'), penaltyAmount: 30 });
    assert.equal(r.amount, 30);
    assert.equal(r.frozen, true);
});

test('TC-BILL-* lateFeeForBill: เจ้าของแก้ค่าปรับ (override)', () => {
    const r = lateFeeForBill(
        { status: 'pending', dueDate: new Date('2020-01-01'), lateFeeOverride: { amount: 10, reason: 'ลดให้' } },
        { lateFeePerDay: 100 },
    );
    assert.equal(r.amount, 10);
    assert.equal(r.frozen, true);
    assert.equal(r.overridden, true);
});

test('TC-BILL-* validateLateFeeAdjust: ไม่พบบิล', () => {
    assert.equal(validateLateFeeAdjust(null, 10, 'เหตุผล', 100).ok, false);
});

test('TC-BILL-* validateLateFeeAdjust: บิล paid แก้ไม่ได้', () => {
    assert.equal(validateLateFeeAdjust({ status: 'paid' }, 10, 'เหตุผล', 100).ok, false);
});

test('TC-BILL-* validateLateFeeAdjust: ยอดติดลบ', () => {
    assert.equal(validateLateFeeAdjust({ status: 'pending' }, -1, 'เหตุผล', 100).ok, false);
});

test('TC-BILL-* validateLateFeeAdjust: เกินเพดาน', () => {
    assert.equal(validateLateFeeAdjust({ status: 'pending' }, 120, 'เหตุผล', 100).ok, false);
});

test('TC-BILL-* validateLateFeeAdjust: เหตุผลสั้น', () => {
    assert.equal(validateLateFeeAdjust({ status: 'pending' }, 50, 'ab', 100).ok, false);
});

test('TC-BILL-* validateLateFeeAdjust: ถูกต้อง', () => {
    const r = validateLateFeeAdjust({ status: 'pending' }, 50, 'เหตุผล', 100);
    assert.equal(r.ok, true);
    assert.equal(r.amount, 50);
});
