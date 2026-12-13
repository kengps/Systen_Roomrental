/**
 * โมดูล LINE (LIFF + Rich Menu)
 *   server.js: appHono.route(`/${MY_API}`, require('./line').routes)
 * โครง: config.js · host.js (ที่เดียวที่รู้จักระบบหลัก) · routes.js · controllers/ · services/ · models/
 *
 * ระบบหลักเรียกได้:
 *   onTenantStatusChanged(tenantId)            ผู้เช่าย้ายออก/กลับมาเช่า → สลับเมนูให้
 *   onLineLinked(apartmentId, lineUserId, role) ผูก LINE ผ่านแชท OA (LINK-/STAFF-) → ให้เห็นเมนูของกลุ่ม
 */
const menus = require('./services/menus');

module.exports = {
    routes: require('./routes'),
    onTenantStatusChanged: (tenantId) => menus.syncTenant(tenantId).catch((e) => console.error('line menu sync:', e.message)),
    onLineLinked: (apartmentId, lineUserId, role) =>
        menus.assign(apartmentId, lineUserId, role === 'staff' ? 'staff' : 'tenant').catch((e) => console.error('line menu assign:', e.message)),
};
