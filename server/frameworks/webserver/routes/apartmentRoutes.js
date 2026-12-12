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
    getDataBilling, addBilling, Billing, ListPayments, confirmPayments, canclePayments, reversePayments, billIntegrityScan
} = require('../../../adapters/controllers/billingController')
const {
    informationApartmentForTenant, BillingTenant, PayMentsTenant
} = require('../../../adapters/controllers/forTenantController')
const {saveSlip, checkSlip, fullkey, getNotifications} = require('../../../adapters/controllers/slipuploadController')
const {checkBotUpdate, addSocialAccount, sendMessage} = require('../../../adapters/controllers/checkBotUpdate')
const {
    tenantTelegramLink, myTelegramLink, myUnlinkTelegram, myResetTelegram, unlinkTenantTelegram, resetTenantTelegram, staffTelegramLink, unlinkStaffTelegram,
    getNotifySettings, updateNotifySettings, listNotifyLogs,
} = require('../../../adapters/controllers/telegramLinkController')
const {
    getGatewaySettings, updateGatewaySettings, myGatewayStatus, createCheckout, gatewayWebhook,
    getPaymentMethods, updatePaymentMethods,
} = require('../../../adapters/controllers/paymentGatewayController')
const {
    getLineChannel, saveLineChannel, deleteLineChannel, lineQuota, lineWebhook,
} = require('../../../adapters/controllers/lineController')
const {
    myRepairs, createRepair, myRepairMessage, myRepairCancel, myRepairConfirm,
    listRepairs, repairCounts, updateRepair, staffRepairMessage,
} = require('../../../adapters/controllers/repairController')
const {
    listAnnouncements, createAnnouncement, updateAnnouncement, deleteAnnouncement, sendAnnouncementTelegram, myAnnouncements,
} = require('../../../adapters/controllers/announcementController')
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
appApartment.get('/reports/summary', auth, adminCheck, scope, require('../../../adapters/controllers/reportController').reportSummary);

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

appApartment.post('/payments/:paymentId/reverse', auth, adminCheck, scope, ownsDoc('Payment', 'paymentId', {by: 'paymentId', apartmentField: 'apartment'}), reversePayments);
appApartment.get('/bill-integrity', auth, adminCheck, scope, billIntegrityScan);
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
appApartment.delete('/tenants/:tenantId/telegram-link', auth, adminCheck, scope, ownsDoc('Tenant', 'tenantId', {ownerField: 'owner'}), unlinkTenantTelegram);
appApartment.post('/tenants/:tenantId/telegram-link/reset', auth, adminCheck, scope, ownsDoc('Tenant', 'tenantId', {ownerField: 'owner'}), resetTenantTelegram);
appApartment.get('/my-telegram-link', auth, myTelegramLink);
appApartment.delete('/my-telegram-link', auth, myUnlinkTelegram);
appApartment.post('/my-telegram-link/reset', auth, myResetTelegram);

// เจ้าของหอ/staff ผูก Telegram ของตัวเอง + ตั้งค่า/ประวัติการแจ้งเตือน (ต้องส่ง apartmentId เสมอ)
appApartment.get('/telegram-staff-link', auth, adminCheck, scope, staffTelegramLink);
appApartment.delete('/telegram-staff-link', auth, adminCheck, scope, unlinkStaffTelegram);
appApartment.get('/notify-settings', auth, adminCheck, scope, getNotifySettings);
appApartment.put('/notify-settings', auth, adminCheck, scope, updateNotifySettings);
appApartment.get('/notify-logs', auth, adminCheck, scope, listNotifyLogs);

// ประกาศ
appApartment.get('/announcements', auth, adminCheck, scope, listAnnouncements);
appApartment.post('/announcements', auth, adminCheck, scope, createAnnouncement);
appApartment.put('/announcements/:id', auth, adminCheck, scope, ownsDoc('Announcement', 'id'), updateAnnouncement);
appApartment.delete('/announcements/:id', auth, adminCheck, scope, ownsDoc('Announcement', 'id'), deleteAnnouncement);
appApartment.post('/announcements/:id/send-telegram', auth, adminCheck, scope, ownsDoc('Announcement', 'id'), sendAnnouncementTelegram);
appApartment.get('/my-announcements', auth, myAnnouncements);

// ชำระออนไลน์ (Payment Gateway) — โครงเตรียมไว้ ยังไม่เปิดใช้บริการ
appApartment.get('/payment-methods', auth, adminCheck, scope, getPaymentMethods);
appApartment.put('/payment-methods', auth, adminCheck, scope, updatePaymentMethods);
appApartment.get('/payment-gateway', auth, adminCheck, scope, getGatewaySettings);
appApartment.put('/payment-gateway', auth, adminCheck, scope, require('../../../adapters/services/subscription').requireFeature('paymentGateway'), updateGatewaySettings);
appApartment.get('/my-payment-gateway', auth, myGatewayStatus);
appApartment.post('/bills/:billId/checkout', auth, createCheckout);
appApartment.post('/webhooks/payment/:provider', gatewayWebhook);

// LINE OA ของหอ
appApartment.get('/line-channel', auth, adminCheck, scope, getLineChannel);
appApartment.put('/line-channel', auth, adminCheck, scope, require('../../../adapters/services/subscription').requireFeature('lineOA'), saveLineChannel);
appApartment.delete('/line-channel', auth, adminCheck, scope, deleteLineChannel);
appApartment.get('/line-channel/quota', auth, adminCheck, scope, lineQuota);
// webhook ที่ LINE เรียก (สาธารณะ ตรวจลายเซ็นในตัว)
appApartment.post('/webhooks/line/:apartmentId', lineWebhook);

// แจ้งซ่อม — ผู้เช่า
appApartment.get('/my-repairs', auth, myRepairs);
appApartment.post('/my-repairs', auth, createRepair);
appApartment.post('/my-repairs/:id/messages', auth, myRepairMessage);

//*---------------------------สัญญาเช่า------------------------------*//
require('../../database/mongoDB/models/apartments/contract');
const {listContracts, getContract, renewContract, endContract, createContract, getContractSettings, updateContractSettings} = require('../../../adapters/controllers/contractController');
appApartment.get('/contract-settings', auth, adminCheck, scope, getContractSettings);
appApartment.put('/contract-settings', auth, adminCheck, scope, updateContractSettings);
appApartment.get('/contracts', auth, adminCheck, scope, listContracts);
appApartment.get('/contracts/:contractId', auth, adminCheck, scope, ownsDoc('Contract', 'contractId'), getContract);
appApartment.post('/contracts/:contractId/renew', auth, adminCheck, scope, ownsDoc('Contract', 'contractId'), renewContract);
appApartment.post('/contracts/:contractId/end', auth, adminCheck, scope, ownsDoc('Contract', 'contractId'), endContract);
appApartment.post('/tenants/:tenantId/contracts', auth, adminCheck, scope, ownsDoc('Tenant', 'tenantId', {ownerField: 'owner'}), createContract);
appApartment.post('/my-repairs/:id/cancel', auth, myRepairCancel);
appApartment.post('/my-repairs/:id/confirm', auth, myRepairConfirm);
// แจ้งซ่อม — เจ้าของหอ/staff
appApartment.get('/repairs', auth, adminCheck, scope, listRepairs);
appApartment.get('/repairs/counts', auth, adminCheck, scope, repairCounts);
appApartment.patch('/repairs/:id', auth, adminCheck, scope, ownsDoc('RepairRequest', 'id'), updateRepair);
appApartment.post('/repairs/:id/messages', auth, adminCheck, scope, ownsDoc('RepairRequest', 'id'), staffRepairMessage);

// Bot Telegram CRUD
appApartment.get('/bots', auth, adminCheck, scope, listBots);
appApartment.post('/bots', auth, adminCheck, scope, createBot);
appApartment.put('/bots/:id', auth, adminCheck, scope, ownsDoc('Bot', 'id', {apartmentField: 'apartmantId'}), updateBot);
appApartment.delete('/bots/:id', auth, adminCheck, scope, ownsDoc('Bot', 'id', {apartmentField: 'apartmantId'}), deleteBot);


// appApartment.get('/notifications',auth ,getNotifications);


module.exports = appApartment