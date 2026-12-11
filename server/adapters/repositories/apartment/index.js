const {default: mongoose} = require("mongoose");
const {ApartmentSchemaModel} = require("../../../frameworks/database/mongoDB/models/apartments/apartment");
const {Room} = require("../../../frameworks/database/mongoDB/models/roomDetail");
const {sendError} = require("../../../frameworks/webserver/utils/responseMessage");
const banks = require("../../../frameworks/database/mongoDB/models/apartments/banks");
const {
    addToSchedule,
    currentPeriodKey,
    effectiveKeyFrom,
    periodLabel,
    resolveServicePrice,
    upcoming
} = require("../../services/ratePeriods");


exports.isValidSlug = (s) => /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/.test(String(s || ''));

exports.addressApartment = async (value) => {
    const {
        apartmentId,
        apartmentName,
        zipCode,
        tambon,
        amphure,
        province,
        phones,
        addressLine,
        profileId,
        billingSettings,
        isSlipCheckEnabled,
        slug: rawSlug,
    } = value

    // ชื่อลิงก์หอ: a-z 0-9 - (3–40 ตัว) ไม่ซ้ำกับหออื่น; ส่งค่าว่าง = เอาออก
    let slugSet = {};
    let slugUnset = {};
    if (rawSlug !== undefined) {
        const s = String(rawSlug || '').trim().toLowerCase();
        if (!s) {
            slugUnset = {slug: ''};
        } else {
            if (!exports.isValidSlug(s)) {
                throw Object.assign(new Error('ชื่อลิงก์ใช้ได้เฉพาะ a-z 0-9 และ - (3–40 ตัว)'), {status: 400});
            }
            const taken = await ApartmentSchemaModel.exists({slug: s, ...(apartmentId ? {_id: {$ne: apartmentId}} : {owner: {$ne: profileId}})});
            if (taken) throw Object.assign(new Error('ชื่อลิงก์นี้ถูกใช้แล้ว'), {status: 409});
            slugSet = {slug: s};
        }
    }

    // เดิมไม่ได้บันทึก isSlipCheckEnabled เลย → แก้แล้วค่ากลับเป็นค่าเดิมทุกครั้ง
    const slip = typeof isSlipCheckEnabled === 'boolean' ? {isSlipCheckEnabled} : {};


    try {
        // หากมี apartmentId ให้แก้ไข apartment นั้น ๆ โดยผูกกับ owner เดิม
        if (apartmentId) {
            const updated = await ApartmentSchemaModel.findOneAndUpdate(
                {_id: apartmentId, owner: profileId},
                {
                    $set: {
                        apartmentName,
                        addressLine,
                        province,
                        amphure,
                        tambon,
                        zipCode,
                        billingSettings,
                        phones,
                        ...slip,
                        ...slugSet
                    },
                    ...(Object.keys(slugUnset).length ? {$unset: slugUnset} : {})
                },
                {new: true}
            );

            if (updated) {
                return updated;
            }
        }

        // ถ้าไม่มี apartmentId ใช้พฤติกรรมเดิม: สร้าง/อัปเดต apartment หลักของ owner
        const updated = await ApartmentSchemaModel.findOneAndUpdate(
            {owner: profileId},
            {
                $set: {
                    apartmentName,
                    addressLine,
                    province,
                    amphure,
                    tambon,
                    zipCode,
                    billingSettings,
                    phones,
                    ...slip,
                    ...slugSet
                },
                ...(Object.keys(slugUnset).length ? {$unset: slugUnset} : {})
            },
            {new: true, upsert: true}
        );


        return updated
    } catch (error) {
        console.error(`❌ Error saving apartment:`, error)
        throw error
    }
}
exports.listApartments = async (ownerId) => {
    try {
        return await ApartmentSchemaModel.find({owner: ownerId})
            .sort({createdAt: -1})
            .exec();
    } catch (error) {
        throw error;
    }
};

exports.getApartmentById = async (ownerId, apartmentId) => {
    try {
        return await ApartmentSchemaModel.findOne({_id: apartmentId, owner: ownerId}).exec();
    } catch (error) {
        throw error;
    }
};

exports.createApartment = async (value) => {
    const {
        apartmentName,
        zipCode,
        tambon,
        amphure,
        province,
        phones,
        addressLine,
        profileId,
        billingSettings,
    } = value;

    try {
        const created = new ApartmentSchemaModel({
            owner: profileId,
            apartmentName,
            addressLine,
            province,
            amphure,
            tambon,
            zipCode,
            billingSettings,
            phones,
        });

        return await created.save();
    } catch (error) {
        throw error;
    }
};

exports.apartmentData = async (profileId, apartmentId = null) => {


    let data;
    if (apartmentId) {
        data = await ApartmentSchemaModel.findOne({
            _id: apartmentId,
            owner: profileId
        }).exec();
    } else {
        data = await ApartmentSchemaModel.findOne({
            owner: profileId
        }).sort({createdAt: 1}).exec();
    }


    if (data && data.meters) {
        await data.populate('meters');
    }


    return data


}

exports.findRoom = async (roomId, session) => {
    try {
        const room = await Room.findOne({_id: roomId}).session(session)


        return room

    } catch (error) {
        throw error
    }

}
exports.updateStatusRoom = async (roomId, statusTenancy) => {
    try {
        let status

        if (statusTenancy === 'moved') {
            status = 'available' //ถ้าออก ให้ห้องเป็น สเตตัสว่าง
        }
        if (statusTenancy === 'renting') {
            status = 'unavailable' //ถ้าเข้า ให้ห้องเป็น สเตตัสไม่ว่าง
        }
        const room = await Room.findByIdAndUpdate(
            {_id: roomId},
            {$set: {status: status}},
            {new: true}
        )


        return room

    } catch (error) {
        throw error
    }

}
exports.addServicesInApartment = async (accountId, services, apartmentId = null) => {

    try {

        const data = await ApartmentSchemaModel.findOne(apartmentId
            ? {_id: apartmentId, owner: accountId}
            : {owner: accountId}
        ).sort({createdAt: 1}).exec();


        if (!data) {
            sendError('ไม่พบข้อมูล', 'Your Apartment')
            // const error = new Error("Your Apartment not found");
            // error.status = 404;
            // throw error;
        }

        const name = String(services?.name ?? '').trim();
        if (!name) throw httpError(400, 'กรุณากรอกชื่อบริการ');
        services = {...services, name};

        // เช็คว่ามี name นี้อยู่แล้วหรือยัง
        const existServiceName = await data.services.some(s => s.name === services.name)


        if (existServiceName) {
            // throw new Error("Service name already exists");
            sendError('ซ้ำ', 'Service name')
            const error = new Error("Service name already exists");
            error.status = 409;
            throw error;
        }


        // ถ้าไม่มี ให้เพิ่ม — ตรวจเฉพาะรายการใหม่ แล้ว $push ตรง ๆ
        // (ไม่ save ทั้งหอ: ถ้ามีข้อมูลเก่าที่ไม่ครบ เช่น บริการไม่มีชื่อ จะทำให้บันทึกไม่ได้ทั้งหมด)
        data.services.push(services);
        const added = data.services[data.services.length - 1];
        const invalid = added.validateSync();
        if (invalid) throw httpError(400, Object.values(invalid.errors || {})[0]?.message || 'ข้อมูลบริการไม่ถูกต้อง');
        await ApartmentSchemaModel.updateOne({_id: data._id}, {$push: {services: added.toObject()}});
        return data;


    } catch (error) {
        throw error
    }

}
exports.getServicesInApartment = async (accountId, apartmentId = null) => {
    const data = await ApartmentSchemaModel.findOne(apartmentId
        ? {_id: apartmentId, owner: accountId}
        : {owner: accountId}
    ).sort({createdAt: 1}).select('services').lean();
    if (!data) sendError('ไม่พบข้อมูล', 'Your Apartment');

    // ข้อมูลเก่าบางหอมีช่องว่าง (null / {} ไม่มี _id) ปนอยู่ในรายการบริการ
    // → ไม่ส่งออกไป และล้างทิ้งใน DB (ตัวนี้ทำให้ "services.N.name is required" ตอนแก้/ลบ)
    const junk = (data.services || []).filter((x) => !x || !x._id);
    if (junk.length) {
        await ApartmentSchemaModel.updateOne({_id: data._id}, {$pull: {services: {$in: [null, {}]}}}).catch(() => {
        });
        await ApartmentSchemaModel.updateOne({_id: data._id}, {$pull: {services: {_id: {$exists: false}}}}).catch(() => {
        });
    }
    delete data._id;
    data.services = (data.services || []).filter((x) => x && x._id);

    // ราคาที่ใช้กับบิลเดือนนี้ + ราคาที่รอมีผล
    const nowKey = currentPeriodKey();
    data.services = (data.services || []).map((s) => ({
        ...s,
        basePrice: s.price,
        price: resolveServicePrice(s, nowKey),
        upcoming: upcoming(s.priceSchedule, nowKey).map((e) => ({...e, effectiveLabel: periodLabel(e.effectiveFrom)})),
    }));
    return data;
};

const httpError = (status, message) => Object.assign(new Error(message), {status});

// เลขบัญชี: เอาเฉพาะตัวเลข (ผู้ใช้อาจพิมพ์ 123-4-56789-0)
const cleanAccountNumber = (v) => String(v ?? '').replace(/\D/g, '');

const bankFields = ({bankKey, accountNumber, accountName, API_KEY, BRANCH_ID}, {keepEmptyKey = false} = {}) => {
    const out = {};
    if (bankKey !== undefined) out.bankKey = String(bankKey).trim();
    if (accountNumber !== undefined) {
        const digits = cleanAccountNumber(accountNumber);
        if (digits.length < 10 || digits.length > 15) throw httpError(400, 'เลขที่บัญชีต้องเป็นตัวเลข 10-15 หลัก');
        out.accountNumber = digits;
    }
    if (accountName !== undefined) out.accountName = String(accountName).trim();
    // API Key: ช่องว่างตอนแก้ไข = ใช้ค่าเดิม (หน้าเว็บไม่แสดง key เดิมกลับมาให้ดู)
    if (API_KEY !== undefined && (String(API_KEY).trim() !== '' || !keepEmptyKey)) out.API_KEY = String(API_KEY).trim();
    if (BRANCH_ID !== undefined) {
        const b = String(BRANCH_ID ?? '').trim();
        if (b && !/^\d+$/.test(b)) throw httpError(400, 'Branch ID ต้องเป็นตัวเลขเท่านั้น');
        out.BRANCH_ID = b;
    }
    return out;
};

// ข้อมูลเก่าเก็บเลขบัญชีเป็นตัวเลข ใหม่เป็นข้อความ → unique index มองว่าต่างกัน ต้องเช็คซ้ำเองทั้งสองแบบ
const assertNoDuplicateNumber = async (digits, exceptId = null) => {
    if (!digits) return;
    const n = Number(digits);
    const exists = await banks.exists({
        accountNumber: {$in: [digits, ...(Number.isFinite(n) ? [n] : [])]},
        ...(exceptId ? {_id: {$ne: exceptId}} : {}),
    });
    if (exists) throw httpError(409, 'เลขบัญชีนี้มีอยู่ในระบบแล้ว');
};

const duplicateBank = (error) => error?.code === 11000 && (error.keyPattern?.accountNumber || error.keyValue?.accountNumber);

exports.BankAccount = async (ownerId, bankKey, accountNumber, accountName, apartmentId = null, API_KEY = undefined, BRANCH_ID = undefined) => {
    const apartment = apartmentId
        ? await ApartmentSchemaModel.findOne({_id: apartmentId, owner: ownerId}).select('_id')
        : await ApartmentSchemaModel.findOne({owner: ownerId}).sort({createdAt: 1}).select('_id');
    if (!apartment) throw httpError(404, 'ไม่พบอพาร์ทเมนท์');

    const fields = bankFields({bankKey, accountNumber, accountName, API_KEY, BRANCH_ID});
    if (!fields.bankKey || !fields.accountName) throw httpError(400, 'กรุณากรอกธนาคารและชื่อบัญชี');
    await assertNoDuplicateNumber(fields.accountNumber);
    try {
        return await new banks({apartmentId: apartment._id, ...fields}).save();
    } catch (error) {
        if (duplicateBank(error)) throw httpError(409, 'เลขบัญชีนี้มีอยู่ในระบบแล้ว');
        throw error;
    }
};

// แก้ไขบัญชี (route ตรวจแล้วว่าเป็นบัญชีในหอของผู้ใช้ — ownsDoc)
exports.updateBankAccountId = async (id, body) => {
    const fields = bankFields(body, {keepEmptyKey: true});
    await assertNoDuplicateNumber(fields.accountNumber, id);
    try {
        const updated = await banks.findOneAndUpdate({_id: id}, {$set: fields}, {new: true, runValidators: true});
        if (!updated) throw httpError(404, 'ไม่พบบัญชีธนาคาร');
        return updated;
    } catch (error) {
        if (duplicateBank(error)) throw httpError(409, 'เลขบัญชีนี้มีอยู่ในระบบแล้ว');
        throw error;
    }
};

// exports.getBankAccount = async (ownerId, apartmentId = null) => {


//     try {
//         const listBank = await banks.aggregate([
//             {
//                 $lookup: {
//                     from: 'apartments', // ชื่อ collection ของ ApartmentSchemaModel
//                     localField: 'apartmentId',
//                     foreignField: '_id',
//                     as: 'apartmentData'
//                 }
//             },
//             {
//                 $match: {
//                     'apartmentData.owner': new mongoose.Types.ObjectId(ownerId),
//                 }
//             },
//             {
//                 $project: {
//                     apartmentData: 0 // ถ้าไม่ต้องการข้อมูล apartment ใน result
//                 }
//             }
//         ]);


//         if (!listBank || listBank.length === 0) {
//             return sendError('ไม่พบ', `bill ${englishMonthMap[month] + ' ' + year} `);
//         }

//         return listBank;

//     } catch (error) {
//         if (error.code === 11000 && error.keyPattern.accountNumber) {
//             return sendError('ซ้ำ', 'Bank Number')

//         }
//         return sendError('เกิดข้อผิดพลาด', error.message || 'Internal server error');
//     }
// };

exports.getBankAccount = async (ownerId, apartmentId = null) => {
    try {
        const listBank = await banks.aggregate([
            // ขั้นตอนที่ 1: เชื่อมต่อข้อมูล bank กับ apartment
            {
                $lookup: {
                    from: 'apartments', // ชื่อ collection ของ ApartmentSchemaModel
                    localField: 'apartmentId',
                    foreignField: '_id',
                    as: 'apartmentData'
                }
            },

            // ขั้นตอนที่ 2: กรองเฉพาะ bank ที่เป็นของ owner นี้
            {
                $match: {
                    'apartmentData.owner': new mongoose.Types.ObjectId(ownerId),
                    ...(apartmentId ? {apartmentId: new mongoose.Types.ObjectId(apartmentId)} : {}),
                }
            },

            // ขั้นตอนที่ 3: จัดกลุ่มข้อมูลทั้งหมดเป็น 1 document
            {
                $group: {
                    _id: null, // ไม่แยกกลุ่ม รวมทุกอย่างเป็น 1 กลุ่ม

                    // สร้าง array ของ banks โดยเอาเฉพาะข้อมูל bank
                    banks: {
                        $push: {
                            _id: '$_id',
                            apartmentId: '$apartmentId',
                            bankKey: '$bankKey',
                            accountNumber: '$accountNumber',
                            accountName: '$accountName',
                            createdAt: '$createdAt',
                            updatedAt: '$updatedAt',
                            __v: '$__v',
                            API_KEY: '$API_KEY',
                            BRANCH_ID: '$BRANCH_ID'
                        }
                    },

                    // เก็บข้อมูล apartment (เอาตัวแรกเพราะ apartmentId เหมือนกันหมด)
                    apartmentData: {$first: '$apartmentData'}
                }
            },

            // ขั้นตอนที่ 4: จัดรูปแบบผลลัพธ์สุดท้าย
            {
                $project: {
                    _id: 0, // ไม่เอา _id
                    banks: 1, // เอา array ของ banks
                    apartment: {
                        isSlipCheckEnabled: {
                            $arrayElemAt: ['$apartmentData.isSlipCheckEnabled', 0]
                        }
                    }
                }
            }
        ]);

        // ขั้นตอนที่ 5: ตรวจสอบผลลัพธ์
        if (!listBank || listBank.length === 0) {
            return sendError('ไม่พบ', `bank account for owner ${ownerId}`);
        }

        // ส่งคืนเฉพาะ document แรก (เพราะ group แล้วจะได้แค่ 1 document)
        return listBank[0];

    } catch (error) {
        // ขั้นตอนที่ 6: จัดการ Error
        if (error.code === 11000 && error.keyPattern.accountNumber) {
            return sendError('ซ้ำ', 'Bank Number')
        }
        return sendError('เกิดข้อผิดพลาด', error.message || 'Internal server error');
    }
};


exports.deleteBankAccountId = async (id) => {

    try {

        return await banks.findOneAndDelete({_id: id})

    } catch (error) {
        throw error
    }
}


exports.findBankNumber = async (accountNumber) => {

    try {

        // รองรับข้อมูลเก่าที่เก็บเป็นตัวเลข และใหม่ที่เก็บเป็นข้อความ
        const s = String(accountNumber ?? '').replace(/\D/g, '')
        const n = Number(s)
        return await banks.findOne({accountNumber: {$in: [s, ...(Number.isFinite(n) && s ? [n] : [])]}})

    } catch (error) {
        throw error
    }
}

// รูป/ชื่อหอสำหรับหน้า login: หาจากชื่อลิงก์ (slug) ก่อน ไม่มีค่อยหาจาก domain
exports.getImageLogo = async (domain, slug = '') => {
    try {
        const s = String(slug || '').trim().toLowerCase();
        const logo = s
            ? await ApartmentSchemaModel.findOne({slug: s}).select('img apartmentName').lean()
            : domain ? await ApartmentSchemaModel.findOne({domain: domain}).select('img apartmentName').lean() : null

        return {
            success: !!logo,
            img: logo?.img ?? null,
            name: logo?.apartmentName ?? null,
        }

    } catch (error) {
        return {
            success: false,
            img: null,
            error: error.message || 'unknown error'
        }
    }
}

/**
 * แก้ค่าบริการ: ชื่อ/สถานะ/รายละเอียด มีผลทันที
 * ราคา: ไม่เขียนทับ — เพิ่มลง priceSchedule ให้มีผลตั้งแต่รอบบิลที่เลือก (ค่าเริ่มต้น = บิลเดือนหน้า)
 */
exports.updateServiceInApartment = async (ownerId, serviceId, body = {}, effective = 'next', changedBy = '') => {
    const apt = await ApartmentSchemaModel.findOne({owner: ownerId, 'services._id': serviceId});
    if (!apt) throw httpError(404, 'ไม่พบค่าบริการนี้');
    const svc = apt.services.id(serviceId);

    if (body.name !== undefined) {
        const name = String(body.name).trim();
        if (!name) throw httpError(400, 'กรุณากรอกชื่อบริการ');
        if (apt.services.some((s) => String(s._id) !== String(serviceId) && s.name === name)) throw httpError(409, 'มีบริการชื่อนี้แล้ว');
        svc.name = name;
    }
    if (body.enabled !== undefined) svc.enabled = !!body.enabled;
    if (body.applyToAll !== undefined) svc.applyToAll = !!body.applyToAll;
    if (body.description !== undefined) svc.description = body.description;
    if (body.unit !== undefined && ['monthly', 'daily', 'onetime'].includes(body.unit)) svc.unit = body.unit;


    let effectiveFrom = null;
    if (body.price !== undefined) {
        const price = Number(body.price);
        if (!Number.isFinite(price) || price < 0) throw httpError(400, 'ราคาต้องเป็นตัวเลขตั้งแต่ 0');
        const nowKey = currentPeriodKey();
        effectiveFrom = effectiveKeyFrom(effective);
        const priceAtTarget = resolveServicePrice(svc.toObject(), effectiveFrom);
        const pending = upcoming(svc.priceSchedule, nowKey).length > 0;
        if (price !== priceAtTarget || pending) {
            const plain = (svc.priceSchedule || []).map((e) => (typeof e.toObject === 'function' ? e.toObject() : e));
            svc.priceSchedule = addToSchedule(plain, {
                effectiveFrom,
                price,
                changedAt: new Date(),
                changedBy: String(changedBy || '')
            });
        } else {
            effectiveFrom = null;
        }
    }
    // บันทึกเฉพาะบริการตัวนี้ (ไม่ save ทั้งหอ — ข้อมูลเก่าที่ไม่ครบในรายการอื่นจะไม่ทำให้แก้ไม่ได้)
    if (!svc.name || !String(svc.name).trim()) throw httpError(400, 'กรุณากรอกชื่อบริการ');
    await ApartmentSchemaModel.updateOne(
        {_id: apt._id, 'services._id': svc._id},
        {$set: {'services.$': svc.toObject()}}
    );
    return {service: svc, effectiveFrom, effectiveLabel: effectiveFrom != null ? periodLabel(effectiveFrom) : null};
};

/** ลบค่าบริการ และเอาออกจากผู้เช่าที่ใช้อยู่ (บิลที่ออกไปแล้วไม่กระทบ) */
exports.deleteServiceInApartment = async (ownerId, serviceId) => {
    const apt = await ApartmentSchemaModel.findOne({owner: ownerId, 'services._id': serviceId});
    if (!apt) throw httpError(404, 'ไม่พบค่าบริการนี้');
    // ลบตรง ๆ (ลบรายการที่ข้อมูลไม่ครบได้ด้วย เช่น บริการที่ไม่มีชื่อ)
    await ApartmentSchemaModel.updateOne({_id: apt._id}, {$pull: {services: {_id: apt.services.id(serviceId)._id}}});
    const Tenant = mongoose.model('Tenant');
    const r = await Tenant.updateMany({serviceUsage: String(serviceId)}, {$pull: {serviceUsage: String(serviceId)}});
    return {removedFromTenants: r.modifiedCount || 0};
};
