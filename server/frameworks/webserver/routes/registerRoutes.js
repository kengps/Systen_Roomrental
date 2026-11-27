const {scope} = require('../middleware/scope');
const {registerGuard} = require('../middleware/registerGuard');
const { Registers, getListUsers, listUsers, createManagedUser, updateManagedUser, deleteManagedUser, toggleManagedUser ,resetPasswordTenant} = require('../../../adapters/controllers/registerController');
const { Hono } = require('hono');
const { auth } = require('../../../frameworks/webserver/middleware/auth');
const { adminCheck } = require('../../../frameworks/webserver/middleware/adminCheck');

const appRegister = new Hono()


appRegister.post('/register', registerGuard, Registers)

appRegister.get('/list-users/:userId', auth, adminCheck, scope, getListUsers)

// จัดการผู้ใช้งาน (ต้องเข้าสู่ระบบ และเป็น Developer/Owner/Admin)
appRegister.get('/users', auth, adminCheck, listUsers);
appRegister.post('/users', auth, adminCheck, createManagedUser);
appRegister.put('/users/:id', auth, adminCheck, updateManagedUser);
appRegister.delete('/users/:id', auth, adminCheck, deleteManagedUser);
appRegister.patch('/users/:id/toggle', auth, adminCheck, toggleManagedUser);

appRegister.post('/users/reset-password', auth, adminCheck, resetPasswordTenant);

module.exports = appRegister
