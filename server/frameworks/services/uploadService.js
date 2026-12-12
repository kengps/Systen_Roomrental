const {
    S3Client,
    HeadObjectCommand,
    PutObjectCommand,
    DeleteObjectCommand,
    GetObjectCommand,
} = require('@aws-sdk/client-s3');

class UploadService {
    constructor() {
        this.s3 = new S3Client({
            region: process.env.AWS_REGION,
            credentials: {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID,
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
            },
        });
    }

    async checkIfFileExists(key) {
        const params = {
            Bucket: process.env.AWS_S3_BUCKET,
            Key: key,
        };

        try {
            await this.s3.send(new HeadObjectCommand(params));
            return true;
        } catch (error) {
            if (error.name === 'NotFound') return false;
            console.error('Error checking file:', error.message);
            throw error;
        }
    }

    /**
     * file: { buffer, type, ownerId } (type = ชนิดที่ตรวจจากเนื้อไฟล์แล้ว)
     * หรือ Blob แบบเดิม (ไม่มีเจ้าของ)
     */
    async uploadFile(file) {

        // ตั้งนามสกุลจากชนิดไฟล์จริง ไม่ใช้นามสกุลจากชื่อไฟล์ที่ผู้ใช้ส่งมา
        const EXT = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf'};
        const fileExtension = EXT[file.type] || 'bin';
        // ชื่อไฟล์เดาไม่ได้ (เดิมเวลา + สุ่ม 6 ตัว)
        const rand = require('crypto').randomBytes(12).toString('hex');
        const filename = `${Date.now()}-${rand}.${fileExtension}`;

        const body = file.buffer ? file.buffer : Buffer.from(await file.arrayBuffer());

        const params = {
            Bucket: process.env.AWS_S3_BUCKET,
            Key: `apartments/uploads/${filename}`,
            Body: body,
            ContentType: file.type,
            // แสดงในเบราว์เซอร์ได้ แต่ไม่ให้เดาชนิดไฟล์เอง
            ContentDisposition: 'inline',
            ...(file.ownerId ? {Metadata: {uploadedby: String(file.ownerId)}} : {}),
        };

        await this.s3.send(new PutObjectCommand(params));

        return {
            key: `apartments/uploads/${filename}`,
            location: `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/apartments/uploads/${filename}`,
        };
    }

    /** id ผู้อัปโหลด ('' = ไฟล์เก่าที่ไม่มีข้อมูล, undefined = ไม่พบไฟล์) */
    async fileOwner(key) {
        try {
            const head = await this.s3.send(new HeadObjectCommand({Bucket: process.env.AWS_S3_BUCKET, Key: key}));
            return String(head?.Metadata?.uploadedby || '');
        } catch (error) {
            if (error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) return undefined;
            throw error;
        }
    }

    /** อ่านไฟล์ → { body: Buffer, contentType } หรือ null ถ้าไม่พบ */
    async getFile(key) {
        try {
            const r = await this.s3.send(new GetObjectCommand({Bucket: process.env.AWS_S3_BUCKET, Key: key}));
            const body = Buffer.from(await r.Body.transformToByteArray());
            return {body, contentType: r.ContentType || 'application/octet-stream'};
        } catch (error) {
            if (error.name === 'NoSuchKey' || error.$metadata?.httpStatusCode === 404) return null;
            throw error;
        }
    }

    async deleteFile(key) {
        const params = {
            Bucket: process.env.AWS_S3_BUCKET,
            Key: key,
        };

        await this.s3.send(new DeleteObjectCommand(params));
        console.log(`Deleted: ${key}`);
    }
}

module.exports = new UploadService();
