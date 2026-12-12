// TC-SUB-001, TC-SUB-002, TC-SUB-009, TC-SUB-011 (subscription plans) — Unit tests (pure)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { statusOf, hasFeature, nextEndDate } = require('../adapters/services/subscription.js');

const DAY = 24 * 3600 * 1000;

test('TC-SUB-001 statusOf: legacy active', () => {
    const s = statusOf({ plan: 'legacy' });
    assert.equal(s.state, 'active');
    assert.equal(s.readOnly, false);
});

test('TC-SUB-001 statusOf: trial อนาคต → active', () => {
    const s = statusOf({ plan: 'trial', trialEndsAt: new Date(Date.now() + 10 * DAY) });
    assert.equal(s.state, 'active');
    assert.equal(s.readOnly, false);
    assert.ok(s.daysLeft >= 9);
});

test('TC-SUB-001 statusOf: trial หมดอายุ → expired', () => {
    const s = statusOf({ plan: 'trial', trialEndsAt: new Date(Date.now() - 1) });
    assert.equal(s.state, 'expired');
    assert.equal(s.readOnly, true);
});

test('TC-SUB-001 statusOf: trial ไม่มีวันหมด → expired', () => {
    const s = statusOf({ plan: 'trial' });
    assert.equal(s.state, 'expired');
    assert.equal(s.readOnly, true);
});

test('TC-SUB-009 statusOf: basic อยู่ใน grace', () => {
    const s = statusOf({ plan: 'basic', planEndsAt: new Date(Date.now() - 3 * DAY) });
    assert.equal(s.state, 'grace');
    assert.equal(s.readOnly, false);
});

test('TC-SUB-009 statusOf: basic เลย grace → expired', () => {
    const s = statusOf({ plan: 'basic', planEndsAt: new Date(Date.now() - 30 * DAY) });
    assert.equal(s.state, 'expired');
    assert.equal(s.readOnly, true);
});

test('TC-SUB-002 hasFeature: lineOA ตาม plan', () => {
    assert.equal(hasFeature({ plan: 'trial' }, 'lineOA'), true);
    assert.equal(hasFeature({ plan: 'basic' }, 'lineOA'), false);
    assert.equal(hasFeature({ plan: 'legacy' }, 'paymentGateway'), true);
});

test('TC-SUB-002 hasFeature: owner null → ไม่บล็อก', () => {
    assert.equal(hasFeature(null, 'lineOA'), true);
    assert.equal(hasFeature(undefined, 'lineOA'), true);
});

test('TC-SUB-011 nextEndDate: ต่อจากวันหมดเดิม (แผนเดียวกัน)', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const d = nextEndDate({ plan: 'basic', planEndsAt: new Date('2026-02-01T00:00:00Z') }, 'basic', 'monthly', now);
    assert.equal(d.getFullYear(), 2026);
    assert.equal(d.getMonth(), 2); // March (0-based)
});

test('TC-SUB-011 nextEndDate: yearly ต่อ 12 เดือน', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const d = nextEndDate({}, 'basic', 'yearly', now);
    assert.equal(d.getFullYear(), 2027);
    assert.equal(d.getMonth(), 0);
});
