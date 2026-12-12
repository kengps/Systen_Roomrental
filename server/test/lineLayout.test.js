// โมดูล LINE: ตรวจแบบ Rich Menu และคำนวณพื้นที่กดตามข้อจำกัดของ LINE
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeDesign, computeAreas, toLineRichMenu } = require('../line/services/layout');

const PAGES = { bills: {}, repairs: {} };
const btn = (label, action = { type: 'page', page: 'bills' }) => ({ label, action });
const design = (rows, extra = {}) => ({ size: 'full', chatBarText: 'เมนู', rows: rows.map((n) => ({ buttons: Array.from({ length: n }, (_, i) => btn(`ปุ่ม${i}`)) })), ...extra });

test('valid design: 1 + 3 buttons', () => {
    const r = normalizeDesign(design([1, 3]), PAGES);
    assert.ok(r.ok, r.error);
    assert.equal(r.design.rows[1].buttons.length, 3);
});

test('rejects more than 20 buttons in total', () => {
    const r = normalizeDesign(design([6, 6, 6, 3]), PAGES);
    assert.equal(r.ok, false);
    assert.match(r.error, /20/);
});

test('rejects too many rows for half size', () => {
    const r = normalizeDesign(design([2, 2, 2], { size: 'half' }), PAGES);
    assert.equal(r.ok, false);
});

test('rejects more than 6 per row, empty row, long chat bar text', () => {
    assert.equal(normalizeDesign(design([7]), PAGES).ok, false);
    assert.equal(normalizeDesign(design([0]), PAGES).ok, false);
    assert.equal(normalizeDesign(design([1], { chatBarText: 'ข้อความยาวเกินสิบสี่ตัวอักษร' }), PAGES).ok, false);
});

test('rejects bad actions', () => {
    const one = (action) => normalizeDesign({ size: 'full', chatBarText: 'เมนู', rows: [{ buttons: [btn('a', action)] }] }, PAGES).ok;
    assert.equal(one({ type: 'page', page: 'nope' }), false);
    assert.equal(one({ type: 'uri', uri: 'http://insecure.example' }), false);
    assert.equal(one({ type: 'uri', uri: 'javascript:alert(1)' }), false);
    assert.equal(one({ type: 'message', text: '' }), false);
    assert.equal(one({ type: 'uri', uri: 'https://example.com' }), true);
    assert.equal(one({ type: 'message', text: 'ติดต่อเจ้าของหอ' }), true);
});

test('areas tile the whole image without gaps or overlap', () => {
    const { design: d } = normalizeDesign(design([1, 3, 2]), PAGES);
    const areas = computeAreas(d);
    assert.equal(areas.length, 6);
    const sum = areas.reduce((s, a) => s + a.bounds.width * a.bounds.height, 0);
    assert.equal(sum, 2500 * 1686);
    for (const a of areas) {
        assert.ok(a.bounds.x + a.bounds.width <= 2500 && a.bounds.y + a.bounds.height <= 1686);
    }
});

test('LINE object: page buttons open LIFF url, message buttons send text, labels ≤ 20', () => {
    const { design: d } = normalizeDesign({
        size: 'half', chatBarText: 'เมนู',
        rows: [{ buttons: [btn('บิล / ชำระค่าเช่าประจำเดือนนี้ทั้งหมด'), btn('ติดต่อ', { type: 'message', text: 'ติดต่อเจ้าของหอ' })] }],
    }, PAGES);
    const obj = toLineRichMenu(d, { name: 'x', pageUri: (p) => `https://liff.line.me/123-abc?to=${p}` });
    assert.deepEqual(obj.size, { width: 2500, height: 843 });
    assert.equal(obj.areas[0].action.uri, 'https://liff.line.me/123-abc?to=bills');
    assert.ok(obj.areas[0].action.label.length <= 20);
    assert.deepEqual(obj.areas[1].action, { type: 'message', label: 'ติดต่อ', text: 'ติดต่อเจ้าของหอ' });
});

test('button background image: only uploaded image keys, overlay clamped', () => {
    const mk = (image, overlay) => normalizeDesign({ size: 'full', chatBarText: 'เมนู', rows: [{ buttons: [{ label: 'a', image, overlay, action: { type: 'page', page: 'bills' } }] }] }, PAGES);
    const ok = mk({ key: 'apartments/uploads/1700-abc.jpg' }, 2);
    assert.deepEqual(ok.design.rows[0].buttons[0].image, { key: 'apartments/uploads/1700-abc.jpg' });
    assert.equal(ok.design.rows[0].buttons[0].overlay, 0.8);
    assert.equal(mk({ key: '../../etc/passwd' }).design.rows[0].buttons[0].image, null);
    assert.equal(mk({ key: 'https://evil.example/x.jpg' }).design.rows[0].buttons[0].image, null);
});

test('whole-image mode requires an uploaded image', () => {
    const base = { size: 'full', chatBarText: 'เมนู', mode: 'image', rows: [{ buttons: [btn('a'), btn('b')] }] };
    assert.equal(normalizeDesign(base, PAGES).ok, false);
    const r = normalizeDesign({ ...base, bgImage: { key: 'apartments/uploads/menu.png' } }, PAGES);
    assert.ok(r.ok);
    assert.equal(r.design.mode, 'image');
});
