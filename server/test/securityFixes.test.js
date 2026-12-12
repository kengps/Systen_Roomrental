// BUG-004/006/007: escape การค้นหา, ตรวจชนิดไฟล์จากเนื้อไฟล์, จำกัดการลองรหัสผ่าน
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { detectMime } = require('../utils/fileSignature');
const limiter = require('../utils/loginLimiter');

const pad = (head) => Buffer.concat([Buffer.from(head), Buffer.alloc(16)]);

test('detectMime: real image/pdf signatures', () => {
    assert.equal(detectMime(pad([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
    assert.equal(detectMime(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
    assert.equal(detectMime(pad(Buffer.from('GIF89a'))), 'image/gif');
    assert.equal(detectMime(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')])), 'image/webp');
    assert.equal(detectMime(pad(Buffer.from('%PDF-1.7'))), 'application/pdf');
});

test('detectMime: spoofed content is rejected', () => {
    assert.equal(detectMime(pad(Buffer.from('<html><script>alert(1)</script>'))), null);
    assert.equal(detectMime(pad(Buffer.from('MZ\x90\x00'))), null); // exe
    assert.equal(detectMime(Buffer.from('%PDF')), null); // สั้นเกิน
});

test('login limiter: locks after 5 wrong attempts for same ip+user', () => {
    limiter._reset();
    for (let i = 0; i < limiter.MAX_PER_USER - 1; i++) limiter.fail('1.1.1.1', 'keng');
    assert.equal(limiter.retryAfter('1.1.1.1', 'keng'), 0);
    limiter.fail('1.1.1.1', 'KENG'); // ไม่สนตัวพิมพ์เล็กใหญ่
    assert.ok(limiter.retryAfter('1.1.1.1', 'keng') > 0);
    assert.equal(limiter.retryAfter('2.2.2.2', 'keng'), 0); // IP อื่นไม่โดน
});

test('login limiter: success clears user counter', () => {
    limiter._reset();
    for (let i = 0; i < 4; i++) limiter.fail('1.1.1.1', 'a');
    limiter.success('1.1.1.1', 'a');
    for (let i = 0; i < 4; i++) limiter.fail('1.1.1.1', 'a');
    assert.equal(limiter.retryAfter('1.1.1.1', 'a'), 0);
});

test('login limiter: one IP trying many usernames gets locked', () => {
    limiter._reset();
    for (let i = 0; i < limiter.MAX_PER_IP; i++) limiter.fail('3.3.3.3', `user${i}`);
    assert.ok(limiter.retryAfter('3.3.3.3', 'someoneelse') > 0);
});

test('search escape: regex specials are literal', () => {
    // ใช้ตัว escape แบบเดียวกับ listUsers
    const esc = (s) => s.slice(0, 64).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(esc('(a+)+$'), 'i');
    assert.ok(re.test('x(a+)+$y'));
    assert.ok(!re.test('aaaa'));
    assert.equal(esc('x'.repeat(200)).length, 64);
});
