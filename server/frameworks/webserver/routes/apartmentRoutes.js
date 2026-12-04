const {adminCheck} = require('../middleware/adminCheck');
const {scope, ownsDoc, developerOnly} = require('../middleware/scope');
const express = require('express')
const {
    addTenants, editTenants, getTenantParent, updateTenancy, addBankAccount, getBanksAccount, deleteBanksAccount, updateBanksAccount,
    listMyApartments, getMyApartment, createMyApartment
} = require('../../../adapters/controllers/apartmentController')
const {Hono} = require('hono')
const {auth} = require('../middleware/auth')
const {
    apartmant, apartmantData, addServices, getServices, updateServiceItem, deleteServiceItem, assignServicesTenant, deleteServicesTenant, ImageLogo
} = require('../../../adapters/controllers/roomController')
const {
    getDataBilling, addBilling, Billing, ListPayments, confirmPayments, canclePayments
} = require('../../../adapters/controllers/billingController')
const {
    informationApartmentForTenant, BillingTenant, PayMentsTenant
} = require('../../../adapters/controllers/forTenantController')
const {saveSlip, checkSlip, fullkey, getNotifications} = require('../../../adapters/controllers/slipuploadController')
const {checkBotUpdate, addSocialAccount, sendMessage} = require('../../../adapters/controllers/checkBotUpdate')
const {tenantTelegramLink, myTelegramLink} = require('../../../adapters/controllers/telegramLinkController')
const {listBots, createBot, updateBot, deleteBot} = require('../../../adapters/controllers/botTelegramController')
const {dashboardSummary} = require('../../../adapters/controllers/dashboardController')
const {recallBill, updateRecalledBill, resendBill, cancelBill, adjustLateFee} = require('../../../adapters/controllers/billRevisionController')


const appApartment = new Hono()
// เพิ่มหอหลัก
appApartment.post('/apartment-address', auth, adminCheck, scope, apartmant);

// multi-property: รายการ apartment ของ owner
appApartment.get('/apartments', auth, adminCheck, scope, listMyApartments);

// ข้อมูลสรุปหน้า "ภาพรวม" ของแอดมิน
appApartment.get('/dashboard/summary', auth, adminCheck, scope, dashboardSummary);

// multi-property: รายละเอียด apartment
appApartment.get('/apartments/:apartmentId', auth, adminCheck, scope, getMyApartment);

// multi-property: สร้าง apartment ใหม่
appApartment.post('/apartments', auth, adminCheck, scope, createMyApartment);

appApartment.post('/image-logo', ImageLogo);

appApartment.post('/add-services', auth, adminCheck, scope, addServices);


appApartment.get('/apartment', auth, scope, apartmantData);

appApartment.get('/get-services', auth, adminCheck, scope, getServices);
appApartment.put('/services/:serviceId', auth, adminCheck, scope, updateServiceItem);
appApartment.delete('/services/:serviceId', auth, adminCheck, scope, deleteServiceItem);

appApartment.post('/tenants/:tenantId/services', auth, adminCheck, scope, ownsDoc('Tenant', 'tenantId', {ownerField: 'owner'}), assignServicesTenant);

appApartment.patch('/tenants/:tenantId/serviceUsage/:serviceUsageId', auth, adminCheck, scope, ownsDoc('Tenant', 'tenantId', {ownerField: 'owner'}), deleteServicesTenant);

//เพิ่มข้อมูลผู้เช่าใหม่ พร้อมสร้าง username
appApartment.post('/add-tenant', auth, adminCheck, scope, addTenants)

appApartment.post('/edit-tenant', auth, adminCheck, scope, ownsDoc('Tenant', 'id', {source: 'body', ownerField: 'owner'}), editTenants)

appApartment.get('/get-tenant', auth, adminCheck, scope, getTenantParent)

appApartment.put('/update-tenancy/:tenantId', auth, adminCheck, scope, ownsDoc('Tenant', 'tenantId', {ownerField: 'owner'}), updateTenancy)


//บัญชีธนาคารของฉัน
appApartment.post('/bank-account', auth, adminCheck, scope, addBankAccount)
appApartment.get('/bank-account/:accountId', auth, scope, getBanksAccount)
appApartment.delete('/bank-account/:bankId', auth, adminCheck, scope, ownsDoc('bank', 'bankId'), deleteBanksAccount)
appApartment.put('/bank-account/:bankId', auth, adminCheck, scope, ownsDoc('bank', 'bankId'), updateBanksAccount)

//bill ดึงข้อมูลที่ต้องใช้ในการแจ้งชำระ
appApartment.post('/billing', auth, adminCheck, scope, ownsDoc('Tenant', 'tenantId', {source: 'body', ownerField: 'owner', optional: true}), addBilling)
appApartment.get('/data-billing/:accountId', auth, adminCheck, scope, getDataBilling)
appApartment.get('/billing/:accountId', auth, adminCheck, scope, Billing)

// ดึงบิลกลับ → แก้ไข → ส่งใหม่ (เฉพาะบิลในอพาร์ทเมนท์ของตัวเอง)
const ownsBill = ownsDoc('Bill', 'billId', {apartmentField: 'apartment'})
appApartment.post('/bills/:billId/recall', auth, adminCheck, scope, ownsBill, recallBill)
appApartment.put('/bills/:billId', auth, adminCheck, scope, ownsBill, updateRecalledBill)
appApartment.post('/bills/:billId/resend', auth, adminCheck, scope, ownsBill, resendBill)
appApartment.post('/bills/:billId/cancel', auth, adminCheck, scope, ownsBill, cancelBill)
appApartment.patch('/bills/:billId/late-fee', auth, adminCheck, scope, ownsBill, adjustLateFee)

//payment
appApartment.get('/payments/:accountId', auth, adminCheck, scope, ListPayments)
appApartment.post('/payments/confirm', auth, adminCheck, scope, ownsDoc('Bill', 'billId', {source: 'body', apartmentField: 'apartment', ownerField: 'owner'}), confirmPayments);
appApartment.post('/checkslip', auth, adminCheck, scope, ownsDoc('Bill', 'billId', {source: 'body', apartmentField: 'apartment', ownerField: 'owner'}), checkSlip);

appApartment.patch('/payments/cancel/:paymentId', auth, adminCheck, scope, ownsDoc('Payment', 'paymentId', {by: 'paymentId', apartmentField: 'apartment'}), canclePayments);


//*---------------------------Tenants------------------------------*//
// ข้อมูลฝั่งผู้เช่า
appApartment.get('/tenant/information-apartment/:accountId', auth, scope, informationApartmentForTenant);
appApartment.get('/tenant/billing/:accountId', auth, scope, BillingTenant);
appApartment.post('/tenant/payments', auth, scope, PayMentsTenant);


appApartment.get('/key', auth, developerOnly, fullkey);

appApartment.post('/checkBotUpdate', auth, adminCheck, scope, checkBotUpdate);
appApartment.post('/add-social-account', auth, adminCheck, scope, addSocialAccount);
appApartment.post('/send-message', auth, adminCheck, scope, sendMessage);

// ลิงก์/QR เชื่อม Telegram ของผู้เช่า (?refresh=1 = ดึงข้อความจากบอทก่อน)
appApartment.get('/tenants/:tenantId/telegram-link', auth, adminCheck, scope, ownsDoc('Tenant', 'tenantId', {ownerField: 'owner'}), tenantTelegramLink);
appApartment.get('/my-telegram-link', auth, myTelegramLink);

// Bot Telegram CRUD
appApartment.get('/bots', auth, adminCheck, scope, listBots);
appApartment.post('/bots', auth, adminCheck, scope, createBot);
appApartment.put('/bots/:id', auth, adminCheck, scope, ownsDoc('Bot', 'id', {apartmentField: 'apartmantId'}), updateBot);
appApartment.delete('/bots/:id', auth, adminCheck, scope, ownsDoc('Bot', 'id', {apartmentField: 'apartmantId'}), deleteBot);


// appApartment.get('/notifications',auth ,getNotifications);


module.exports = appApartment