// TC-NTF-001, TC-NTF-002 (notify settings normalize) — Unit tests (pure function)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeSettings } = require('../adapters/services/telegramNotify.js');

test('TC-NTF-001 normalizeSettings: defaults', () => {
    const s = normalizeSettings({});
    assert.equal(s.billIssued, true);
    assert.equal(s.paymentResult, true);
    assert.equal(s.billChanges, true);
    assert.equal(s.announcements, true);
    assert.deepEqual(s.channels, { line: true, telegram: true });
    assert.deepEqual(s.remindBeforeDays, [3, 1]);
    assert.equal(s.sendHour, 9);
});

test('TC-NTF-002 normalizeSettings: channels ทั้งคู่ false → บังคับ telegram', () => {
    const s = normalizeSettings({ channels: { line: false, telegram: false } });
    assert.deepEqual(s.channels, { line: false, telegram: true });
});

test('TC-NTF-002 normalizeSettings: line false เก็บไว้', () => {
    const s = normalizeSettings({ channels: { line: false, telegram: true } });
    assert.deepEqual(s.channels, { line: false, telegram: true });
});

test('TC-NTF-002 normalizeSettings: channels หาย → default เปิดทั้งคู่', () => {
    const s = normalizeSettings({ channels: undefined });
    assert.deepEqual(s.channels, { line: true, telegram: true });
});

test('TC-NTF-* normalizeSettings: ค่าไม่ใช่ false = ถือว่าเปิด', () => {
    const s = normalizeSettings({ channels: { line: false, telegram: 'yes' } });
    assert.deepEqual(s.channels, { line: false, telegram: true });
});

test('TC-NTF-* normalizeSettings: clamp ค่า', () => {
    const s = normalizeSettings({ sendHour: 99, overdueEveryDays: 0, overdueMaxTimes: 99 });
    assert.equal(s.sendHour, 23);
    assert.equal(s.overdueEveryDays, 1);
    assert.equal(s.overdueMaxTimes, 30);
});

test('TC-NTF-* normalizeSettings: remindBeforeDays sort + unique + clamp', () => {
    // 0 → clamp เป็น 1, 40 → clamp เป็น 30, 3 ซ้ำ → unique, เรียงมากไปน้อย
    const s = normalizeSettings({ remindBeforeDays: [1, 3, 3, 0, 40] });
    assert.deepEqual(s.remindBeforeDays, [30, 3, 1]);
});
