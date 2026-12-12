// TC-BILL-004, TC-MTR-* (rate per billing period) — Unit tests (pure functions)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
    periodKey, currentPeriodKey, resolveMeter, resolveServicePrice, addToSchedule, effectiveKeyFrom,
} = require('../adapters/services/ratePeriods.js');

test('TC-BILL-004 periodKey: พ.ศ. โดยตรง', () => {
    assert.equal(periodKey({ month: 1, year: 2569 }), 2569 * 12 + 0);
});

test('TC-BILL-004 periodKey: ค.ศ. แปลงเป็น พ.ศ.', () => {
    assert.equal(periodKey({ month: 12, year: 2026 }), 2569 * 12 + 11);
});

test('TC-BILL-004 periodKey: invalid', () => {
    assert.equal(periodKey({ month: 13, year: 2026 }), null);
    assert.equal(periodKey({ month: 0, year: 2026 }), null);
    assert.equal(periodKey(null), null);
    assert.equal(periodKey(undefined), null);
    assert.equal(periodKey({}), null);
});

test('TC-BILL-004 currentPeriodKey: เวลาไทย', () => {
    const now = new Date('2026-01-15T00:00:00Z'); // 07:00 BKK
    assert.equal(currentPeriodKey(now), periodKey({ month: 1, year: 2569 }));
});

test('TC-BILL-004 resolveMeter: ใช้อัตรา schedule ที่มีผล', () => {
    const k = periodKey({ month: 1, year: 2569 });
    const meter = {
        billingType: 'perUnit', rate: 5,
        schedule: [{ effectiveFrom: k, rate: 6, changedAt: '2026-01-01T00:00:00Z' }],
    };
    assert.equal(resolveMeter(meter, k).rate, 6);
    assert.equal(resolveMeter(meter, k - 1).rate, 5);
});

test('TC-BILL-004 resolveServicePrice: ราคาตามรอบ', () => {
    const k = periodKey({ month: 2, year: 2569 });
    const svc = { price: 100, priceSchedule: [{ effectiveFrom: k, price: 120 }] };
    assert.equal(resolveServicePrice(svc, k), 120);
    assert.equal(resolveServicePrice(svc, k - 1), 100);
});

test('TC-BILL-004 addToSchedule: ทับแผนที่ยังไม่ถึง', () => {
    const k1 = periodKey({ month: 2, year: 2569 });
    const k2 = periodKey({ month: 3, year: 2569 });
    const out = addToSchedule([{ effectiveFrom: k2, price: 999 }, { effectiveFrom: k1, price: 111 }], { effectiveFrom: k2, price: 222 });
    assert.equal(out.length, 2);
    assert.equal(out.find((e) => e.effectiveFrom === k2).price, 222);
});

test('TC-BILL-004 effectiveKeyFrom: current/next/object', () => {
    const now = new Date('2026-01-15T00:00:00Z');
    const cur = currentPeriodKey(now);
    assert.equal(effectiveKeyFrom('current', now), cur);
    assert.equal(effectiveKeyFrom('next', now), cur + 1);
    assert.equal(effectiveKeyFrom(undefined, now), cur + 1);
    // ย้อนหลังไม่ได้ → clamp เป็นเดือนนี้
    assert.equal(effectiveKeyFrom({ month: 12, year: 2025 }, now), cur);
});
