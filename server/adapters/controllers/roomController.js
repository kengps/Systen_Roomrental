const {Room, RentDetails, AdditionalCharge} = require("../../frameworks/database/mongoDB/models/roomDetail");
const {handleRequestError} = require("../../frameworks/webserver/utils/HOCHandelRequest");
const {sendResponse, sendResponseHono} = require("../../frameworks/webserver/utils/responseMessage");

const {
    addressApartment,
    apartmentData,
    addServicesInApartment,
    getServicesInApartment,
    updateServiceInApartment,
    deleteServiceInApartment,
    getImageLogo
} = require("../repositories/apartment");
const {SubmitLogs} = require("../repositories/logactions/logactionsRepository");
const {findOwner} = require("../repositories/register");
const {assignServices, deleteServices} = require("../repositories/tenant/tanantReposit");

const createRoom = handleRequestError(async (c) => {
    const {value} = await c.req.json();
    const {rooms, profileId, apartmentId} = value;


    try {
        const profileOrConditions = [
            {owner: profileId},
            {owner: {$exists: false}},
            {owner: null}
        ];


        const conditions = rooms.map(room => ({
            floor: room.floor,
            roomNumber: room.roomNumber,
            $or: profileOrConditions
        }));

        const existingRooms = await Room.find({$or: conditions});


        const existingSet = new Set(existingRooms.map(room => `${room.floor}-${room.roomNumber}`));

        const newRooms = rooms.filter(room => !existingSet.has(`${room.floor}-${room.roomNumber}`));

        if (newRooms.length === 0) {
            return c.json({
                success: false,
                message: 'ห้องทั้งหมดมีอยู่แล้วในระบบ',
            });
        }

        // โควตาจำนวนห้องตามแพ็กเกจ (รวมทุกหอ)
        {
            const sub = require('../services/subscription');
            const {loadAccount} = require('../../frameworks/webserver/middleware/scope');
            const owner = await sub.ownerForAccount(await loadAccount(c));
            await sub.assertLimit(owner, 'rooms', newRooms.length);
        }

        const roomResult = await Room.insertMany(newRooms.map(room => ({
            owner: profileId,
            apartmentId: apartmentId || null,
            floor: room.floor,
            roomNumber: room.roomNumber,
            status: 'available'
        })));

        return sendResponseHono(c, 200, 'Create room successfully', roomResult);

    } catch (error) {
        console.log(`⩇⩇:⩇⩇🚨 file: roomController.js error :`, error);

        if (error.code === 'PLAN_LIMIT') {
            return c.json({success: false, status: 403, message: error.message, error: error.message});
        }
        return c.json({
            success: false,
            message: "เกิดข้อผิดพลาดในการสร้างห้องเช่า",
            error: error.message
        });
    }
});


const addTenetRoom = handleRequestError(async (c) => {
    const {price, status, tenet} = await c.req.json()


    try {

        // สร้างอ็อบเจ็กต์สำหรับการอัปเดต
        const updateFields = Object.keys(req.body).reduce((acc, key) => {
            // ตรวจสอบว่า key ไม่ใช่ 'id' 
            // เพราะเราไม่ต้องการอัปเดตค่า id
            if (key !== 'id') {
                // เพิ่ม key และค่าลงในอ็อบเจ็กต์ acc
                acc[key] = req.body[key];
            }
            // ส่งกลับ acc เพื่อใช้ในรอบถัดไป
            return acc;
        }, {}); // เริ่มต้นด้วยอ็อบเจ็กต์ว่าง

        // const updateFields2 = {...req.body}
        await Room.bulkWrite([{
            updateOne: {
                filter: {_id: req.body.id},
                update: {$set: updateFields},
                upsert: true
            }
        }]);

        return sendResponseHono(c, 200, 'Room updated successfully')

    } catch (error) {
        console.log(`⩇⩇:⩇⩇🚨  file: roomController.js:131  error :`, error);


    }
})

const collectRent = handleRequestError(async (c) => {
    // console.log(`⩇⩇:⩇⩇🚨  file: roomController.js:6  req :`, req.body);

    // try {

    // } catch (error) {
    //     console.log(`⩇⩇:⩇⩇🚨  file: roomController.js:11  error :`, error);


    // }
})


const addRentDetails = handleRequestError(async (c) => {
    try {
        const {
            roomId,
            monthlyRent,
            water,
            electricity,
            internet,
            others,
            additionalCharges // รับข้อมูลค่าใช้จ่ายเพิ่มเติมจาก req.body
        } = await c.req.json();

        // ตรวจสอบว่าห้องเช่านี้มีอยู่หรือไม่
        const room = await Room.findById(roomId);
        if (!room) {
            return c.json({message: 'Room not found'});
        }

        // สร้างรายละเอียดค่าเช่าใหม่
        const rentDetails = new RentDetails({
            room: roomId,
            monthlyRent,
            water: {
                price: water.price,
                previousUnits: water.previousUnits,
                currentUnits: water.currentUnits,
                quality: water.quality,
                total: water.total,
            },
            electricity: {
                price: electricity.price,
                previousUnits: electricity.previousUnits,
                currentUnits: electricity.currentUnits,
                quality: electricity.quality,
                total: electricity.total,
            },
            // mobile,
            // tv,
            internet,
            others
        });

        // บันทึกค่าเช่า
        await rentDetails.save();

        // ถ้ามีค่าใช้จ่ายเพิ่มเติม ให้ทำการเพิ่ม
        if (additionalCharges && additionalCharges.length > 0) {
            for (let charge of additionalCharges) {
                const newCharge = new AdditionalCharge({
                    name: charge.name,
                    amount: charge.amount,
                    rentDetail: rentDetails._id
                });
                await newCharge.save();
                // เพิ่มค่าใช้จ่ายเพิ่มเติมลงใน RentDetails
                rentDetails.additionalCharges.push(newCharge._id);
            }
            await rentDetails.save(); // บันทึกการอัปเดตหลังเพิ่มค่าใช้จ่ายเพิ่มเติม
        }

        return c.json({message: 'Rent details added successfully', rentDetails});
    } catch (error) {
        console.error(error);
        c.json({message: 'Server error'});
    }
});


const listRoom = handleRequestError(async (c) => {

    const {profileId, apartmentId} = await c.req.query()

    try {

        let ownerId = await findOwner(profileId)


        if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) {
            ownerId = profileId
        }

        const query = { owner: ownerId };
        if (apartmentId) {
            query.apartmentId = apartmentId;

            // migration fallback: ถ้า apartment นี้ยังไม่มีห้อง แต่มีห้องเดิมที่ยังไม่ผูก apartment ให้ผูกทั้งหมดก่อน
            const scopedRooms = await Room.find(query);
            if (scopedRooms.length === 0) {
                await Room.updateMany(
                    { owner: ownerId, $or: [{ apartmentId: null }, { apartmentId: { $exists: false } }] },
                    { $set: { apartmentId } }
                );
            }
        }

        const listRoom = await Room.find(query);


        return sendResponseHono(c, 200, 'Get room success', listRoom, listRoom.length)
        //return c.json({ message: 'get List Rooms successfully', total: listRoom.length, listRoom })
    } catch (error) {
        throw error
    }
})


const listRentDetails = handleRequestError(async (c) => {
    try {
        const getMsgContents = await RentDetails.find().populate({path: 'room', select: {_id: 0, tenant: 1}}).exec();


        const listRentDetails = await RentDetails.find();

        return sendResponseHono(c, 200, 'Get room success', getMsgContents)
    } catch (error) {
        console.log(`⩇⩇:⩇⩇🚨  file: roomController.js:234  error :`, error);


    }
})

// บันทึกประวัติห้องเมื่อค่าเปลี่ยน (เก็บค่าเดิม → ค่าใหม่)
const logRoomChanges = async (rooms, type, field, getOld, newValue, by) => {
    try {
        const {logRoomEvents, tenantNameOf} = require('../services/roomHistory');
        const Tenant = require('../../frameworks/database/mongoDB/models/tenant');
        const changed = (rooms || []).filter((r) => Number(getOld(r) ?? 0) !== Number(newValue));
        if (!changed.length) return;
        const tenants = await Tenant.find({room: {$in: changed.map((r) => r._id)}, tenancyStatus: 'renting'}).select('room firstName lastName').lean();
        const tOf = new Map(tenants.map((t) => [String(t.room), t]));
        await logRoomEvents(changed.map((r) => ({
            room: r._id, apartmentId: r.apartmentId, type, field,
            from: getOld(r) ?? null, to: newValue, by,
            tenant: tOf.get(String(r._id))?._id, tenantName: tenantNameOf(tOf.get(String(r._id))),
        })));
    } catch (e) {
        console.warn('room history failed:', e.message);
    }
};

const updatePrice = handleRequestError(async (c) => {

    const {value} = await c.req.json()
    const {roomNumber, price, accountId} = value


    try {
        const before = await Room.find({_id: {$in: roomNumber}}).select('price apartmentId').lean().catch(() => []);
        // ที่ไม่ใช้ id ผู้อัปเดตเพราะให้ส่ง id ของ ห้องนั้นๆมา
        await Room.updateMany(
            {_id: {$in: roomNumber}},
            {$set: {price: price}}
        )
        await logRoomChanges(before, 'rent_change', 'rent', (r) => r.price, Number(price), c.get('user')?.id);

        return sendResponseHono(c, 200, 'update price success')
    } catch (error) {
        console.log(`⩇⩇:⩇⩇🚨  file: roomController.js:234  error :`, error);


    }
})
const updateUnitMeter = handleRequestError(async (c) => {

    const {value, accountId} = await c.req.json()

    const {roomNumber} = value


    // หา meterType จาก value ดึง key ออกมา
    const meterType = Object.keys(value).find(key => key !== 'roomNumber')


    if (!accountId) {
        const error = new Error("accountId is required");
        error.status = 400;
        throw error;
    }

    try {
        const before = await Room.find({_id: {$in: roomNumber}}).select('unitMeter apartmentId').lean().catch(() => []);
        if (['water', 'electric'].includes(meterType)) {
            await logRoomChanges(before, 'meter_set', meterType, (r) => r.unitMeter?.[meterType], Number(value[meterType]), c.get('user')?.id);
        }
        // ที่ไม่ใช้ id ผู้อัปเดตเพราะให้ส่ง id ของ ห้องนั้นๆมา
        await Room.updateMany(
            {_id: {$in: roomNumber}},
            {$set: {[`unitMeter.${meterType}`]: value[meterType]}} // อัปเดต unitMeter ตาม meterType ที่รับมาจาก value
        )

        return sendResponseHono(c, 200, `update price unit meters ${meterType} successfully`)
    } catch (error) {
        throw error

    }
})


const apartmant = handleRequestError(async (c) => {
    const {profileId} = await c.req.json()
    const result = await addressApartment(await c.req.json())

    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "apartmant",
            actor: profileId,
            details: result
        }
    )

    return c.json({message: 'save data apartment successfully', result})
})

const apartmantData = handleRequestError(async (c) => {


    const {profileId, apartmentId} = await c.req.query()


    let ownerId = await findOwner(profileId)


    if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) {
        ownerId = profileId
    }


    const result = await apartmentData(ownerId, apartmentId)

    return c.json({message: 'data', result})
})


const addServices = handleRequestError(async (c) => {


    const {accountId, apartmentId, ...services} = await c.req.json()


    let ownerId = await findOwner(accountId)


    if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) {
        ownerId = accountId
    }


    const data = await addServicesInApartment(ownerId, services, apartmentId);


    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "addServices",
            actor: accountId,
            details: data
        }
    )


    return c.json({message: 'Save The service fee has been successfully', data})
})
const getServices = handleRequestError(async (c) => {


    const {accountId, apartmentId} = await c.req.query()


    let ownerId = await findOwner(accountId)


    if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) {
        ownerId = accountId
    }


    const data = await getServicesInApartment(ownerId, apartmentId);


    return sendResponseHono(c, 201, 'get data successfully', data.services)
    //return c.json({ message: 'Save The service fee has been successfully', data })
})


// เจ้าของของผู้ใช้ที่ล็อกอิน (staff → เจ้าของหอ)
const ownerOfMe = async (c) => {
    const me = c.get('user')?.id
    let ownerId = await findOwner(me)
    if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) ownerId = me
    return ownerId
}

// แก้ค่าบริการ (เดิมไม่มี endpoint หน้าเว็บเรียกฟังก์ชันที่ไม่มีอยู่ → แก้/ลบ/เปิดปิดไม่ได้)
const updateServiceItem = handleRequestError(async (c) => {
    const {serviceId} = c.req.param()
    const {effective, ...body} = await c.req.json()
    const data = await updateServiceInApartment(await ownerOfMe(c), serviceId, body, effective || 'next', c.get('user')?.id)
    await SubmitLogs({ipAddress: '', action: 'updateService', actor: c.get('user')?.id || '', details: {serviceId, ...body, effectiveFrom: data.effectiveFrom}})
    return sendResponseHono(c, 200, 'update service successfully', data)
})

const deleteServiceItem = handleRequestError(async (c) => {
    const {serviceId} = c.req.param()
    const data = await deleteServiceInApartment(await ownerOfMe(c), serviceId)
    await SubmitLogs({ipAddress: '', action: 'deleteService', actor: c.get('user')?.id || '', details: {serviceId, ...data}})
    return sendResponseHono(c, 200, 'delete service successfully', data)
})

const assignServicesTenant = handleRequestError(async (c) => {
    const {tenantId} = await c.req.param()
    const {newServiceIds} = await c.req.json()


    const a = await assignServices(tenantId, newServiceIds)

    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "assignServices",
            actor: tenantId,
            details: a
        }
    )

    return c.json({message: a})
})


const deleteServicesTenant = handleRequestError(async (c) => {


    const {tenantId, serviceUsageId} = await c.req.param();


    const a = await deleteServices(tenantId, serviceUsageId)

    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "deleteServices",
            actor: tenantId,
            details: a
        }
    )

    return c.json({message: a})
})


const ImageLogo = handleRequestError(async (c) => {
    const {domainName, slug} = await c.req.json();

    if (!domainName && !slug) {
        const error = new Error('กรุณากรอก domainName หรือ slug');
        error.status = 400;
        throw error;
    }

    const result = await getImageLogo(domainName, slug);
    return c.json(result)

})
module.exports = {
    createRoom,
    addRentDetails,
    listRentDetails,
    listRoom,
    collectRent,
    addTenetRoom,
    updatePrice,
    apartmant,
    apartmantData,
    addServices,
    getServices,
    updateServiceItem,
    deleteServiceItem,
    assignServicesTenant,
    deleteServicesTenant,
    updateUnitMeter,
    ImageLogo
}