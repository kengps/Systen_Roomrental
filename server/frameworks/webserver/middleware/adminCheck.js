
const adminUser = require("../../database/mongoDB/models/adminModel");
const profile = require("../../database/mongoDB/models/profile");
const memberUser = require("../../database/mongoDB/models/userModel");
const { sendResponse, sendResponseHono } = require("../utils/responseMessage");
const { ownerOf, trialStatus } = require("../../../adapters/services/trial");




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

        // ทดลองใช้หมดอายุ → ดูได้อย่างเดียว (ปฏิเสธทุกคำสั่งที่เปลี่ยนข้อมูล)
        if (dbName !== "Developer" && c.req.method !== "GET" && c.req.method !== "HEAD") {
            const owner = await ownerOf(user);
            if (trialStatus(owner).expired) {
                return sendResponseHono(c, 403, "หมดระยะทดลองใช้แล้ว ดูข้อมูลได้อย่างเดียว กรุณาติดต่อเพื่อซื้อแพ็กเกจ");
            }
        }

        return await next();

    } catch (error) {
        return c.json({ message: 'Server Error' }, 500);
    }
};
