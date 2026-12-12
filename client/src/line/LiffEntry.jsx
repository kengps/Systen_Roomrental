import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, Form, Input } from 'antd';
import { liffConfig, liffLink, liffLogin, errMsg } from './api';
import { logged } from '../service/api/login_register';
import persistMiddleware from '../service/zustand/middleware/persistMiddleware';

/**
 * หน้าเข้าระบบผ่าน LINE (LIFF) — /liff/:apartmentId?to=bills
 * ปุ่มใน Rich Menu เปิดหน้านี้ → ยืนยันตัวตนกับ LINE → เข้าระบบอัตโนมัติ → ไปหน้าที่ปุ่มกำหนด
 * ครั้งแรก: ล็อกอินด้วยชื่อผู้ใช้/รหัสผ่านหนึ่งครั้ง เพื่อผูกบัญชี LINE
 */
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const css = `
.lf { min-height: 100vh; background: #F4F5F9; display: flex; align-items: center; justify-content: center; padding: 20px; font-family: ${FONT}; color: #0F172A; }
.lf-card { width: 100%; max-width: 420px; background: #fff; border: 1px solid #E6E8F0; border-radius: 20px; padding: 24px; box-shadow: 0 20px 50px -20px rgba(15,23,42,.18); }
.lf-h { margin: 0 0 6px; font-size: 20px; font-weight: 700; }
.lf-p { margin: 0 0 16px; color: #5B6478; font-size: 14px; line-height: 1.6; }
.lf-line { display: inline-flex; align-items: center; gap: 8px; padding: 6px 12px; border-radius: 99px; background: #E9F9EF; color: #06A54B; font-weight: 600; font-size: 13px; margin-bottom: 14px; }
.lf-line img { width: 22px; height: 22px; border-radius: 50%; }
.lf-spin { width: 44px; height: 44px; border-radius: 50%; border: 3px solid #EEF0FF; border-top-color: #06C755; animation: lf-r .9s linear infinite; margin: 0 auto 14px; }
@keyframes lf-r { to { transform: rotate(360deg); } }
`;

const loadSdk = (src) => new Promise((resolve, reject) => {
    if (window.liff) return resolve(window.liff);
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve(window.liff);
    s.onerror = () => reject(new Error('โหลด LINE LIFF ไม่สำเร็จ'));
    document.head.appendChild(s);
});

export default function LiffEntry() {
    const { apartmentId } = useParams();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const { applyLogin } = persistMiddleware();
    const [stage, setStage] = useState('loading'); // loading | link | error
    const [error, setError] = useState('');
    const [ctx, setCtx] = useState(null); // { pages, idToken, lineName, picture }
    const [busy, setBusy] = useState(false);

    // ผู้เช่า → หน้าผู้เช่า · เจ้าของหอ/พนักงาน → หน้าที่ตรงกันฝั่งเจ้าของหอ
    const goTo = (cfg, session) => {
        const to = params.get('to');
        const isTenant = String(session?.userPayLoad?.user?.role || '').trim() === 'User';
        const map = isTenant ? cfg?.pages : cfg?.adminPages;
        navigate((map && map[to]) || (isTenant ? '/member/homepage' : '/admin/dashboard'), { replace: true });
    };

    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const cfg = await liffConfig(apartmentId);
                const liff = await loadSdk(cfg.sdk);
                await liff.init({ liffId: cfg.liffId });
                if (!liff.isLoggedIn()) { liff.login({ redirectUri: window.location.href }); return; }
                const idToken = liff.getIDToken();
                if (!idToken) throw new Error('ไม่ได้รับข้อมูลตัวตนจาก LINE (ตรวจว่า LIFF เปิด scope openid)');
                const r = await liffLogin(apartmentId, idToken);
                if (!alive) return;
                if (r?.linked) { applyLogin(r); goTo(cfg, r); return; }
                setCtx({ cfg, idToken, lineName: r?.lineName, picture: r?.picture });
                setStage('link');
            } catch (e) {
                if (!alive) return;
                setError(errMsg(e));
                setStage('error');
            }
        })();
        return () => { alive = false; };
    }, [apartmentId]); // eslint-disable-line react-hooks/exhaustive-deps

    const onLink = async (v) => {
        setBusy(true);
        setError('');
        // ขั้นที่ 1: ตรวจชื่อผู้ใช้/รหัสผ่าน (แยกข้อความ error จากขั้นผูกบัญชี — เดิมรวมกันจนขึ้น "รหัสไม่ถูกต้อง" ทั้งที่รหัสถูก)
        let res;
        try {
            res = (await logged({ username: v.username.trim(), password: v.password })).data;
        } catch (e) {
            const st = e?.response?.status;
            setError(st === 400 || st === 401 ? 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'
                : st === 403 ? 'บัญชีนี้ถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลหอพัก'
                : errMsg(e));
            setBusy(false);
            return;
        }
        // ขั้นที่ 2: ผูก LINE กับบัญชีนี้ (ผู้เช่าของหอนี้ หรือเจ้าของหอ/พนักงานที่ดูแลหอนี้)
        try {
            await liffLink(apartmentId, ctx.idToken, res.token);
            applyLogin(res);
            goTo(ctx.cfg, res);
        } catch (e) {
            setError(errMsg(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="lf">
            <style>{css}</style>
            <div className="lf-card">
                {stage === 'loading' && (
                    <div style={{ textAlign: 'center' }}>
                        <div className="lf-spin" />
                        <div style={{ fontWeight: 600 }}>กำลังเข้าสู่ระบบด้วย LINE…</div>
                    </div>
                )}
                {stage === 'error' && (
                    <>
                        <h1 className="lf-h">เข้าสู่ระบบไม่สำเร็จ</h1>
                        <p className="lf-p">{error}</p>
                        <Button type="primary" block onClick={() => window.location.reload()}>ลองใหม่</Button>
                        <Button type="link" block onClick={() => navigate('/auth/login')}>เข้าสู่ระบบด้วยชื่อผู้ใช้</Button>
                    </>
                )}
                {stage === 'link' && (
                    <>
                        <div className="lf-line">
                            {ctx?.picture && <img src={ctx.picture} alt="" />}
                            LINE: {ctx?.lineName || 'บัญชีของคุณ'}
                        </div>
                        <h1 className="lf-h">เชื่อมบัญชีครั้งแรก</h1>
                        <p className="lf-p">
                            ใส่ชื่อผู้ใช้และรหัสผ่าน <b>ครั้งเดียว</b> (ผู้เช่า หรือเจ้าของหอ/พนักงานของหอนี้) — ครั้งต่อไปกดเมนูใน LINE แล้วเข้าได้เลย ไม่ต้องใส่รหัสอีก
                        </p>
                        <Form layout="vertical" onFinish={onLink} requiredMark={false}>
                            <Form.Item name="username" label="ชื่อผู้ใช้" rules={[{ required: true, message: 'กรุณากรอกชื่อผู้ใช้' }]}>
                                <Input size="large" autoComplete="username" />
                            </Form.Item>
                            <Form.Item name="password" label="รหัสผ่าน" rules={[{ required: true, message: 'กรุณากรอกรหัสผ่าน' }]}>
                                <Input.Password size="large" autoComplete="current-password" />
                            </Form.Item>
                            {error && <p className="lf-p" style={{ color: '#BE123C', marginTop: -6 }}>{error}</p>}
                            <Button type="primary" htmlType="submit" size="large" block loading={busy}
                                style={{ background: '#06C755', borderColor: '#06C755', fontWeight: 600 }}>
                                เชื่อมบัญชีและเข้าสู่ระบบ
                            </Button>
                        </Form>
                    </>
                )}
            </div>
        </div>
    );
}
