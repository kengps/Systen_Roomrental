import { EyeInvisibleOutlined, EyeOutlined, HomeOutlined, LockOutlined, UserOutlined, WarningOutlined } from '@ant-design/icons';
import { Button, ConfigProvider } from 'antd';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';

/* ------------------------------------------------------------------ */
/* Design tokens (ตาม STYLE_GUIDE.md)                                  */
/* ------------------------------------------------------------------ */
const C = {
    ink: '#0F172A', raised: '#1E2A4A', page: '#F4F5F9', line: '#E6E8F0', muted: '#5B6478', muted2: '#A5B0C6',
    sunken: '#F7F8FC', primary: '#4F46E5', softLine: '#C7CCF5', badBg: '#FFE4E9', badFg: '#9F1239',
};
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const theme = { token: { colorPrimary: C.primary, borderRadius: 12, fontFamily: FONT, controlHeight: 48 } };

const css = `
.lg-root { min-height: 100vh; min-height: 100dvh; display: flex; font-family: ${FONT}; color: ${C.ink}; background: ${C.page}; }
.lg-photo { flex: 1 1 50%; background-size: cover; background-position: center; background-color: ${C.ink}; position: relative; }
.lg-photo::after { content: ''; position: absolute; inset: 0; background: rgba(15,23,42,.35); }
.lg-side { flex: 1 1 50%; display: flex; align-items: center; justify-content: center; padding: 24px; }
.lg-card { width: 100%; max-width: 420px; display: flex; flex-direction: column; gap: 20px; }
.lg-brand { display: flex; align-items: center; gap: 12px; }
.lg-mark { width: 52px; height: 52px; border-radius: 14px; background: ${C.primary}; color: #fff; font-size: 24px;
  display: flex; align-items: center; justify-content: center; flex: none; }
.lg-form { background: #fff; border: 1px solid ${C.line}; border-radius: 20px; padding: 28px 24px; display: flex; flex-direction: column; gap: 18px; }
.lg-field { display: flex; flex-direction: column; gap: 8px; }
.lg-label { font-size: 14px; font-weight: 600; }
.lg-input-wrap { position: relative; display: flex; align-items: center; }
.lg-input-wrap > .anticon { position: absolute; left: 14px; color: ${C.muted}; font-size: 16px; pointer-events: none; }
.lg-input { width: 100%; height: 48px; box-sizing: border-box; border: 1px solid ${C.line}; border-radius: 12px; background: ${C.sunken};
  padding: 0 14px 0 42px; font: inherit; font-size: 16px; color: ${C.ink}; outline: none; transition: border-color .15s, box-shadow .15s; }
.lg-input:focus { border-color: ${C.primary}; box-shadow: 0 0 0 3px ${C.softLine}; background: #fff; }
.lg-input[aria-invalid="true"] { border-color: #BE123C; }
.lg-eye { position: absolute; right: 2px; width: 44px; height: 44px; border: 0; background: transparent; border-radius: 10px;
  color: ${C.muted}; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 18px; }
.lg-eye:focus-visible { outline: 3px solid ${C.softLine}; }
.lg-err { font-size: 13px; color: #BE123C; }
.lg-alert { display: flex; gap: 10px; align-items: flex-start; background: ${C.badBg}; color: ${C.badFg}; border-radius: 12px; padding: 12px 14px; font-size: 14px; line-height: 1.5; }
/* มือถือ: ไม่มีรูปด้านซ้าย การ์ดอยู่กลางจอทั้งแนวตั้งและแนวนอน */
@media (max-width: 767px) { .lg-photo { display: none; } .lg-side { align-items: center; padding: 24px 16px; } }
`;

/**
 * props เดิม: register, errors, handleSubmit, onSubmit, loadings, imgBg (react-hook-form)
 * prop ใหม่: errorMessage — ข้อความผิดพลาดจาก server (เช่น รหัสผ่านไม่ถูกต้อง)
 */
const LoginForm = ({ register, errors, handleSubmit, onSubmit, loadings, imgBg, errorMessage }) => {
    const [showPassword, setShowPassword] = useState(false);

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>
            <div className="lg-root">
                <div className="lg-photo" style={{ backgroundImage: imgBg ? `url(${imgBg})` : undefined }} aria-hidden="true" />

                <div className="lg-side">
                    <div className="lg-card">
                        <div className="lg-brand">
                            <span className="lg-mark" aria-hidden="true"><HomeOutlined /></span>
                            <div>
                                <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, lineHeight: 1.3 }}>ยินดีต้อนรับกลับ</h1>
                                <p style={{ margin: '2px 0 0', fontSize: 14, color: C.muted }}>เข้าสู่ระบบห้องเช่าเพื่อจัดการบิลและการชำระเงิน</p>
                            </div>
                        </div>

                        <form className="lg-form" onSubmit={handleSubmit(onSubmit)} noValidate>
                            <div className="lg-field">
                                <label className="lg-label" htmlFor="lg-username">ชื่อผู้ใช้</label>
                                <div className="lg-input-wrap">
                                    <UserOutlined aria-hidden="true" />
                                    <input
                                        id="lg-username"
                                        className="lg-input"
                                        autoComplete="username"
                                        autoCapitalize="none"
                                        aria-invalid={!!errors.username}
                                        aria-describedby={errors.username ? 'lg-username-err' : undefined}
                                        {...register('username', {
                                            required: 'กรุณากรอกชื่อผู้ใช้',
                                            minLength: { value: 3, message: 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร' },
                                        })}
                                    />
                                </div>
                                {errors.username && <span id="lg-username-err" className="lg-err">{errors.username.message}</span>}
                            </div>

                            <div className="lg-field">
                                <label className="lg-label" htmlFor="lg-password">รหัสผ่าน</label>
                                <div className="lg-input-wrap">
                                    <LockOutlined aria-hidden="true" />
                                    <input
                                        id="lg-password"
                                        className="lg-input"
                                        style={{ paddingRight: 52 }}
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="current-password"
                                        aria-invalid={!!errors.password}
                                        aria-describedby={errors.password ? 'lg-password-err' : undefined}
                                        {...register('password', {
                                            required: 'กรุณากรอกรหัสผ่าน',
                                            minLength: { value: 6, message: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' },
                                        })}
                                    />
                                    <button
                                        type="button"
                                        className="lg-eye"
                                        aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                                        aria-pressed={showPassword}
                                        onClick={() => setShowPassword((s) => !s)}
                                    >
                                        {showPassword ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                                    </button>
                                </div>
                                {errors.password && <span id="lg-password-err" className="lg-err">{errors.password.message}</span>}
                            </div>

                            {errorMessage && (
                                <div className="lg-alert" role="alert">
                                    <WarningOutlined style={{ marginTop: 3 }} aria-hidden="true" />
                                    <span>{errorMessage}</span>
                                </div>
                            )}

                            <Button type="primary" htmlType="submit" size="large" block loading={loadings} style={{ fontWeight: 600 }}>
                                เข้าสู่ระบบ
                            </Button>
                            <p style={{ margin: 0, fontSize: 13, color: C.muted, textAlign: 'center' }}>
                                ลืมรหัสผ่าน? แจ้งผู้ดูแลหอพักให้รีเซ็ตให้
                            </p>
                            <p style={{ margin: 0, fontSize: 14, textAlign: 'center' }}>
                                เจ้าของหอยังไม่มีบัญชี?{' '}
                                <Link to="/signup" style={{ color: '#4F46E5', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}>
                                    ทดลองใช้ฟรี 30 วัน
                                </Link>
                            </p>
                        </form>
                    </div>
                </div>
            </div>
        </ConfigProvider>
    );
};

export default LoginForm;
