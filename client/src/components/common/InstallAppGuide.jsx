/**
 * ติดตั้งแอปบนมือถือ
 * - Android/Chrome ที่เบราว์เซอร์พร้อม → เปิดหน้าต่างติดตั้งของระบบ
 * - iPhone/iPad (ไม่มีหน้าต่างติดตั้ง), เปิดในแอป LINE/Facebook, เปิดผ่าน http → บอกวิธีทีละขั้น
 */
import { Alert, Modal } from 'antd';
import { useState } from 'react';
import { isStandalone, useInstallPrompt } from '../../pwa';

const ua = () => (typeof navigator !== 'undefined' ? navigator.userAgent || '' : '');

export function installPlatform() {
    const u = ua();
    const ios = /iPhone|iPad|iPod/i.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1);
    const inApp = /Line\/|FBAN|FBAV|Instagram|TikTok|MicroMessenger/i.test(u);
    const android = /Android/i.test(u);
    const secure = typeof window !== 'undefined' && (window.isSecureContext || location.hostname === 'localhost');
    const iosSafari = ios && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(u) && !inApp;
    return { ios, iosSafari, android, inApp, secure };
}

/** { show, onClick, modal } — show = ควรแสดงปุ่มติดตั้ง (ยังไม่ได้ติดตั้ง) */
export function useInstallApp({ mobileOnly = true } = {}) {
    const { canInstall, install } = useInstallPrompt();
    const [open, setOpen] = useState(false);
    const p = installPlatform();
    const standalone = isStandalone();
    const show = !standalone && (canInstall || !mobileOnly || p.ios || p.android);

    const onClick = async () => {
        if (canInstall) {
            await install();
            return;
        }
        setOpen(true);
    };

    const steps = [];
    let warn = null;
    if (!p.secure) {
        warn = 'ต้องเปิดเว็บผ่าน https:// ถึงจะติดตั้งเป็นแอปได้ (ลิงก์ที่เปิดอยู่เป็น http) กรุณาเปิดจากลิงก์ https ของระบบ';
    }
    if (p.inApp) {
        steps.push('ตอนนี้เปิดอยู่ในแอป LINE / Facebook ซึ่งติดตั้งไม่ได้');
        steps.push(p.ios ? 'กดปุ่ม ⋯ หรือไอคอนแชร์ แล้วเลือก "เปิดใน Safari"' : 'กดปุ่ม ⋮ แล้วเลือก "เปิดในเบราว์เซอร์" (Chrome)');
        steps.push('จากนั้นกด "ติดตั้งแอป" อีกครั้ง');
    } else if (p.ios) {
        if (!p.iosSafari) steps.push('แนะนำให้เปิดลิงก์นี้ใน Safari (Chrome บน iOS ใหม่ ๆ ก็ทำได้จากปุ่มแชร์เช่นกัน)');
        steps.push('กดปุ่มแชร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น) ที่แถบด้านล่างหรือด้านบน');
        steps.push('เลื่อนลงแล้วเลือก "เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen)');
        steps.push('กด "เพิ่ม" — ไอคอน "ห้องเช่า" จะอยู่บนหน้าจอโฮม');
    } else if (p.android) {
        steps.push('กดปุ่ม ⋮ มุมขวาบนของ Chrome');
        steps.push('เลือก "ติดตั้งแอป" หรือ "เพิ่มลงในหน้าจอหลัก"');
        steps.push('กด "ติดตั้ง" — ไอคอน "ห้องเช่า" จะอยู่บนหน้าจอหลัก');
        steps.push('ถ้าไม่เห็นเมนูนี้ ลองรีเฟรชหน้า 1 ครั้งแล้วรอสักครู่ (เบราว์เซอร์ต้องโหลดไฟล์แอปให้เสร็จก่อน)');
    } else {
        steps.push('ใน Chrome / Edge: กดไอคอนติดตั้งที่ช่องที่อยู่เว็บ (มุมขวา) หรือเมนู ⋮ → "ติดตั้ง ห้องเช่า"');
    }

    const modal = (
        <Modal open={open} onCancel={() => setOpen(false)} footer={null} title="ติดตั้งแอปลงเครื่อง" centered>
            {warn && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={warn} />}
            <ol style={{ paddingLeft: 20, margin: 0, lineHeight: 1.9, fontSize: 15 }}>
                {steps.map((s) => <li key={s}>{s}</li>)}
            </ol>
            <div style={{ marginTop: 12, color: '#5B6478', fontSize: 13 }}>
                ติดตั้งแล้วเปิดจากไอคอนบนหน้าจอได้เลย ไม่ต้องเข้าเว็บ และได้รับแจ้งเตือนในแอป
            </div>
        </Modal>
    );

    return { show, onClick, modal, canInstall };
}
