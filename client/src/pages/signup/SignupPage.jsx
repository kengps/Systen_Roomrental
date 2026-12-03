/**
 * สมัครทดลองใช้ฟรี 30 วัน (สาธารณะ) → สร้างบัญชีเจ้าของ + หอแรก แล้วเข้าสู่ระบบให้เลย
 */
import { HomeOutlined } from '@ant-design/icons';
import { Alert, Button, ConfigProvider, Form, Input } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { signupTrial } from '../../service/api/trial';
import persistMiddleware from '../../service/zustand/middleware/persistMiddleware';

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const C = { ink: '#0F172A', muted: '#5B6478', line: '#E6E8F0', page: '#F4F5F9', primary: '#4F46E5', primarySoft: '#EEF0FF' };

const css = `
.su-page { min-height: 100vh; background: ${C.page}; display: flex; align-items: center; justify-content: center; padding: 24px 12px; font-family: ${FONT}; color: ${C.ink}; }
.su-card { width: 100%; max-width: 520px; background: #fff; border: 1px solid ${C.line}; border-radius: 20px; padding: clamp(20px, 4vw, 32px); }
.su-h { margin: 0 0 4px; font-size: 24px; font-weight: 700; display: flex; gap: 10px; align-items: center; }
.su-sub { margin: 0 0 20px; color: ${C.muted}; font-size: 14px; line-height: 1.6; }
.su-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr)); column-gap: 12px; }
.su-sec { font-size: 13px; font-weight: 700; color: ${C.muted}; margin: 4px 0 8px; }
`;

export default function SignupPage() {
    const [form] = Form.useForm();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const { Login } = persistMiddleware();
    const slug = Form.useWatch('slug', form);

    const onFinish = async (v) => {
        setLoading(true);
        setError('');
        try {
            const res = await signupTrial(v);
            try { localStorage.setItem('loginSlug', res?.slug || v.slug); } catch { /* ignore */ }
            // เข้าสู่ระบบให้เลย แล้วโหลดหน้าใหม่ให้ระบบเตรียมข้อมูลหอ
            const data = await Login({ username: v.username, password: v.password });
            if (data?.token) localStorage.setItem('token', data.token);
            window.location.assign('/apartment/setting');
        } catch (e) {
            setError(e?.message || 'สมัครไม่สำเร็จ ลองใหม่อีกครั้ง');
        } finally {
            setLoading(false);
        }
    };

    return (
        <ConfigProvider theme={{ token: { colorPrimary: C.primary, borderRadius: 12, fontFamily: FONT, controlHeight: 44 } }}>
            <style>{css}</style>
            <div className="su-page">
                <div className="su-card">
                    <h1 className="su-h"><HomeOutlined /> ทดลองใช้ฟรี 30 วัน</h1>
                    <p className="su-sub">
                        สร้างบัญชีเจ้าของหอพักและหอแรกของคุณ ไม่ต้องจด domain — ได้ลิงก์เข้าระบบสำหรับแจกผู้เช่าทันที
                        ครบ 30 วันข้อมูลยังอยู่ (ดูได้อย่างเดียว) ต้องการใช้ต่อติดต่อซื้อแพ็กเกจ
                    </p>

                    <Form form={form} layout="vertical" onFinish={onFinish} requiredMark={false}>
                        <div className="su-sec">ข้อมูลหอพัก</div>
                        <Form.Item name="apartmentName" label="ชื่อหอพัก" rules={[{ required: true, message: 'กรุณากรอกชื่อหอพัก' }]}>
                            <Input placeholder="เช่น บ้านสุขอพาร์ทเมนท์" />
                        </Form.Item>
                        <Form.Item
                            name="slug" label="ชื่อลิงก์เข้าระบบ (a-z 0-9 และ -)"
                            normalize={(v) => String(v || '').toLowerCase().replace(/[^a-z0-9-]/g, '')}
                            rules={[
                                { required: true, message: 'กรุณาตั้งชื่อลิงก์' },
                                { pattern: /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/, message: '3–40 ตัว ขึ้นต้นและลงท้ายด้วยตัวอักษรหรือตัวเลข' },
                            ]}
                            extra={slug ? `ผู้เช่าเข้าระบบที่ ${window.location.origin}/auth/login?h=${slug}` : 'เช่น baansuk'}
                        >
                            <Input placeholder="baansuk" />
                        </Form.Item>

                        <div className="su-sec">ผู้ติดต่อ</div>
                        <div className="su-grid">
                            <Form.Item name="name" label="ชื่อ-นามสกุล" rules={[{ required: true, message: 'กรุณากรอกชื่อ' }]}>
                                <Input />
                            </Form.Item>
                            <Form.Item name="phone" label="เบอร์โทร" rules={[{ required: true, message: 'กรุณากรอกเบอร์โทร' }, { pattern: /^[\d\s+-]{9,15}$/, message: 'เบอร์โทรไม่ถูกต้อง' }]}>
                                <Input inputMode="tel" />
                            </Form.Item>
                        </div>
                        <Form.Item name="email" label="อีเมล (ถ้ามี)" rules={[{ type: 'email', message: 'อีเมลไม่ถูกต้อง' }]}>
                            <Input inputMode="email" />
                        </Form.Item>

                        <div className="su-sec">บัญชีเข้าระบบ (เจ้าของหอ)</div>
                        <Form.Item name="username" label="ชื่อผู้ใช้" rules={[{ required: true, message: 'กรุณาตั้งชื่อผู้ใช้' }, { pattern: /^[a-zA-Z0-9._-]{4,30}$/, message: '4–30 ตัว ใช้ได้ a-z 0-9 . _ -' }]}>
                            <Input autoComplete="username" />
                        </Form.Item>
                        <div className="su-grid">
                            <Form.Item name="password" label="รหัสผ่าน" rules={[{ required: true, message: 'กรุณาตั้งรหัสผ่าน' }, { min: 8, message: 'อย่างน้อย 8 ตัว' }]}>
                                <Input.Password autoComplete="new-password" />
                            </Form.Item>
                            <Form.Item
                                name="confirmPassword" label="ยืนยันรหัสผ่าน" dependencies={['password']}
                                rules={[{ required: true, message: 'กรุณายืนยันรหัสผ่าน' }, ({ getFieldValue }) => ({
                                    validator: (_, v) => (!v || v === getFieldValue('password') ? Promise.resolve() : Promise.reject(new Error('รหัสผ่านไม่ตรงกัน'))),
                                })]}
                            >
                                <Input.Password autoComplete="new-password" />
                            </Form.Item>
                        </div>

                        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
                        <Button type="primary" htmlType="submit" block size="large" loading={loading} style={{ fontWeight: 600 }}>
                            เริ่มทดลองใช้ฟรี
                        </Button>
                        <p style={{ margin: '14px 0 0', textAlign: 'center', fontSize: 14 }}>
                            มีบัญชีแล้ว? <Link to="/auth/login">เข้าสู่ระบบ</Link>
                        </p>
                    </Form>
                </div>
            </div>
        </ConfigProvider>
    );
}
