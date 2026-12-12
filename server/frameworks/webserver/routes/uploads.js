const express = require('express');
const { createRoom, addRentDetails, listRentDetails, listRoom, collectRent, addTenetRoom, updatePrice, apartmant, apartmantData } = require('../../../adapters/controllers/roomController');
const { Hono } = require('hono');
const { UploadFiles ,DeleteFiles, FileOwner} = require('../../../adapters/controllers/uploadFilesController');
const { detectMime } = require('../../../utils/fileSignature');


const {auth} = require('../middleware/auth');

const appUploads = new Hono()

// อนุญาตเฉพาะรูปภาพ/PDF (สลิป, โลโก้, เอกสารสัญญา) และจำกัดขนาด
const ALLOWED_TYPES = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'application/pdf': 'pdf',
};
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const UPLOAD_PREFIX = 'apartments/uploads/';



//apartmentName
// appRooms.post('/apartment-address', apartmant);
// appRooms.get('/apartment', apartmantData);


appUploads.post('/upload', auth, async (c) => {
    const body = await c.req.parseBody();

    // ถ้าไม่รู้ว่า key คืออะไร
    const file = body.file ?? Object.values(body)[0]; // ใช้ key แรกถ้าไม่มี 'file'

    if (!file || typeof file === 'string') {
        return c.json({ error: 'File not found or invalid' }, 400);
    }

    if (!ALLOWED_TYPES[file.type]) {
        return c.json({ error: 'ไฟล์ต้องเป็นรูปภาพ (jpg, png, webp, gif) หรือ PDF เท่านั้น' }, 400);
    }
    if (file.size > MAX_UPLOAD_BYTES) {
        return c.json({ error: 'ไฟล์ใหญ่เกิน 10 MB' }, 400);
    }

    // BUG-006: ดูชนิดไฟล์จากเนื้อไฟล์จริง ไม่เชื่อ content-type ที่ส่งมา
    const buffer = Buffer.from(await file.arrayBuffer());
    const mime = detectMime(buffer);
    if (!mime) {
        return c.json({ error: 'ไฟล์ต้องเป็นรูปภาพ (jpg, png, webp, gif) หรือ PDF เท่านั้น' }, 400);
    }

    // BUG-005: ผูกไฟล์กับผู้อัปโหลด (ใช้ตรวจตอนลบ)
    const result = await UploadFiles({ buffer, type: mime, ownerId: String(c.get('user')?.id || '') })
    // ดำเนินการต่อ...
    return c.json({
        result
    });

});

// ลูกค้าก็ใช้ลบสลิปที่เพิ่งอัปโหลดได้ (จากหน้า preview) จึงไม่ใส่ adminCheck
appUploads.delete('/upload/file', auth, async (c) => {

    const { key } = await c.req.query()

    // ลบได้เฉพาะไฟล์ในโฟลเดอร์ upload ของระบบ และห้ามมี '..'
    if (typeof key !== 'string' || !key.startsWith(UPLOAD_PREFIX) || key.includes('..')) {
        return c.json({ error: 'Invalid key' }, 400);
    }
    // // ถ้าไม่รู้ว่า key คืออะไร
    // const file = body.file ?? Object.values(body)[0]; // ใช้ key แรกถ้าไม่มี 'file'

    // if (!file || typeof file === 'string') {
    //     return c.json({ error: 'File not found or invalid' }, 400);
    // }

    // BUG-005: ลบได้เฉพาะไฟล์ที่ตัวเองอัปโหลด (Developer ลบได้ทุกไฟล์)
    const me = c.get('user') || {};
    const isDev = String(me.role || '').trim() === 'Developer';
    if (!isDev) {
        const uploader = await FileOwner(key);
        if (uploader === undefined) return c.json({ error: 'ไม่พบไฟล์' }, 404);
        if (!uploader || uploader !== String(me.id)) return c.json({ error: 'ไม่มีสิทธิ์ลบไฟล์นี้' }, 403);
    }

    const result = await DeleteFiles(key)
    // // ดำเนินการต่อ...
    return c.json({
        result: 'df'
    });

});

module.exports = appUploads