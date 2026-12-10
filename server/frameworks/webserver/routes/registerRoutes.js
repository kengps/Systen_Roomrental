const {scope} = require('../middleware/scope');
const {registerGuard} = require('../middleware/registerGuard');
const { Registers, getListUsers, listUsers, createManagedUser, updateManagedUser, deleteManagedUser, toggleManagedUser ,resetPasswordTenant} = require('../../../adapters/controllers/registerController');
const { Hono } = require('hono');
const { auth } = require('../../../frameworks/webserver/middleware/auth');
const { adminCheck } = require('../../../frameworks/webserver/middleware/adminCheck');

const { developerOnly } = require('../middleware/scope');
const { signupTrial, myTrialStatus, listTrials, updateTrial } = require('../../../adapters/controllers/trialController');

const appRegister = new Hono()

// ทดลองใช้ฟรี: สมัครเอง (สาธารณะ มีจำกัดจำนวนครั้งต่อ IP), ดูสถานะ, Developer จัดการ
appRegister.post('/signup-trial', signupTrial)
appRegister.get('/trial-status', auth, myTrialStatus)
appRegister.get('/trials', auth, developerOnly, listTrials)
appRegister.patch('/trials/:id', auth, developerOnly, updateTrial)

// แพ็กเกจ (subscription)
const subCtl = require('../../../adapters/controllers/subscriptionController');
appRegister.get('/subscription', auth, subCtl.mySubscription)
appRegister.post('/subscription/orders', auth, adminCheck, subCtl.createOrder)
appRegister.post('/subscription/orders/:id/cancel', auth, adminCheck, subCtl.cancelOrder)
appRegister.get('/subscription/admin/owners', auth, developerOnly, subCtl.listOwners)
appRegister.get('/subscription/admin/orders', auth, developerOnly, subCtl.listOrders)
appRegister.post('/subscription/admin/orders/:id/:action', auth, developerOnly, subCtl.reviewOrder)
appRegister.patch('/subscription/admin/owners/:id', auth, developerOnly, subCtl.setOwnerPlan)


appRegister.post('/register', registerGuard, Registers)

appRegister.get('/list-users/:userId', auth, adminCheck, scope, getListUsers)

// จัดการผู้ใช้งาน (ต้องเข้าสู่ระบบ และเป็น Developer/Owner/Admin)
appRegister.get('/users', auth, adminCheck, listUsers);
appRegister.post('/users', auth, adminCheck, createManagedUser);
// สิทธิ์รายเมนูของพนักงาน
const permCtl = require('../../../adapters/controllers/permissionController');
appRegister.get('/my-permissions', auth, permCtl.myPermissions);
appRegister.get('/users/:id/permissions', auth, adminCheck, permCtl.getUserPermissions);
appRegister.put('/users/:id/permissions', auth, adminCheck, permCtl.setUserPermissions);
appRegister.put('/users/:id', auth, adminCheck, updateManagedUser);
appRegister.delete('/users/:id', auth, adminCheck, deleteManagedUser);
appRegister.patch('/users/:id/toggle', auth, adminCheck, toggleManagedUser);

appRegister.post('/users/reset-password', auth, adminCheck, resetPasswordTenant);

module.exports = appRegister
