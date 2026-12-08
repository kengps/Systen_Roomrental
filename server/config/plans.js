/**
 * แพ็กเกจ (subscription) — แก้ราคา/สิทธิ์ได้ที่ไฟล์นี้ที่เดียว แล้วรีสตาร์ทเซิร์ฟเวอร์
 *
 * limits: null = ไม่จำกัด
 *   apartments : จำนวนหอพัก
 *   rooms      : จำนวนห้องรวมทุกหอ
 *   staff      : บัญชีพนักงาน (role Admin) ไม่นับเจ้าของและผู้เช่า
 *
 * features (true = ใช้ได้)
 *   slipAutoCheck  : ตรวจสลิปอัตโนมัติ (ยืนยัน/ปฏิเสธเองเมื่อผู้เช่าส่งสลิป)
 *   lineOA         : แจ้งเตือนผ่าน LINE Official Account
 *   meterImport    : นำเข้าเลขมิเตอร์จากไฟล์ Excel
 *   paymentGateway : รับชำระออนไลน์ (เมื่อระบบเปิดให้บริการ)
 *
 * ทุกแพ็กเกจได้ฟีเจอร์หลักครบ: ห้อง/ผู้เช่า/สัญญา/ออกบิล/ตรวจการชำระ/จดมิเตอร์/แจ้งซ่อม/ประกาศ/
 * ประวัติห้อง/แจ้งเตือน Telegram/เตือนค่าเช่า/ตรวจความถูกต้องของบิล
 */
const PLANS = {
    trial: {
        name: 'ทดลองใช้',
        description: 'ใช้ได้ทุกอย่างของแพ็กเกจมาตรฐาน 30 วัน',
        price: { monthly: 0, yearly: 0 },
        limits: { apartments: 1, rooms: 30, staff: 1 },
        features: { slipAutoCheck: true, lineOA: true, meterImport: true, paymentGateway: false },
        purchasable: false,
    },
    basic: {
        name: 'เริ่มต้น',
        description: 'หอเล็ก เจ้าของดูแลเอง',
        price: { monthly: 299, yearly: 2990 },
        limits: { apartments: 1, rooms: 30, staff: 0 },
        features: { slipAutoCheck: false, lineOA: false, meterImport: false, paymentGateway: false },
        purchasable: true,
    },
    standard: {
        name: 'มาตรฐาน',
        description: 'หอขนาดกลาง มีผู้ช่วยดูแล ประหยัดเวลาด้วยระบบอัตโนมัติ',
        price: { monthly: 599, yearly: 5990 },
        limits: { apartments: 3, rooms: 150, staff: 3 },
        features: { slipAutoCheck: true, lineOA: true, meterImport: true, paymentGateway: false },
        purchasable: true,
        recommended: true,
    },
    pro: {
        name: 'มืออาชีพ',
        description: 'หลายหอ ไม่จำกัดห้องและพนักงาน',
        price: { monthly: 1190, yearly: 11900 },
        limits: { apartments: null, rooms: null, staff: null },
        features: { slipAutoCheck: true, lineOA: true, meterImport: true, paymentGateway: true },
        purchasable: true,
    },
    // บัญชีเดิมก่อนมีระบบแพ็กเกจ / Developer ตั้งให้ — ไม่จำกัด ไม่หมดอายุ
    legacy: {
        name: 'ลูกค้าเดิม',
        description: 'ใช้ได้ทุกอย่าง ไม่จำกัด',
        price: { monthly: 0, yearly: 0 },
        limits: { apartments: null, rooms: null, staff: null },
        features: { slipAutoCheck: true, lineOA: true, meterImport: true, paymentGateway: true },
        purchasable: false,
    },
};

// หมดอายุแล้วยังใช้ได้ตามปกติอีกกี่วัน (เฉพาะแพ็กเกจที่จ่ายเงิน ทดลองใช้ไม่มี)
const GRACE_DAYS = Number(process.env.SUBSCRIPTION_GRACE_DAYS || 7);

// บัญชีรับเงินค่าแพ็กเกจ (ของผู้ให้บริการระบบ) — ตั้งใน .env
const PLATFORM_PAYMENT = {
    bankName: process.env.PLATFORM_BANK_NAME || '',
    accountName: process.env.PLATFORM_ACCOUNT_NAME || '',
    accountNumber: process.env.PLATFORM_ACCOUNT_NUMBER || '',
    promptPay: process.env.PLATFORM_PROMPTPAY || '',
    contact: process.env.PLATFORM_CONTACT || '',
};

const FEATURE_LABELS = {
    slipAutoCheck: 'ตรวจสลิปอัตโนมัติ',
    lineOA: 'แจ้งเตือนผ่าน LINE OA',
    meterImport: 'นำเข้าเลขมิเตอร์จาก Excel',
    paymentGateway: 'รับชำระออนไลน์',
};
const LIMIT_LABELS = { apartments: 'หอพัก', rooms: 'ห้อง', staff: 'บัญชีพนักงาน' };

module.exports = { PLANS, GRACE_DAYS, PLATFORM_PAYMENT, FEATURE_LABELS, LIMIT_LABELS };
