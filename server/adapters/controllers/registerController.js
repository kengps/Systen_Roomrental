const profile = require("../../frameworks/database/mongoDB/models/profile");
const Tenant = require("../../frameworks/database/mongoDB/models/tenant");
const {Role, ROLE_LEVELS} = require("../../frameworks/database/mongoDB/models/roleModel");
const {Types} = require("mongoose");
const {sendResponseHono} = require("../../frameworks/webserver/utils/responseMessage");
const {
    findParentByProfileId,
    canCreateRole,
    hasAnyUser,
    ensureUsernameUnique,
    ensureRoleUnique,
    hashPassword,
    registerUser,
    getListUserLineages
} = require("../repositories/register");
const {listApartments, getApartmentById} = require("../repositories/apartment");


exports.Registers = async (c) => {
    try {
        const {username, password, role, confirmPassword, profileId} = await c.req.json();


        let parentUser = null;
        const roleName = String(role).charAt(0).toUpperCase() + String(role).slice(1);

        if (profileId) {
            parentUser = await findParentByProfileId(profileId);
            await canCreateRole(parentUser.role, roleName);
        }


        await ensureUsernameUnique(username);
        const roleData = await ensureRoleUnique(roleName);
        const hashedPassword = await hashPassword(password, confirmPassword);

        const userProfile = {
            username,
            password: hashedPassword,
            role: roleData.id,
            enabled: true,
        };


        // จัดการ lineage และ parent
        if (roleName !== 'Developer') {
            if (roleName === 'Owner') {
                // Owner เป็นสายบนสุด - ไม่ต้องมี parent
                userProfile.parent = null;
                userProfile.lineage = [];
            } else {
                // Admin, User ต้องมี parent
                if (parentUser) {
                    userProfile.parent = parentUser._id;
                    userProfile.lineage = [...parentUser.lineage, parentUser._id];
                } else {
                    const error = new Error('Parent user is required for this role');
                    error.status = 400;
                    throw error;
                }
            }
        }

        const created = await registerUser(userProfile);
        // ห้ามส่ง password hash กลับไปให้ฝั่งหน้าเว็บ
        const newUser = created?.toObject ? created.toObject() : {...created};
        delete newUser.password;

        return c.json({status: 201, message: 'Register successfully', newUser}, 201);

    } catch (error) {
        return c.json({
            message: error.message || 'Internal Server Error',
        }, error.status && error.status >= 400 && error.status < 600 ? error.status : 400);
    }
};

exports.Registers3 = async (c) => {
    try {
        const {username, password, role, confirmPassword, profileId} = await c.req.json();


        try {
            let parentUser = null;
            if (data.profileId) {
                parentUser = await findParentByProfileId(profileId);
                await canCreateRole(parentUser.role, roleName);

            } else {
                // ไม่มี profileId → ตรวจว่ามี user อยู่แล้วหรือยัง
                const count = await profile.countDocuments();
                if (count > 0) {
                    throw new Error("Cannot create user without profileId (system already initialized)");
                }
                return count > 0;

            }

            // ตรวจสอบ username
            await ensureUsernameUnique(username);
            const roleData = await ensureRoleUnique(roleName);
            const hashedPassword = await hashPassword(password, confirmPassword);

            const userProfile = {
                username,
                password: hashedPassword,
                role: roleData.id,
                enabled: true,
            };

            if (parentUser) {
                userProfile.parent = parentUser._id;
                userProfile.lineage = [...parentUser.lineage, parentUser._id];
            } else {
                userProfile.lineage = []; // คนแรกของระบบ ไม่มีบรรพบุรุษ
            }


        } catch (error) {

        }


        // จัดการ lineage และ parent
        if (roleName !== 'Developer') {
            if (roleName === 'Owner') {
                // Owner เป็นสายบนสุด - ไม่ต้องมี parent
                userProfile.parent = null;
                userProfile.lineage = [];
            } else {
                // Admin, User ต้องมี parent
                if (parentUser) {
                    userProfile.parent = parentUser._id;
                    userProfile.lineage = [...parentUser.lineage, parentUser._id];
                } else {
                    const error = new Error('Parent user is required for this role');
                    error.status = 400;
                    throw error;
                }
            }
        }

        const newUser = await registerUser(userProfile);

        return c.json({status: 201, message: 'Register successfully', newUser});

    } catch (error) {
        return c.json({
            message: error.message || 'Internal Server Error',
        });
    }
};


exports.RegistersWithTenant = async (value) => {
    try {
        const {username, password, role, confirmPassword, profileId} = value;


        let parentUser = null;

        if (profileId) {
            parentUser = await findParentByProfileId(profileId);
            await canCreateRole(parentUser.role, role);
        } else {
            const hasAnyUsers = await hasAnyUser();
            if (hasAnyUsers) {
                const error = new Error('Cannot create user without profileId (system already initialized)');
                error.status = 403;
                throw error;
            }
        }

        await ensureUsernameUnique(username);


        const roleData = await ensureRoleUnique(role);


        const hashedPassword = await hashPassword(password, confirmPassword);

        const userProfile = {
            username,
            password: hashedPassword,
            role: roleData.id,
            enabled: true,
        };

        if (parentUser) {
            userProfile.parent = parentUser._id;
            userProfile.lineage = [...parentUser.lineage, parentUser._id];
        } else {
            userProfile.lineage = [];
        }

        const newUser = await registerUser(userProfile);

        return newUser


    } catch (error) {

        throw error

    }
};


exports.getListUsers = async (c) => {
    const {userId} = c.req.param();


    try {
        const listUser = await getListUserLineages(userId);
        return c.json({status: 201, message: 'Get list users successfully', listUser});
    } catch (error) {
        console.error("Error fetching lineage:", error);
        throw new Error("เกิดข้อผิดพลาดในการดึงข้อมูลสายผู้ใช้");
    }
};

const normalizeRoleName = (role) => {
    const name = String(role || '').trim();
    if (!name) throw new Error('กรุณาระบุบทบาท');
    return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
};

const getCurrentProfile = async (c) => {
    const currentUser = c.get('user');
    if (!currentUser || !currentUser.id) {
        const error = new Error('ไม่พบผู้ใช้ปัจจุบัน');
        error.status = 401;
        throw error;
    }
    const me = await profile.findById(currentUser.id).populate('role', 'name').lean();
    if (!me) {
        const error = new Error('ไม่พบโปรไฟล์ผู้ใช้ปัจจุบัน');
        error.status = 404;
        throw error;
    }
    return me;
};

/**
 * ตรวจว่าผู้ใช้ปัจจุบัน (me) มีสิทธิ์จัดการบัญชี target หรือไม่ (BUG-001)
 * - Developer จัดการได้ทุกบัญชี
 * - คนอื่น: target ต้องมีบทบาทต่ำกว่าตัวเอง และอยู่ในองค์กร (หอ) เดียวกัน
 *   องค์กร = เจ้าของ (Owner) ของผู้ใช้ปัจจุบัน; target อยู่ในสายของเจ้าของคนนั้น
 *   หรือเป็นผู้เช่าของเจ้าของคนนั้น
 * ไม่ผ่าน → throw 403
 */
const orgOwnerOf = (me) => (String(me?.role?.name || '').trim() === 'Owner'
    ? String(me._id)
    : String((me?.lineage || [])[0] || me?.parent || ''));

const assertManageableTarget = async (me, target) => {
    const forbid = (msg = 'ไม่มีสิทธิ์จัดการบัญชีนี้') => Object.assign(new Error(msg), {status: 403});
    const myRole = String(me?.role?.name || '').trim();
    if (myRole === 'Developer') return;

    const targetRole = String(target?.role?.name || '').trim();
    const myLevel = ROLE_LEVELS[myRole];
    const targetLevel = ROLE_LEVELS[targetRole];
    if (myLevel === undefined || targetLevel === undefined || targetLevel >= myLevel) {
        throw forbid('ไม่มีสิทธิ์จัดการบัญชีที่มีบทบาทเท่ากันหรือสูงกว่า');
    }

    const orgOwner = orgOwnerOf(me);
    if (!orgOwner) throw forbid();

    const ids = [...(target.lineage || []), target.parent].filter(Boolean).map(String);
    if (ids.includes(orgOwner)) return;
    // ผู้เช่าของหอนี้ (บัญชีผู้เช่าอาจไม่มี lineage)
    if (await Tenant.exists({accountId: target._id, owner: orgOwner})) return;
    throw forbid();
};

exports._assertManageableTarget = assertManageableTarget; // ใช้ใน test
exports.assertManageableTarget = assertManageableTarget;
exports.getCurrentProfile = getCurrentProfile;

exports.listUsers = async (c) => {
    try {
        const me = await getCurrentProfile(c); // ensure authenticated & authorized by adminCheck
        const myRole = String(me.role?.name || '').trim();

        const page = Math.max(1, parseInt(c.req.query('page') || '1', 10));
        const limit = Math.min(100, Math.max(1, parseInt(c.req.query('limit') || '20', 10)));
        const search = String(c.req.query('search') || '').trim();
        const apartmentId = c.req.query('apartmentId') || null;

        const filter = {};
        if (search) {
            // BUG-004: escape อักขระพิเศษ (กัน regex injection / ReDoS) และจำกัดความยาว
            const safe = search.slice(0, 64).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            filter.username = new RegExp(safe, 'i');
        }
        if (apartmentId) {
            if (!Types.ObjectId.isValid(String(apartmentId))) return sendResponseHono(c, 400, 'apartmentId ไม่ถูกต้อง');
            filter.apartmentId = apartmentId;
        }
        // BUG-002: เห็นเฉพาะบัญชีในองค์กร (หอ) ของตัวเอง — Developer เห็นทั้งหมด
        if (myRole !== 'Developer') {
            const orgOwner = orgOwnerOf(me);
            if (!orgOwner) return sendResponseHono(c, 403, 'ไม่มีสิทธิ์ดูรายชื่อผู้ใช้');
            filter.$or = [{_id: orgOwner}, {lineage: orgOwner}, {parent: orgOwner}];
        }

        const [users, total] = await Promise.all([
            profile
                .find(filter)
                .select('-password')
                .populate('role', 'name')
                .populate('parent', 'username')
                .populate('apartmentId', 'apartmentName')
                .sort({createdAt: -1})
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            profile.countDocuments(filter),
        ]);

        return sendResponseHono(c, 200, 'Get users successfully', {
            users,
            pagination: {total, page, limit, totalPages: Math.ceil(total / limit)},
        });
    } catch (error) {
        return sendResponseHono(c, error.status || 500, error.message || 'เกิดข้อผิดพลาดในการดึงรายการผู้ใช้');
    }
};

exports.createManagedUser = async (c) => {
    try {
        const me = await getCurrentProfile(c);
        const currentRoleName = String(me.role?.name || '').trim();

        const {username, password, confirmPassword, role, enabled, apartmentId, permissions} = await c.req.json();

        if (!username || !password) {
            return sendResponseHono(c, 400, 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
        }

        const roleName = normalizeRoleName(role);
        const roleData = await Role.findOne({name: roleName}).lean();
        if (!roleData) {
            return sendResponseHono(c, 400, `บทบาท ${roleName} ไม่มีในระบบ`);
        }

        // ไม่สามารถสร้างบทบาทเดียวกันหรือสูงกว่าตัวเอง
        await canCreateRole({name: currentRoleName}, roleName);

        // โควตาบัญชีพนักงานตามแพ็กเกจ + สิทธิ์รายเมนูที่เลือกตอนสร้าง
        let staffPermissions;
        if (roleName === 'Admin') {
            const sub = require('../services/subscription');
            await sub.assertLimit(await sub.ownerForAccount(me), 'staff', 1);
            if (permissions && typeof permissions === 'object') {
                const {MENUS, LEVELS} = require('../../config/permissions');
                staffPermissions = {};
                for (const m of MENUS) {
                    const v = permissions[m.key];
                    if (v === undefined) continue;
                    if (!LEVELS.includes(v)) return sendResponseHono(c, 400, `ค่าสิทธิ์ของ ${m.label} ไม่ถูกต้อง`);
                    staffPermissions[m.key] = v;
                }
            }
        }

        await ensureUsernameUnique(username);

        const hashedPassword = await hashPassword(password, confirmPassword || password);

        // ตรวจสอบ ownership ของ apartment (ถ้าระบุ apartmentId ต้องเป็นของผู้ใช้ปัจจุบัน)
        let resolvedApartmentId = apartmentId || null;
        if (resolvedApartmentId) {
            const apt = await getApartmentById(String(me._id), resolvedApartmentId);
            if (!apt) {
                return sendResponseHono(c, 403, 'ไม่มีสิทธิ์ใช้ apartment นี้');
            }
        }

        let parent = null;
        let lineage = [];
        if (roleName !== 'Developer') {
            if (roleName === 'Owner') {
                parent = null;
                lineage = [];
            } else {
                parent = me._id;
                lineage = [...(me.lineage || []), me._id];
            }
        }

        const newUser = await registerUser({
            username,
            password: hashedPassword,
            role: roleData._id,
            enabled: enabled !== undefined ? enabled : true,
            parent,
            lineage,
            apartmentId: resolvedApartmentId,
        });
        if (staffPermissions) {
            await profile.updateOne({_id: newUser._id}, {$set: {permissions: staffPermissions}});
        }

        const created = await profile.findById(newUser._id).select('-password').populate('role', 'name').populate('apartmentId', 'apartmentName').lean();
        return sendResponseHono(c, 201, 'สร้างผู้ใช้สำเร็จ', created);
    } catch (error) {
        return sendResponseHono(c, error.status || 500, error.message || 'เกิดข้อผิดพลาดในการสร้างผู้ใช้');
    }
};

exports.updateManagedUser = async (c) => {
    try {
        const me = await getCurrentProfile(c);
        const currentRoleName = String(me.role?.name || '').trim();
        const {id} = c.req.param();

        if (String(me._id) === String(id)) {
            return sendResponseHono(c, 400, 'ไม่สามารถแก้ไขบัญชีของตัวเองได้จากหน้านี้');
        }

        const target = await profile.findById(id).populate('role', 'name').lean();
        if (!target) {
            return sendResponseHono(c, 404, 'ไม่พบผู้ใช้ที่ต้องการแก้ไข');
        }
        await assertManageableTarget(me, target); // BUG-003

        const {role, enabled, password, confirmPassword, apartmentId} = await c.req.json();
        const update = {};

        if (enabled !== undefined) update.enabled = enabled === true || enabled === 'true';

        if (apartmentId !== undefined) {
            // ตรวจสอบ ownership ของ apartment ใหม่
            if (apartmentId) {
                const apt = await getApartmentById(String(me._id), apartmentId);
                if (!apt) {
                    return sendResponseHono(c, 403, 'ไม่มีสิทธิ์ใช้ apartment นี้');
                }
            }
            update.apartmentId = apartmentId || null;
        }

        if (role) {
            const roleName = normalizeRoleName(role);
            const roleData = await Role.findOne({name: roleName}).lean();
            if (!roleData) {
                return sendResponseHono(c, 400, `บทบาท ${roleName} ไม่มีในระบบ`);
            }
            if (String(target.role?._id) === String(roleData._id)) {
                return sendResponseHono(c, 400, 'บทบาทนี้ถูกกำหนดไว้แล้ว');
            }
            // ไม่สามารถเปลี่ยนบทบาทเป็นตัวเองหรือสูงกว่าตัวเอง
            await canCreateRole({name: currentRoleName}, roleName);
            update.role = roleData._id;
        }

        if (password) {
            if (!confirmPassword) {
                return sendResponseHono(c, 400, 'กรุณายืนยันรหัสผ่าน');
            }
            update.password = await hashPassword(password, confirmPassword);
        }

        if (Object.keys(update).length === 0) {
            return sendResponseHono(c, 400, 'ไม่มีข้อมูลที่ต้องการอัปเดต');
        }

        const updated = await profile.findByIdAndUpdate(id, {$set: update}, {new: true}).select('-password').populate('role', 'name').lean();
        return sendResponseHono(c, 200, 'อัปเดตผู้ใช้สำเร็จ', updated);
    } catch (error) {
        return sendResponseHono(c, error.status || 500, error.message || 'เกิดข้อผิดพลาดในการอัปเดตผู้ใช้');
    }
};

exports.deleteManagedUser = async (c) => {
    try {
        const me = await getCurrentProfile(c);
        const currentRoleName = String(me.role?.name || '').trim();
        const {id} = c.req.param();

        if (String(me._id) === String(id)) {
            return sendResponseHono(c, 400, 'ไม่สามารถลบบัญชีของตัวเองได้');
        }

        const target = await profile.findById(id).populate('role', 'name').lean();
        if (!target) {
            return sendResponseHono(c, 404, 'ไม่พบผู้ใช้ที่ต้องการลบ');
        }
        await assertManageableTarget(me, target); // BUG-003

        const targetRoleName = String(target.role?.name || '').trim();
        if (Types.ObjectId.isValid(me.role) && Types.ObjectId.isValid(target.role)) {
            const currentLevel = ROLE_LEVELS[currentRoleName];
            const targetLevel = ROLE_LEVELS[targetRoleName];
            if (currentLevel === undefined || targetLevel === undefined || currentLevel <= targetLevel) {
                return sendResponseHono(c, 403, 'ไม่มีสิทธิ์ลบผู้ใช้ในบทบาทนี้');
            }
        }

        await profile.findByIdAndDelete(id);
        return sendResponseHono(c, 200, 'ลบผู้ใช้สำเร็จ');
    } catch (error) {
        return sendResponseHono(c, error.status || 500, error.message || 'เกิดข้อผิดพลาดในการลบผู้ใช้');
    }
};

exports.toggleManagedUser = async (c) => {
    try {
        const me = await getCurrentProfile(c);
        const {id} = c.req.param();
        const {enabled} = await c.req.json();

        if (String(me._id) === String(id)) {
            return sendResponseHono(c, 400, 'ไม่สามารถเปลี่ยนสถานะบัญชีของตัวเองได้');
        }

        const target = await profile.findById(id).populate('role', 'name').lean();
        if (!target) {
            return sendResponseHono(c, 404, 'ไม่พบผู้ใช้');
        }
        await assertManageableTarget(me, target); // BUG-003: เช่น Admin ปิดบัญชี Owner ไม่ได้

        const updated = await profile.findByIdAndUpdate(id, {$set: {enabled: enabled === true || enabled === 'true'}}, {new: true}).select('-password').populate('role', 'name').lean();
        return sendResponseHono(c, 200, 'อัปเดตสถานะสำเร็จ', updated);
    } catch (error) {
        return sendResponseHono(c, error.status || 500, error.message || 'เกิดข้อผิดพลาดในการเปลี่ยนสถานะ');
    }
};


exports.resetPasswordTenant = async (c) => {
    try {
        const {id, newPassword} = await c.req.json()

        if (!id || !newPassword) {
            return sendResponseHono(c, 400, 'กรุณาระบุข้อมูลให้ครบถ้วน')
        }
        if (!Types.ObjectId.isValid(String(id))) {
            return sendResponseHono(c, 400, 'รหัสผู้ใช้ไม่ถูกต้อง')
        }

        // BUG-001: ต้องเป็นบัญชีที่เรามีสิทธิ์จัดการ (บทบาทต่ำกว่า + อยู่หอเดียวกัน) เท่านั้น
        const me = await getCurrentProfile(c)
        if (String(me._id) === String(id)) {
            return sendResponseHono(c, 400, 'เปลี่ยนรหัสผ่านของตัวเองจากหน้าโปรไฟล์')
        }
        const target = await profile.findById(id).select('role lineage parent').populate('role', 'name').lean()
        if (!target) {
            return sendResponseHono(c, 404, 'ไม่พบข้อมูลผู้ใช้')
        }
        await assertManageableTarget(me, target)

        const hashedPassword = await hashPassword(newPassword, newPassword)

        const profileTenant = await profile.findOneAndUpdate(
            {_id: new Types.ObjectId(id)},
            {
                $set: {
                    password: hashedPassword
                }
            },
            {
                new: true,
                runValidators: true
            }
        ).lean()

        if (!profileTenant) {
            return sendResponseHono(c, 404, 'ไม่พบข้อมูล Tenant')
        }

        return sendResponseHono(c, 200, 'เปลี่ยนรหัสผ่านสำเร็จ', {
            id: profileTenant._id,
            username: profileTenant.username
        })

    } catch (error) {
        console.error('resetPasswordTenant:', error)

        return sendResponseHono(
            c,
            error.status || 500,
            error.message || 'เกิดข้อผิดพลาดในการเปลี่ยนรหัสผ่าน'
        )
    }
}