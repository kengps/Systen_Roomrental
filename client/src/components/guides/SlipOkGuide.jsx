import { QuestionCircleOutlined } from '@ant-design/icons';
import { Alert, Button, Drawer, Steps } from 'antd';
import { useState } from 'react';

const OFFICIAL = 'https://slipok.com/how-to-use-slipok-thoroughly/';

/**
 * คู่มือเชื่อม SlipOK (ตรวจสลิปอัตโนมัติ) — ปุ่มลิงก์ + หน้าต่างด้านข้าง
 * ขั้นตอนสมัครสรุปจากคู่มือของ SlipOK (ลิงก์ด้านล่าง) ขั้นตอนในระบบห้องเช่าเขียนตามหน้าจอของระบบนี้
 */
export default function SlipOkGuide({ label = 'วิธีตั้งค่า SlipOK', type = 'link', size = 'small' }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button type={type} size={size} icon={<QuestionCircleOutlined />} onClick={() => setOpen(true)} style={type === 'link' ? { padding: 0 } : undefined}>
                {label}
            </Button>
            <Drawer open={open} onClose={() => setOpen(false)} title="ตั้งค่าตรวจสลิปอัตโนมัติด้วย SlipOK" width="min(560px, 100vw)">
                <p style={{ marginTop: 0, color: '#5B6478', lineHeight: 1.7 }}>
                    SlipOK เช็กกับธนาคารว่าสลิปที่ผู้เช่าส่งมาเป็นรายการโอนจริง ยอดถูก และโอนเข้าบัญชีของหอ
                    ระบบจะยืนยันหรือปฏิเสธการชำระให้เอง เจ้าของหอไม่ต้องเปิดแอปธนาคารเช็กทีละรายการ
                    ค่าบริการ SlipOK เจ้าของหอจ่ายกับ SlipOK โดยตรงตามแพ็กเกจที่เลือก
                </p>

                <h3 style={{ fontSize: 16 }}>1. สมัคร SlipOK (ทำใน LINE)</h3>
                <Steps direction="vertical" size="small" current={-1} items={[
                    { title: 'เพิ่มเพื่อน LINE ของ SlipOK', description: 'จากลิงก์ในหน้าคู่มือของ SlipOK แล้วเลือกแพ็กเกจจากข้อความอัตโนมัติ หรือเมนู "สร้างร้าน"' },
                    { title: 'สร้างร้าน / แบรนด์', description: 'กด "สร้างร้านของคุณ" อนุญาตการยืนยันตัวตน ยอมรับเงื่อนไข แล้วกรอกชื่อแบรนด์ ประเภทธุรกิจ และเบอร์โทรของหอ' },
                    { title: 'ใส่บัญชีธนาคารที่รับเงิน', description: 'ใช้บัญชีเดียวกับที่ตั้งไว้ในเมนู การรับเงิน → บัญชีธนาคาร ของระบบนี้' },
                    { title: 'สร้างสาขา', description: 'กรอกข้อมูลสาขา (เช่น ชื่อหอ) แคปหน้าจอที่มี QR Code ไว้ แล้วกด "สร้างสาขา" ตรวจข้อมูลและกด "เริ่มใช้งาน"' },
                    { title: 'ยืนยันกับ SlipOK-Bot', description: 'เชิญ SlipOK-Bot เข้ากลุ่ม LINE ของทีม แล้วส่งรูป QR Code ที่แคปไว้ ถ้าบอทตอบยืนยันกลับมาแปลว่าสมัครเสร็จ' },
                ]} />

                <h3 style={{ fontSize: 16 }}>2. ขอ API Key และ Branch ID</h3>
                <p style={{ color: '#5B6478', lineHeight: 1.7 }}>
                    ระบบห้องเช่าเชื่อม SlipOK ผ่าน API จึงต้องใช้ <b>API Key</b> และ <b>Branch ID</b> (รหัสสาขา เป็นตัวเลข)
                    ดูได้ในส่วนจัดการร้าน/สาขาของ SlipOK ถ้าหาไม่เจอ ให้ทักแอดมินใน LINE ของ SlipOK ว่าต้องการ "API Key และ Branch ID สำหรับเชื่อมระบบ"
                    บางแพ็กเกจอาจต้องเปิดใช้ API ก่อน
                </p>

                <h3 style={{ fontSize: 16 }}>3. ใส่ในระบบห้องเช่า</h3>
                <Steps direction="vertical" size="small" current={-1} items={[
                    { title: 'เมนู การรับเงิน → บัญชีธนาคาร', description: 'กดแก้ไขบัญชีที่ตรงกับใน SlipOK แล้วกรอก API Key และ Branch ID ในส่วน "ข้อมูลสำหรับตรวจสอบสลิป" กดบันทึก' },
                    { title: 'เมนู การรับเงิน → วิธีรับชำระเงิน', description: 'เลือก "ตรวจสลิปอัตโนมัติ" แล้วบันทึก (ต้องเป็นแพ็กเกจที่มีฟีเจอร์นี้)' },
                    { title: 'ลองส่งสลิปจริง 1 รายการ', description: 'ให้ผู้เช่าหรือตัวเองโอนแล้วส่งสลิปในระบบ ถ้าตั้งถูก สถานะจะเปลี่ยนเป็นยืนยันแล้วเองภายในไม่กี่วินาที' },
                ]} />

                <Alert type="info" showIcon style={{ marginTop: 8 }} message="ถ้าระบบตรวจไม่ได้ (เช่น โควตาหมด หรือ key ผิด) สลิปจะถูกส่งให้เจ้าของหอตรวจเองตามปกติ ไม่มีรายการหาย" />
                <Alert type="warning" showIcon style={{ marginTop: 8 }}
                    message="โควตาสลิป: ดูแพ็กเกจและจำนวนสลิปที่เหลือใน LINE ของ SlipOK (เมนู แก้ไขข้อมูลร้าน → ข้อมูลร้าน) สลิปที่เกินโควตาจะถูกคิดเงินรอบถัดไป" />

                <p style={{ marginTop: 16 }}>
                    คู่มือฉบับเต็มของ SlipOK: <a href={OFFICIAL} target="_blank" rel="noreferrer">วิธีใช้งาน SlipOK อย่างละเอียด</a>
                </p>
            </Drawer>
        </>
    );
}
