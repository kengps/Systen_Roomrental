// DB integration tests — ต่อ Test DB แยก (ไม่ใช้ production .env/MONGODB)
// TC-DB-001 (CRUD), TC-DB-002 (unique constraint), TC-DB-003 (transaction rollback)
// จะ SKIP อัตโนมัติถ้าไม่มี Mongo จริงที่ 127.0.0.1:27017 หรือไม่รองรับ transaction
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

// ใช้ Test DB แยกเสมอ ห้ามใช้ process.env.MONGODB (production)
const TEST_URI = process.env.MONGODB_TEST || 'mongodb://127.0.0.1:27017/roomrental_qa_test';

let connected = false;

before(async () => {
    try {
        await mongoose.connect(TEST_URI, { serverSelectionTimeoutMS: 3000 });
        connected = true;
    } catch (e) {
        connected = false;
    }
});

after(async () => {
    if (connected) {
        try { await mongoose.connection.dropDatabase(); } catch {}
        await mongoose.disconnect();
    }
});

test('TC-DB-001 CRUD: create/read/update/delete', async (t) => {
    if (!connected) { t.skip('No local test DB (127.0.0.1:27017)'); return; }
    const Model = mongoose.model('QaTemp', new mongoose.Schema({ name: String, n: Number }));
    const doc = await Model.create({ name: 'qa', n: 1 });
    assert.ok(doc._id);
    assert.equal((await Model.findById(doc._id)).n, 1);
    await Model.updateOne({ _id: doc._id }, { $set: { n: 2 } });
    assert.equal((await Model.findById(doc._id)).n, 2);
    await Model.deleteOne({ _id: doc._id });
    assert.equal(await Model.findById(doc._id), null);
    delete mongoose.models.QaTemp;
});

test('TC-DB-002 unique constraint: duplicate → error 11000', async (t) => {
    if (!connected) { t.skip('No local test DB'); return; }
    const Model = mongoose.model('QaUnique', new mongoose.Schema({ key: { type: String, unique: true } }));
    await Model.init(); // บังคับสร้าง unique index ก่อน (กัน auto-index ยังไม่ทัน build)
    await Model.create({ key: 'dup' });
    let errCode = null;
    try {
        await Model.create({ key: 'dup' });
    } catch (e) {
        errCode = e?.code;
    }
    assert.equal(errCode, 11000);
    delete mongoose.models.QaUnique;
});

test('TC-DB-003 transaction rollback', async (t) => {
    if (!connected) { t.skip('No local test DB'); return; }
    const Model = mongoose.model('QaTx', new mongoose.Schema({ v: Number }));
    const session = await mongoose.startSession();
    let unsupported = false;
    try {
        session.startTransaction();
        await Model.create([{ v: 1 }, { v: 2 }], { session });
        await session.abortTransaction();
    } catch (e) {
        unsupported = true; // standalone Mongo ไม่รองรับ transaction
    } finally {
        await session.endSession();
    }
    if (unsupported) { t.skip('Transaction not supported (standalone MongoDB)'); return; }
    const count = await Model.countDocuments({});
    assert.equal(count, 0); // rollback → ไม่มีเอกสารค้าง
    delete mongoose.models.QaTx;
});
