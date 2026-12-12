// BUG-001: reset-password ต้องตรวจสิทธิ์ผู้ถูกจัดการ (บทบาทต่ำกว่า + อยู่หอเดียวกัน)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Tenant = require('../frameworks/database/mongoDB/models/tenant');
const { _assertManageableTarget: check } = require('../adapters/controllers/registerController');

const id = (n) => `64b0000000000000000000${String(n).padStart(2, '0')}`;
const OWNER_A = id(1), OWNER_B = id(2), ADMIN_A = id(3), DEV = id(4), TENANT_A = id(5), TENANT_B = id(6);
const role = (name) => ({ name });

// ผู้เช่าของหอ A = TENANT_A เท่านั้น (ไม่ต่อ DB)
Tenant.exists = async (q) => (String(q.accountId) === TENANT_A && String(q.owner) === OWNER_A ? { _id: 'x' } : null);

const ownerA = { _id: OWNER_A, role: role('Owner'), lineage: [] };
const adminA = { _id: ADMIN_A, role: role('Admin'), lineage: [OWNER_A], parent: OWNER_A };
const dev = { _id: DEV, role: role('Developer'), lineage: [] };

const forbidden = (p) => assert.rejects(p, (e) => e.status === 403);

test('Admin cannot reset Owner password (escalation)', () => forbidden(check(adminA, { _id: OWNER_A, role: role('Owner'), lineage: [] })));
test('Admin cannot reset Developer password', () => forbidden(check(adminA, { _id: DEV, role: role('Developer'), lineage: [] })));
test('Admin cannot reset another Admin', () => forbidden(check(adminA, { _id: id(7), role: role('Admin'), lineage: [OWNER_A] })));
test('Owner cannot reset another Owner', () => forbidden(check(ownerA, { _id: OWNER_B, role: role('Owner'), lineage: [] })));
test('Owner cannot reset tenant of another apartment', () => forbidden(check(ownerA, { _id: TENANT_B, role: role('User'), lineage: [OWNER_B] })));
test('Admin cannot reset tenant of another apartment', () => forbidden(check(adminA, { _id: TENANT_B, role: role('User') })));
test('Owner can reset own tenant (via Tenant record)', () => check(ownerA, { _id: TENANT_A, role: role('User') }));
test('Admin can reset tenant of its own apartment', () => check(adminA, { _id: TENANT_A, role: role('User') }));
test('Owner can reset own staff (lineage)', () => check(ownerA, { _id: id(8), role: role('Admin'), lineage: [OWNER_A], parent: OWNER_A }));
test('Developer can reset anyone', () => check(dev, { _id: OWNER_A, role: role('Owner') }));
test('Unknown target role is rejected', () => forbidden(check(ownerA, { _id: id(9), role: null, lineage: [OWNER_A] })));
