
const adminUser = require("../../database/mongoDB/models/adminModel");
const profile = require("../../database/mongoDB/models/profile");
const memberUser = require("../../database/mongoDB/models/userModel");
const { sendResponse, sendResponseHono } = require("../utils/responseMessage");
const { ownerOf } = require("../../../adapters/services/trial");
const { statusOf } = require("../../../adapters/services/subscription");




exports.adminCheck = async (c, next) => {
    const req = c.get('user')
    try {

        // ค้นหา profile และ populate role ด้วย
        const user = await profile
            .findOne({ username: req.username })
            .select("-password")
            .populate("role") // <-- เพิ่ม populate role
            .exec();

        // ตรวจสอบว่า user.role ถูก populate มาจริง ๆ
        if (!user || !user.role || !user.role.name) {
            return sendResponseHono(c, 403, "Role data not found");
        }

        if (user.enabled === false) {
            return sendResponseHono(c, 403, "Account is disabled");
        }

        // เช็คว่า role ใน req.user และ role ใน DB ตรงกันหรือไม่
        const dbName = String(user.role.name || '').trim();
        const reqRole = String(req.role || '').trim();

        if (reqRole !== dbName) {
            return sendResponseHono(c, 403, "Role mismatch");
        }

        // อนุญาตเฉพาะ Developer, Owner, Admin
        if (dbName !== "Developer" && dbName !== "Owner" && dbName !== "Admin") {
            return sendResponseHono(c, 403, "Role access denied");
        }

        // ทดลองใช้/แพ็กเกจหมดอายุ (เลยช่วงผ่อนผัน) → ดูได้อย่างเดียว (ปฏิเสธทุกคำสั่งที่เปลี่ยนข้อมูล)
        // ยกเว้นการซื้อ/ต่อแพ็กเกจเอง
        if (dbName !== "Developer" && c.req.method !== "GET" && c.req.method !== "HEAD" && !c.req.path.includes('/subscription/')) {
            const owner = await ownerOf(user);
            const st = statusOf(owner);
            if (st.readOnly) {
                return sendResponseHono(c, 403, st.plan === 'trial'
                    ? "หมดระยะทดลองใช้แล้ว ดูข้อมูลได้อย่างเดียว กรุณาซื้อแพ็กเกจที่เมนู แพ็กเกจ"
                    : "แพ็กเกจหมดอายุแล้ว ดูข้อมูลได้อย่างเดียว กรุณาต่ออายุที่เมนู แพ็กเกจ");
            }
        }

        // พนักงาน: คำสั่งที่เปลี่ยนข้อมูลต้องมีสิทธิ์ "แก้ไขได้" ในเมนูนั้น
        if (dbName === "Admin" && c.req.method !== "GET" && c.req.method !== "HEAD") {
            const { writeKeyFor, resolvePermissions, MENUS } = require("../../../config/permissions");
            const key = writeKeyFor(c.req.path);
            if (key && resolvePermissions(user).perms[key] !== 'edit') {
                const label = MENUS.find((m) => m.key === key)?.label || key;
                return sendResponseHono(c, 403, `บัญชีนี้ไม่มีสิทธิ์แก้ไข "${label}" กรุณาติดต่อเจ้าของหอ`);
            }
        }

        return await next();

    } catch (error) {
        return c.json({ message: 'Server Error' }, 500);
    }
};
