const {default: mongoose} = require("mongoose");
const {handleRequestError} = require("../../frameworks/webserver/utils/HOCHandelRequest");
const {sendResponse, sendResponseHono} = require("../../frameworks/webserver/utils/responseMessage");
const {
    findRoom,
    updateStatusRoom,
    BankAccount,
    getBankAccount,
    deleteBankAccountId,
    updateBankAccountId,
    listApartments,
    getApartmentById,
    createApartment,
    apartmentData
} = require("../repositories/apartment");
const {RegistersWithTenant} = require("./registerController");

const {createTenant, editTenant, getTeanantInParent, updateTenancys} = require("../repositories/tenant/tanantReposit");
const {logRoomEvent, tenantNameOf} = require("../services/roomHistory");
const TenantModel = require("../../frameworks/database/mongoDB/models/tenant");

const {findOwner, diableAccountId} = require("../repositories/register");
const {SubmitLogs} = require("../repositories/logactions/logactionsRepository");


// ฟังก์ชัน userRegister
const addTenants = handleRequestError(async (c) => {

    //tanant

    const {
        prefix,
        firstName,
        lastName,
        deposit,
        phoneNumber,
        contractDuration,
        moveInDate,
        profileId,
        username,
        password,
        roomId,
        apartmentId,
        nationalId,
        address,
        monthlyRent
    } = await c.req.json()


    const session = await mongoose.startSession();
    session.startTransaction();

    try {

        const roomExits = await findRoom(roomId, session)


        if (!roomExits) {
            const error = new Error("Room is not flound!");
            error.status = 401;
            throw error;
            //return sendResponse(res, 401, "Room is not flound");
        }
        if (roomExits.status === 'unavailable') {
            const error = new Error("This room is already rented!");
            error.status = 404;
            throw error;
            //return sendResponse(res, 404, "This room is already rented.");
        }
        // ✅ จองห้องก่อน
        roomExits.status = 'unavailable';
        await roomExits.save({session});
        //ลำดับแรก ทำการสมัคร username ก่อน
        let value = {
            profileId,
            username,
            password,
            confirmPassword: password,
            role: 'User',

        }


        const ownerId = await findOwner(profileId)

        // resolve apartment (ดึง apartment หลัก หากยังไม่ส่งมา)
        let resolvedApartmentId = apartmentId;
        if (!resolvedApartmentId) {
            const defaultApartment = await apartmentData(ownerId);
            resolvedApartmentId = defaultApartment?._id || null;
        }

        const newUser = await RegistersWithTenant(value)
        const newProfile = newUser._id
        const roomIds = roomExits._id


        const valuesTenant = {
            prefix,
            firstName,
            ownerId,
            lastName,
            roomIds,
            deposit,
            phoneNumber,
            contractDuration,
            moveInDate,
            newProfile,
            profileId,
            apartmentId: resolvedApartmentId
        }
        const tenant = await createTenant(valuesTenant);

        await session.commitTransaction();
        session.endSession();

        // เปิดสัญญาฉบับแรกพร้อมกับเพิ่มผู้เช่า
        try {
            await require('../services/contracts').createForTenant(tenant, {
                startDate: moveInDate, months: contractDuration, deposit, nationalId, address,
                monthlyRent: monthlyRent ?? undefined, by: c.get('user')?.id,
            });
        } catch (e) {
            console.warn('create contract on add tenant:', e.message);
        }

        await logRoomEvent({
            room: tenant?.room || roomId, apartmentId: tenant?.apartmentId || resolvedApartmentId, type: 'move_in',
            at: moveInDate ? new Date(moveInDate) : new Date(), tenant: tenant?._id,
            tenantName: `${firstName || ''} ${lastName || ''}`.trim(), by: c.get('user')?.id,
        });

        await SubmitLogs(
            {
                ipAddress: 0 || '',
                action: "addTanets",
                actor: profileId,
                details: {tenant, newUser}
            }
        )

        return c.json({
            message: 'Create new Tenant successfully',
            tenant: tenant,
            profile: newUser
        })
    } catch (error) {

        await session.abortTransaction();
        session.endSession();
        throw error
    }

});

// ฟังก์ชัน userRegister
const editTenants = handleRequestError(async (c) => {


    let data = await c.req.json()
    const profileId = c.get('user')?.id


    const session = await mongoose.startSession();
    session.startTransaction();

    let ownerId = await findOwner(profileId)


    // if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) {
    //     ownerId = profileId
    // }


    try {

        await session.commitTransaction();
        session.endSession();


        const prev = await TenantModel.findById(data?.id).select('room apartmentId firstName lastName tenancyStatus').lean().catch(() => null);
        const tenant = await editTenant(data);
        if (prev?.room && tenant?.room && String(prev.room) !== String(tenant.room)) {
            const name = tenantNameOf(tenant);
            const by = c.get('user')?.id;
            await logRoomEvent({ room: prev.room, apartmentId: prev.apartmentId, type: 'room_change', tenant: tenant._id, tenantName: name, note: 'ย้ายออกไปห้องอื่น', from: String(prev.room), to: String(tenant.room), by });
            await logRoomEvent({ room: tenant.room, apartmentId: tenant.apartmentId, type: 'room_change', tenant: tenant._id, tenantName: name, note: 'ย้ายเข้ามาจากห้องอื่น', from: String(prev.room), to: String(tenant.room), by });
        }

        return c.json({
            success: true,
            message: 'update Tenant successfully',

        })
    } catch (error) {

        await session.abortTransaction();
        session.endSession();
        throw error
    }

});


const getTenantParent = handleRequestError(async (c) => {
    const {accountId, page = '1', limit = '10', apartmentId} = c.req.query()

    let ownerId = await findOwner(accountId)

    if (
        !ownerId ||
        (Array.isArray(ownerId) && ownerId.length === 0)
    ) {
        ownerId = accountId
    }

    const currentPage = Math.max(1, parseInt(page, 10) || 1)
    const pageLimit = Math.min(
        100,
        Math.max(1, parseInt(limit, 10) || 10)
    )

    const result = await getTeanantInParent(
        ownerId,
        currentPage,
        pageLimit,
        apartmentId
    )

    return sendResponseHono(c, 200, "data Tenant", result)
})

const updateTenancy = handleRequestError(async (c) => {


    const {tenantId} = await c.req.param()
    const {moveOutDate, tenancyStatus, disableAccuont} = await c.req.json()

    const before = await TenantModel.findById(tenantId).select('tenancyStatus').lean().catch(() => null)
    const data = await updateTenancys(tenantId, tenancyStatus, moveOutDate)
    if (data && tenancyStatus === 'moved' && before?.tenancyStatus !== 'moved') {
        await require('../services/contracts').endForTenant(data._id, {at: moveOutDate, by: c.get('user')?.id});
    }
    // LINE: ย้ายออก → เห็นเมนูคนทั่วไป / กลับมาเช่า → เมนูผู้เช่า (ไม่รอ)
    if (data && before?.tenancyStatus !== tenancyStatus) require('../../line').onTenantStatusChanged(data._id);
    if (data?.room && before?.tenancyStatus !== tenancyStatus) {
        await logRoomEvent({
            room: data.room, apartmentId: data.apartmentId,
            type: tenancyStatus === 'moved' ? 'move_out' : 'move_in',
            at: tenancyStatus === 'moved' && moveOutDate ? new Date(moveOutDate) : new Date(),
            tenant: data._id, tenantName: tenantNameOf(data), by: c.get('user')?.id,
        });
    }

    // ปิดการใช้งาน accountId
    if (disableAccuont) {
        let accId = data.accountId
        await diableAccountId(accId)

    }
    // update status ห้อง
    const update = await updateStatusRoom(data.room, tenancyStatus)

    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "updateTenancy",
            actor: tenantId,
            details: update
        }
    )


    return c.json({message: "update data tenant successfully"})

})


const addBankAccount = handleRequestError(async (c) => {

    const {accountId, accountName, accountNumber, bankKey, apartmentId, API_KEY, BRANCH_ID} = await c.req.json()


    let ownerId = await findOwner(accountId)


    if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) {

        ownerId = accountId
    }

    // เดิมไม่ได้ส่ง API_KEY / BRANCH_ID ไปบันทึก → ตั้งค่า SlipOK แล้วหาย
    const db = await BankAccount(ownerId, bankKey, accountNumber, accountName, apartmentId, API_KEY, BRANCH_ID)

    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "addBankAccount",
            actor: accountId,
            details: db
        }
    )


    return sendResponseHono(c, 201, "save account bank successfully", db);


})
const getBanksAccount = handleRequestError(async (c) => {

    const {accountId} = await c.req.param()
    const {apartmentId} = await c.req.query()


    let ownerId = await findOwner(accountId)


    if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) {

        ownerId = accountId
    }

    const db = await getBankAccount(ownerId, apartmentId)


    return sendResponseHono(c, 201, "save account bank successfully", db);


})

const deleteBanksAccount = handleRequestError(async (c) => {


    const {bankId} = await c.req.param()

    await deleteBankAccountId(bankId)

    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "deleteBankAccount",
            actor: c.get('user')?.id || '',
            details: bankId
        }
    )


    return c.json({status: 200, message: "delete bank account successfully"})

})

// แก้ไขบัญชีธนาคาร (เดิมไม่มี endpoint นี้ หน้าเว็บแก้แค่ในหน้าจอ ไม่ได้บันทึก)
const updateBanksAccount = handleRequestError(async (c) => {
    const {bankId} = c.req.param()
    const body = await c.req.json()
    const {bankKey, accountNumber, accountName, API_KEY, BRANCH_ID} = body

    const db = await updateBankAccountId(bankId, {bankKey, accountNumber, accountName, API_KEY, BRANCH_ID})

    await SubmitLogs({ipAddress: '', action: "updateBankAccount", actor: c.get('user')?.id || '', details: {bankId, bankKey, accountName}})

    return sendResponseHono(c, 200, "update bank account successfully", db);
})


// ดึงรายการ apartment ทั้งหมดของ owner (รองรับ multi-property)
const listMyApartments = handleRequestError(async (c) => {
    const { accountId } = c.req.query();
    let ownerId = await findOwner(accountId);

    if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) {
        ownerId = accountId;
    }

    const data = await listApartments(ownerId);
    return sendResponseHono(c, 200, 'apartments', data);
});

// ดึง apartment เดี่ยวตาม id (ตรวจสอบ ownership)
const getMyApartment = handleRequestError(async (c) => {
    const { apartmentId } = c.req.param();
    const { accountId } = c.req.query();

    let ownerId = await findOwner(accountId);
    if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) {
        ownerId = accountId;
    }

    const data = await getApartmentById(ownerId, apartmentId);
    if (!data) {
        return sendResponseHono(c, 404, 'Apartment not found');
    }

    return sendResponseHono(c, 200, 'apartment', data);
});

// สร้าง apartment ใหม่ของ owner เดิม
const createMyApartment = handleRequestError(async (c) => {
    const body = await c.req.json();
    const { accountId, ...apartmentFields } = body;

    let ownerId = await findOwner(accountId);
    if (!ownerId || Array.isArray(ownerId) && ownerId.length === 0) {
        ownerId = accountId;
    }

    // โควตาจำนวนหอตามแพ็กเกจ
    {
        const sub = require('../services/subscription');
        const {loadAccount} = require('../../frameworks/webserver/middleware/scope');
        const owner = await sub.ownerForAccount(await loadAccount(c));
        await sub.assertLimit(owner, 'apartments', 1);
    }

    const data = await createApartment({
        profileId: ownerId,
        ...apartmentFields
    });

    await SubmitLogs({
        ipAddress: 0 || '',
        action: 'createApartment',
        actor: accountId,
        details: data
    });

    return sendResponseHono(c, 201, 'apartment created', data);
});

module.exports = {
    addTenants, editTenants, getTenantParent, updateTenancy, addBankAccount, getBanksAccount, deleteBanksAccount, updateBanksAccount,
    listMyApartments, getMyApartment, createMyApartment
}