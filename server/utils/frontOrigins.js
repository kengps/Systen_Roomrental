/**
 * โดเมนหน้าเว็บ (MY_URL_FRONT ใส่ได้หลายค่า คั่นด้วย ,)
 *  เช่น MY_URL_FRONT=https://roomrental-6b886.web.app,https://roomrental-6b886.firebaseapp.com,http://localhost:8001
 *  - ทุกค่าได้รับอนุญาต CORS
 *  - ค่า https ตัวแรกใช้ทำลิงก์ในแจ้งเตือน (Telegram/LINE)
 */
const list = () => String(process.env.MY_URL_FRONT || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const primary = () => {
    const all = list();
    return all.find((u) => u.startsWith('https://')) || all[0] || '';
};

module.exports = { frontOrigins: list, primaryFront: primary };
