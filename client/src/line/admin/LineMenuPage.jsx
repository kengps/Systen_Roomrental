import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Empty, Input, InputNumber, Popconfirm, Segmented, Select, Slider, Space, Spin, Steps, Switch, Typography, message } from 'antd';
import { AppstoreOutlined, CopyOutlined, DeleteOutlined, PictureOutlined, PlusOutlined, SendOutlined } from '@ant-design/icons';
import PageHeader from '../../components/common/PageHeader';
import persistMiddleware from '../../service/zustand/middleware/persistMiddleware';
import { errMsg, getLineSettings, getRichMenu, mediaUrl, publishRichMenu, saveLineSettings, saveRichMenuDraft, unpublishRichMenu, uploadMenuImage } from '../api';
import { ICONS, SIZES, drawMenu, loadImages, menuBlob } from './renderMenu';

/**
 * LINE เมนู & LIFF (เจ้าของหอ)
 *  - Rich Menu: จัดแถว/ปุ่มเอง (รวมไม่เกิน 20 ปุ่ม) ดูตัวอย่าง แล้วเผยแพร่ขึ้น LINE OA ของหอ
 *  - ตั้งค่า LIFF: ให้ผู้เช่ากดเมนูแล้วเข้าระบบได้เลย (ไม่ต้องใส่รหัส)
 */
const { Text } = Typography;
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const MAX_AREAS = 20, MAX_PER_ROW = 6, MAX_CHATBAR = 14;

const css = `
.lm { font-family: ${FONT}; padding: clamp(12px, 3vw, 32px); color: #0F172A; }
.lm-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(320px, 440px); gap: 20px; align-items: start; }
.lm-card { background: #fff; border: 1px solid #E6E8F0; border-radius: 16px; padding: 16px; }
.lm-card + .lm-card { margin-top: 14px; }
.lm-sticky { position: sticky; top: 16px; }
.lm-h { font-size: 15px; font-weight: 700; margin: 0 0 10px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.lm-row { border: 1px solid #E6E8F0; border-radius: 14px; padding: 12px; background: #FAFBFD; }
.lm-row + .lm-row { margin-top: 10px; }
.lm-btns { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; margin-top: 10px; }
.lm-btn { border: 1px solid #E6E8F0; border-radius: 12px; padding: 10px; background: #fff; display: flex; flex-direction: column; gap: 8px; }
.lm-btn.sel { border-color: #4F46E5; box-shadow: 0 0 0 3px rgba(79,70,229,.12); }
.lm-colors { display: flex; gap: 8px; align-items: center; font-size: 12px; color: #5B6478; }
.lm-colors input[type=color] { width: 34px; height: 26px; border: 1px solid #E6E8F0; border-radius: 6px; padding: 0; background: none; cursor: pointer; }
.lm-phone { background: #8BA3C7; border-radius: 22px; padding: 10px; }
.lm-phone canvas { width: 100%; height: auto; display: block; border-radius: 10px; cursor: pointer; }
.lm-bar { margin-top: 8px; background: #fff; border-radius: 10px; text-align: center; padding: 8px; font-size: 13px; font-weight: 600; color: #333; }
.lm-tpl { display: flex; flex-wrap: wrap; gap: 8px; }
.lm-count { font-size: 12px; color: #5B6478; }
.lm-img { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #5B6478; }
.lm-img img { width: 44px; height: 32px; object-fit: cover; border-radius: 6px; border: 1px solid #E6E8F0; }
.lm-copy { display: flex; gap: 8px; align-items: center; background: #F4F5F9; border-radius: 10px; padding: 8px 10px; font-family: ui-monospace, monospace; font-size: 12.5px; word-break: break-all; }
@media (max-width: 1100px) { .lm-grid { grid-template-columns: 1fr; } .lm-sticky { position: static; order: -1; } }
`;

const B = (label, icon, action, bg = '#FFFFFF', color = '#0F172A') => ({ label, icon, bg, color, action });
const page = (p) => ({ type: 'page', page: p });
const msg = (text) => ({ type: 'message', text });
// แบบสำเร็จรูปของแต่ละกลุ่ม
const TEMPLATES_BY_AUD = {
    tenant: {
        basic: {
            label: 'พื้นฐาน 6 ปุ่ม',
            design: {
                size: 'full', chatBarText: 'เมนูหอพัก', theme: { bg: '#EEF0FF' },
                rows: [
                    { buttons: [B('ดูบิล / จ่ายเงิน', 'bill', page('bills'), '#4F46E5', '#FFFFFF'), B('ส่งสลิป', 'slip', page('bills')), B('ประวัติการชำระ', 'history', page('history'))] },
                    { buttons: [B('แจ้งซ่อม', 'repair', page('repairs')), B('ประกาศ', 'news', page('announcements')), B('ข้อมูลหอพัก', 'home', page('info'))] },
                ],
            },
        },
        focusPay: {
            label: 'เน้นจ่ายบิล (1 + 3)',
            design: {
                size: 'full', chatBarText: 'เมนูหอพัก', theme: { bg: '#F4F5F9' },
                rows: [
                    { buttons: [B('ดูบิล / จ่ายค่าเช่า', 'card', page('bills'), '#4F46E5', '#FFFFFF')] },
                    { buttons: [B('แจ้งซ่อม', 'repair', page('repairs')), B('ประกาศ', 'news', page('announcements')), B('ติดต่อหอพัก', 'chat', msg('ติดต่อเจ้าของหอ'))] },
                ],
            },
        },
        half: {
            label: 'แบบครึ่ง 3 ปุ่ม',
            design: {
                size: 'half', chatBarText: 'เมนู', theme: { bg: '#EEF0FF' },
                rows: [{ buttons: [B('บิล', 'bill', page('bills'), '#4F46E5', '#FFFFFF'), B('แจ้งซ่อม', 'repair', page('repairs')), B('ประกาศ', 'news', page('announcements'))] }],
            },
        },
    },
    staff: {
        manage: {
            label: 'งานประจำ 6 ปุ่ม',
            design: {
                size: 'full', chatBarText: 'จัดการหอ', theme: { bg: '#0F172A' },
                rows: [
                    { buttons: [B('ตรวจการชำระ', 'card', page('payments'), '#4F46E5', '#FFFFFF'), B('ออกบิล', 'bill', page('billing')), B('จดมิเตอร์', 'info', page('meter'))] },
                    { buttons: [B('แจ้งซ่อม', 'repair', page('repairs')), B('ผู้เช่า', 'chat', page('tenants')), B('ภาพรวม', 'home', page('dashboard'))] },
                ],
            },
        },
        half: {
            label: 'แบบครึ่ง 3 ปุ่ม',
            design: {
                size: 'half', chatBarText: 'จัดการหอ', theme: { bg: '#0F172A' },
                rows: [{ buttons: [B('ตรวจการชำระ', 'card', page('payments'), '#4F46E5', '#FFFFFF'), B('แจ้งซ่อม', 'repair', page('repairs')), B('ภาพรวม', 'home', page('dashboard'))] }],
            },
        },
    },
    guest: {
        welcome: {
            label: 'ต้อนรับ (1 + 2)',
            design: {
                size: 'full', chatBarText: 'เมนู', theme: { bg: '#EEF0FF' },
                rows: [
                    { buttons: [B('เข้าสู่ระบบ / เชื่อมบัญชี', 'star', page('login'), '#4F46E5', '#FFFFFF')] },
                    { buttons: [B('สอบถามห้องว่าง', 'home', msg('สอบถามห้องว่าง')), B('ติดต่อเจ้าของหอ', 'chat', msg('ติดต่อเจ้าของหอ'))] },
                ],
            },
        },
        half: {
            label: 'แบบครึ่ง 2 ปุ่ม',
            design: {
                size: 'half', chatBarText: 'เมนู', theme: { bg: '#EEF0FF' },
                rows: [{ buttons: [B('เข้าสู่ระบบ', 'star', page('login'), '#4F46E5', '#FFFFFF'), B('ติดต่อเจ้าของหอ', 'chat', msg('ติดต่อเจ้าของหอ'))] }],
            },
        },
    },
};
const AUDIENCES = [
    { value: 'tenant', label: 'ผู้เช่า', hint: 'ผู้เช่าที่ผูก LINE แล้วเห็นเมนูนี้' },
    { value: 'staff', label: 'เจ้าของหอ / พนักงาน', hint: 'เจ้าของหอและพนักงานที่ผูก LINE แล้วเห็นเมนูนี้ — ปุ่มเปิดหน้าฝั่งเจ้าของหอ' },
    { value: 'guest', label: 'คนทั่วไป', hint: 'ทุกคนที่เพิ่มเพื่อน OA แต่ยังไม่ผูกบัญชี (เป็นเมนูหลักของ OA) — และกลุ่มที่ยังไม่มีเมนูของตัวเอง' },
];
const clone = (x) => JSON.parse(JSON.stringify(x));

// ปุ่มเลือกรูป → ย่อ + อัปโหลด (/upload) → onDone({ key })
function ImagePicker({ value, onChange, maxSide, label = 'รูปพื้นหลัง' }) {
    const ref = useRef(null);
    const [busy, setBusy] = useState(false);
    const pick = async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { message.error('รองรับ JPG, PNG, WebP'); return; }
        setBusy(true);
        try { onChange(await uploadMenuImage(f, maxSide)); } catch (err) { message.error(errMsg(err)); } finally { setBusy(false); }
    };
    return (
        <div className="lm-img">
            {value?.key && <img src={mediaUrl(value.key)} alt="" crossOrigin="anonymous" />}
            <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
            <Button size="small" icon={<PictureOutlined />} loading={busy} onClick={(e) => { e.stopPropagation(); ref.current?.click(); }}>
                {value?.key ? 'เปลี่ยนรูป' : label}
            </Button>
            {value?.key && <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={(e) => { e.stopPropagation(); onChange(null); }} aria-label="เอารูปออก" />}
        </div>
    );
}
const newButton = (firstPage) => B('ปุ่มใหม่', 'star', firstPage ? page(firstPage) : msg('สวัสดี'));

/* ---------------------------- Rich Menu ---------------------------- */
function RichMenuEditor({ apartmentId, settings, audience }) {
    const qc = useQueryClient();
    const TEMPLATES = TEMPLATES_BY_AUD[audience];
    const { data, isLoading } = useQuery({
        queryKey: ['lineRichMenu', apartmentId, audience],
        queryFn: () => getRichMenu(apartmentId, audience),
        enabled: !!apartmentId,
    });
    const [design, setDesign] = useState(null);
    const [sel, setSel] = useState(null); // `${row}-${i}`
    const [busy, setBusy] = useState('');
    const canvasRef = useRef(null);

    useEffect(() => {
        if (data && !design) setDesign(clone(data.design || Object.values(TEMPLATES)[0].design));
    }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

    // วาดพรีวิวใหม่ทุกครั้งที่แบบเปลี่ยน (รอฟอนต์ไทย และรูปที่ใช้)
    useEffect(() => {
        if (!design || !canvasRef.current) return;
        let alive = true;
        let images = new Map();
        const draw = () => alive && canvasRef.current && drawMenu(canvasRef.current, design, { images, guides: true });
        draw();
        document.fonts?.load(`700 64px 'IBM Plex Sans Thai'`).then(draw).catch(() => {});
        loadImages(design).then((m) => { images = m; draw(); });
        return () => { alive = false; };
    }, [design]);

    const pages = data?.pages || [];
    if (isLoading || !design) return <div style={{ padding: 40, textAlign: 'center' }}><Spin /></div>;

    const spec = SIZES[design.size];
    const total = design.rows.reduce((s, r) => s + r.buttons.length, 0);
    const set = (fn) => setDesign((d) => { const n = clone(d); fn(n); return n; });

    const setRowCount = (r, count) => set((d) => {
        const row = d.rows[r];
        const others = total - row.buttons.length;
        const n = Math.max(1, Math.min(MAX_PER_ROW, count, MAX_AREAS - others));
        while (row.buttons.length < n) row.buttons.push(newButton(pages[0]?.key));
        row.buttons.length = n;
    });
    const firstPage = pages[0]?.key;
    const addRow = () => set((d) => { d.rows.push({ buttons: [newButton(firstPage)] }); });
    const removeRow = (r) => set((d) => { d.rows.splice(r, 1); });
    const setSize = (size) => set((d) => { d.size = size; d.rows = d.rows.slice(0, SIZES[size].maxRows); });
    const upd = (r, i, patch) => set((d) => { Object.assign(d.rows[r].buttons[i], patch); });

    // คลิกบนพรีวิว → เลือกปุ่มนั้นในตัวแก้ไข
    const onPreviewClick = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const r = Math.min(design.rows.length - 1, Math.floor(((e.clientY - rect.top) / rect.height) * design.rows.length));
        const n = design.rows[r].buttons.length;
        const i = Math.min(n - 1, Math.floor(((e.clientX - rect.left) / rect.width) * n));
        setSel(`${r}-${i}`);
        document.getElementById(`lm-b-${r}-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    const saveDraft = async () => {
        setBusy('draft');
        try {
            const r = await saveRichMenuDraft(apartmentId, design, audience);
            setDesign(r.design);
            message.success('บันทึกร่างแล้ว');
            qc.invalidateQueries({ queryKey: ['lineRichMenu', apartmentId] });
        } catch (e) { message.error(errMsg(e)); } finally { setBusy(''); }
    };
    const publish = async () => {
        setBusy('publish');
        try {
            const blob = await menuBlob(design);
            if (!blob) throw new Error('สร้างรูปเมนูไม่สำเร็จ');
            const r = await publishRichMenu(apartmentId, design, blob, audience);
            const who = audience === 'guest' ? '' : ` · ส่งให้ ${r?.applied || 0} คนที่ผูก LINE แล้ว`;
            message.success(r?.usesLiff ? `เผยแพร่เมนูขึ้น LINE แล้ว${who}` : `เผยแพร่แล้ว${who} (ยังไม่ได้ตั้งค่า LIFF: ปุ่มจะเปิดหน้าเว็บ ต้องล็อกอินเอง)`);
            qc.invalidateQueries({ queryKey: ['lineRichMenu', apartmentId] });
        } catch (e) { message.error(errMsg(e)); } finally { setBusy(''); }
    };
    const unpublish = async () => {
        setBusy('unpublish');
        try {
            await unpublishRichMenu(apartmentId, audience);
            message.success('เอาเมนูออกจาก LINE แล้ว');
            qc.invalidateQueries({ queryKey: ['lineRichMenu', apartmentId] });
        } catch (e) { message.error(errMsg(e)); } finally { setBusy(''); }
    };

    const actionField = (b, r, i) => {
        const a = b.action || {};
        if (a.type === 'page') {
            return <Select value={a.page} onChange={(v) => upd(r, i, { action: { type: 'page', page: v } })}
                options={pages.map((p) => ({ value: p.key, label: p.label }))} placeholder="เลือกหน้า" />;
        }
        if (a.type === 'uri') {
            return <Input value={a.uri} placeholder="https://..." onChange={(e) => upd(r, i, { action: { type: 'uri', uri: e.target.value } })} />;
        }
        return <Input value={a.text} maxLength={300} placeholder="ข้อความที่จะส่งเข้าแชท" onChange={(e) => upd(r, i, { action: { type: 'message', text: e.target.value } })} />;
    };

    return (
        <div className="lm-grid">
            <div>
                <div className="lm-card">
                    <div className="lm-h">เริ่มจากแบบสำเร็จรูป</div>
                    <div className="lm-tpl">
                        {Object.entries(TEMPLATES).map(([k, t]) => (
                            <Popconfirm key={k} title="ใช้แบบนี้แทนที่แบบปัจจุบัน?" okText="ใช้แบบนี้" cancelText="ยกเลิก" onConfirm={() => { setDesign(clone(t.design)); setSel(null); }}>
                                <Button icon={<AppstoreOutlined />}>{t.label}</Button>
                            </Popconfirm>
                        ))}
                    </div>
                </div>

                <div className="lm-card">
                    <div className="lm-h">ขนาดและแถบเมนู</div>
                    <Space direction="vertical" style={{ width: '100%' }} size={10}>
                        <Segmented block value={design.size} onChange={setSize}
                            options={[{ value: 'full', label: 'เต็ม (สูง) · สูงสุด 4 แถว' }, { value: 'half', label: 'ครึ่ง (เตี้ย) · สูงสุด 2 แถว' }]} />
                        <Segmented block value={design.mode === 'image' ? 'image' : 'buttons'}
                            onChange={(v) => set((d) => { d.mode = v; })}
                            options={[{ value: 'buttons', label: 'ออกแบบปุ่มในระบบ' }, { value: 'image', label: 'ใช้รูปเมนูทั้งแผ่น' }]} />
                        {design.mode === 'image' && (
                            <Alert type="info" showIcon
                                message={<>อัปโหลดรูปที่ออกแบบเอง (เช่นจาก Canva) ขนาด <b>{spec.width}×{spec.height}px</b></>}
                                description={<>
                                    <div style={{ marginBottom: 8 }}>จุดกดแบ่งตามแถวและจำนวนปุ่มด้านล่าง — ดูเส้นประในตัวอย่างว่าตรงกับรูปไหม</div>
                                    <ImagePicker value={design.bgImage} maxSide={2500} label="อัปโหลดรูปเมนู" onChange={(img) => set((d) => { d.bgImage = img; })} />
                                </>} />
                        )}
                        <Input addonBefore="ข้อความแถบเมนู" value={design.chatBarText} maxLength={MAX_CHATBAR} showCount
                            onChange={(e) => set((d) => { d.chatBarText = e.target.value; })} />
                        <div className="lm-colors">สีพื้นหลังเมนู
                            <input type="color" value={design.theme?.bg || '#F4F5F9'} onChange={(e) => set((d) => { d.theme = { ...(d.theme || {}), bg: e.target.value }; })} />
                        </div>
                    </Space>
                </div>

                <div className="lm-card">
                    <div className="lm-h">
                        <span>แถวและปุ่ม</span>
                        <span className="lm-count">ใช้ไป {total}/{MAX_AREAS} ปุ่ม · {design.rows.length}/{spec.maxRows} แถว</span>
                    </div>
                    {design.rows.map((row, r) => (
                        <div className="lm-row" key={r}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                <b>แถวที่ {r + 1}</b>
                                <Space>
                                    <span className="lm-count">จำนวนปุ่ม</span>
                                    <InputNumber min={1} max={MAX_PER_ROW} value={row.buttons.length} onChange={(v) => setRowCount(r, Number(v) || 1)} style={{ width: 70 }} />
                                    <Button danger icon={<DeleteOutlined />} disabled={design.rows.length <= 1} onClick={() => removeRow(r)} aria-label={`ลบแถวที่ ${r + 1}`} />
                                </Space>
                            </div>
                            <div className="lm-btns">
                                {row.buttons.map((b, i) => (
                                    <div key={i} id={`lm-b-${r}-${i}`} className={`lm-btn${sel === `${r}-${i}` ? ' sel' : ''}`} onClick={() => setSel(`${r}-${i}`)}>
                                        <Input value={b.label} maxLength={30} placeholder="ชื่อปุ่ม" onChange={(e) => upd(r, i, { label: e.target.value })} />
                                        {design.mode !== 'image' && (<>
                                            <Select value={b.icon || ''} onChange={(v) => upd(r, i, { icon: v || null })}
                                                options={[{ value: '', label: 'ไม่มีไอคอน' }, ...Object.entries(ICONS).map(([k, v]) => ({ value: k, label: v.label }))]} />
                                            <div className="lm-colors">
                                                พื้น <input type="color" value={b.bg || '#FFFFFF'} onChange={(e) => upd(r, i, { bg: e.target.value })} />
                                                ตัวอักษร <input type="color" value={b.color || '#0F172A'} onChange={(e) => upd(r, i, { color: e.target.value })} />
                                            </div>
                                            <ImagePicker value={b.image}
                                                onChange={(img) => upd(r, i, img
                                                    // ใส่รูปครั้งแรก: ตัวอักษรขาว + เงาทับให้อ่านออก
                                                    ? { image: img, ...(b.image ? {} : { color: '#FFFFFF', overlay: 0.35 }) }
                                                    : { image: null })} />
                                            {b.image?.key && (
                                                <>
                                                    <div className="lm-colors" style={{ alignItems: 'center' }}>
                                                        <span style={{ whiteSpace: 'nowrap' }}>เงาทับรูป</span>
                                                        <Slider style={{ flex: 1, margin: '0 6px' }} min={0} max={0.8} step={0.05}
                                                            value={b.overlay ?? 0} onChange={(v) => upd(r, i, { overlay: v })} />
                                                    </div>
                                                    <div className="lm-colors">
                                                        <Switch size="small" checked={b.showText !== false} onChange={(v) => upd(r, i, { showText: v })} />
                                                        แสดงไอคอนและชื่อบนรูป
                                                    </div>
                                                </>
                                            )}
                                        </>)}
                                        <Select value={b.action?.type || 'page'}
                                            onChange={(t) => upd(r, i, { action: t === 'page' ? { type: 'page', page: firstPage } : t === 'uri' ? { type: 'uri', uri: '' } : { type: 'message', text: '' } })}
                                            options={[{ value: 'page', label: 'เปิดหน้าในระบบ' }, { value: 'uri', label: 'เปิดลิงก์' }, { value: 'message', label: 'ส่งข้อความเข้าแชท' }]} />
                                        {actionField(b, r, i)}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                    <Button type="dashed" block icon={<PlusOutlined />} style={{ marginTop: 10 }}
                        disabled={design.rows.length >= spec.maxRows || total >= MAX_AREAS} onClick={addRow}>
                        เพิ่มแถว
                    </Button>
                </div>
            </div>

            <div className="lm-sticky">
                <div className="lm-card">
                    <div className="lm-h">
                        <span>ตัวอย่างในแชท LINE</span>
                        <span className="lm-count">
                            {data?.published ? 'เผยแพร่แล้ว' : 'ยังไม่เผยแพร่'}
                            {audience !== 'guest' && data?.linkedUsers != null && ` · ผูก LINE แล้ว ${data.linkedUsers} คน`}
                        </span>
                    </div>
                    <div className="lm-phone">
                        <canvas ref={canvasRef} onClick={onPreviewClick} aria-label="ตัวอย่าง Rich Menu (กดปุ่มเพื่อแก้ไข)" />
                        <div className="lm-bar">{design.chatBarText || 'เมนู'} ▾</div>
                    </div>
                    <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>กดที่ปุ่มในตัวอย่างเพื่อไปแก้ไขปุ่มนั้น · LINE แสดง Rich Menu เฉพาะบนมือถือ</Text>
                    {!settings?.oaConnected && <Alert style={{ marginTop: 10 }} type="warning" showIcon message="ยังไม่ได้เชื่อม LINE OA ของหอ" description="เชื่อมที่เมนู แจ้งเตือน → ตั้งค่าแจ้งเตือน ก่อนเผยแพร่" />}
                    {settings?.oaConnected && !settings?.liffId && <Alert style={{ marginTop: 10 }} type="info" showIcon message="ยังไม่ได้ตั้งค่า LIFF" description="เผยแพร่ได้ แต่ปุ่มจะเปิดหน้าเว็บและผู้เช่าต้องล็อกอินเอง — ตั้งค่าที่แท็บ “ตั้งค่า LIFF”" />}
                    <Space direction="vertical" style={{ width: '100%', marginTop: 12 }}>
                        <Button type="primary" block icon={<SendOutlined />} loading={busy === 'publish'} disabled={!settings?.oaConnected || !!busy} onClick={publish}>
                            เผยแพร่ขึ้น LINE
                        </Button>
                        <Button block loading={busy === 'draft'} disabled={!!busy} onClick={saveDraft}>บันทึกร่าง</Button>
                        {data?.published && (
                            <Popconfirm title="เอาเมนูออกจาก LINE?" description="ผู้เช่าจะไม่เห็นเมนูนี้ในแชท (ร่างยังอยู่)" okText="เอาออก" cancelText="ยกเลิก" onConfirm={unpublish}>
                                <Button block danger loading={busy === 'unpublish'} disabled={!!busy}>เอาเมนูออกจาก LINE</Button>
                            </Popconfirm>
                        )}
                        {data?.published && <Text type="secondary" style={{ fontSize: 12 }}>เผยแพร่ล่าสุด {new Date(data.published.at).toLocaleString('th-TH')}</Text>}
                    </Space>
                </div>
            </div>
        </div>
    );
}

/* ---------------------------- ตั้งค่า LIFF ---------------------------- */
const Copy = ({ value }) => (
    <div className="lm-copy">
        <span style={{ flex: 1 }}>{value}</span>
        <Button size="small" icon={<CopyOutlined />} onClick={() => navigator.clipboard?.writeText(value).then(() => message.success('คัดลอกแล้ว'))} aria-label="คัดลอก" />
    </div>
);

const LIFF_SIZES = [
    { value: 'full', label: 'เต็มจอ', hint: 'แนะนำ — เหมาะกับหน้าบิล จ่ายเงิน ส่งสลิป' },
    { value: 'tall', label: 'สูง 80%', hint: 'ยังเห็นแชทด้านบนเล็กน้อย' },
    { value: 'compact', label: 'ครึ่งจอ', hint: 'แคบ ต้องเลื่อนเยอะ ไม่แนะนำสำหรับหน้าบิล' },
];

function LiffSettings({ apartmentId, settings, refetch }) {
    const [form, setForm] = useState({ loginChannelId: '', loginChannelSecret: '', liffId: '', liffSize: 'full' });
    const [manual, setManual] = useState(false); // สร้าง LIFF เองใน Console (ไม่ใส่ secret)
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        if (!settings) return;
        setForm({ loginChannelId: settings.loginChannelId || '', loginChannelSecret: '', liffId: settings.liffId || '', liffSize: settings.liffSize || 'full' });
        setManual(!!settings.liffId && !settings.hasSecret);
    }, [settings]);
    if (!settings) return <div style={{ padding: 40, textAlign: 'center' }}><Spin /></div>;

    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: (e?.target ? e.target.value : e).trim?.() ?? e }));
    const canSave = form.loginChannelId && (manual ? form.liffId : (form.loginChannelSecret || settings.hasSecret));
    const save = async () => {
        setSaving(true);
        try {
            const body = { apartmentId, loginChannelId: form.loginChannelId, liffSize: form.liffSize };
            if (manual) body.liffId = form.liffId;
            else if (form.loginChannelSecret) body.loginChannelSecret = form.loginChannelSecret;
            await saveLineSettings(body);
            message.success(manual ? 'บันทึกการตั้งค่า LIFF แล้ว' : 'ตั้งค่า LIFF บน LINE ให้แล้ว');
            refetch();
        } catch (e) { message.error(errMsg(e)); } finally { setSaving(false); }
    };

    const autoSteps = [
        { title: 'เปิด LINE Developers Console', description: <>เข้า <a href="https://developers.line.biz/console/" target="_blank" rel="noreferrer">developers.line.biz/console</a> แล้วเลือก <b>Provider เดียวกับ LINE OA ของหอ</b> ({settings.oaName || 'OA ที่เชื่อมไว้'}) — ถ้าคนละ Provider ระบบจะจำผู้เช่าไม่ได้</> },
        { title: 'สร้าง LINE Login channel', description: <>กด Create a new channel → <b>LINE Login</b> → App types เลือก <b>Web app</b></> },
        { title: 'คัดลอก Channel ID และ Channel secret', description: <>อยู่ในแท็บ <b>Basic settings</b> นำมาใส่ด้านขวา แล้วกดบันทึก — ระบบจะสร้าง LIFF app ให้เอง (endpoint, ขนาด, สิทธิ์ที่ต้องใช้ และชวนเพิ่มเพื่อน OA)</> },
        { title: 'กด Publish ให้ channel', description: <>ที่หัวหน้า channel เปลี่ยนสถานะจาก <b>Developing</b> เป็น <b>Published</b> — ถ้ายังไม่ Publish จะมีแค่ผู้ดูแลที่ล็อกอินได้</> },
    ];
    const manualSteps = [
        autoSteps[0], autoSteps[1],
        { title: 'เพิ่ม LIFF app เอง', description: <>แท็บ <b>LIFF</b> → Add → Size ตามต้องการ · Scopes: ติ๊ก <b>openid</b> และ <b>profile</b> · Bot link feature: <b>On (Aggressive)</b> · Endpoint URL ใส่ค่านี้:<div style={{ marginTop: 6 }}><Copy value={settings.endpointUrl} /></div></> },
        { title: 'คัดลอก Channel ID และ LIFF ID มาใส่ด้านขวา', description: <>Channel ID อยู่ในแท็บ Basic settings · LIFF ID อยู่ในแท็บ LIFF (รูปแบบ 1234567890-AbCdEfGh) — ขนาดหน้าจอแก้ได้ที่ Console</> },
        autoSteps[3],
    ];

    return (
        <div className="lm-grid">
            <div className="lm-card">
                <div className="lm-h">วิธีตั้งค่า (ทำครั้งเดียว)</div>
                <Steps direction="vertical" size="small" current={-1} items={manual ? manualSteps : autoSteps} />
            </div>
            <div className="lm-sticky">
                <div className="lm-card">
                    <div className="lm-h">ค่าของหอนี้</div>
                    {!settings.oaConnected && <Alert style={{ marginBottom: 10 }} type="warning" showIcon message="ยังไม่ได้เชื่อม LINE OA ของหอ" description="เชื่อม OA ที่เมนู แจ้งเตือน → ตั้งค่าแจ้งเตือน ก่อน" />}
                    <Space direction="vertical" style={{ width: '100%' }} size={10}>
                        <Segmented block value={manual ? 'manual' : 'auto'} onChange={(v) => setManual(v === 'manual')}
                            options={[{ value: 'auto', label: 'ให้ระบบตั้งค่าให้' }, { value: 'manual', label: 'ตั้งค่าเองใน Console' }]} />
                        <Input addonBefore="Channel ID" value={form.loginChannelId} inputMode="numeric" placeholder="1234567890" onChange={set('loginChannelId')} />
                        {manual ? (
                            <Input addonBefore="LIFF ID" value={form.liffId} placeholder="1234567890-AbCdEfGh" onChange={set('liffId')} />
                        ) : (
                            <>
                                <Input.Password addonBefore="Channel secret" value={form.loginChannelSecret} onChange={set('loginChannelSecret')}
                                    placeholder={settings.hasSecret ? `ใช้ค่าเดิม (${settings.secretHint})` : 'ตัวอักษร 32 ตัว'} autoComplete="off" />
                                <div>
                                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>ขนาดหน้าจอเมื่อเปิดใน LINE</div>
                                    <Segmented block value={form.liffSize} onChange={(v) => setForm((f) => ({ ...f, liffSize: v }))}
                                        options={LIFF_SIZES.map((o) => ({ value: o.value, label: o.label }))} />
                                    <Text type="secondary" style={{ fontSize: 12 }}>{LIFF_SIZES.find((o) => o.value === form.liffSize)?.hint}</Text>
                                </div>
                            </>
                        )}
                        <Button type="primary" block loading={saving} onClick={save} disabled={!canSave}>
                            {manual ? 'บันทึก' : 'บันทึกและตั้งค่าบน LINE'}
                        </Button>
                        {settings.liffUrl && (
                            <>
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                    LIFF ID: {settings.liffId}{settings.hasSecret ? ` · ขนาด: ${LIFF_SIZES.find((o) => o.value === settings.liffSize)?.label}` : ''} — ลิงก์ทดสอบ (เปิดในมือถือ)
                                </Text>
                                <Copy value={settings.liffUrl} />
                            </>
                        )}
                    </Space>
                </div>
            </div>
        </div>
    );
}

export default function LineMenuPage() {
    const { currentApartmentId } = persistMiddleware();
    const [tab, setTab] = useState('menu');
    const { data: settings, refetch } = useQuery({
        queryKey: ['lineSettings', currentApartmentId],
        queryFn: () => getLineSettings(currentApartmentId),
        enabled: !!currentApartmentId,
    });
    const tabs = useMemo(() => [{ value: 'menu', label: 'Rich Menu' }, { value: 'liff', label: 'ตั้งค่า LIFF (เข้าระบบผ่าน LINE)' }], []);
    const [audience, setAudience] = useState('tenant');

    return (
        <div className="lm">
            <style>{css}</style>
            <PageHeader icon={<AppstoreOutlined />} title="เมนู LINE" subtitle="ปุ่มลัดในแชท LINE OA ของหอ — ผู้เช่ากดแล้วเข้าหน้าบิล แจ้งซ่อม ฯลฯ ได้ทันที" />
            {!currentApartmentId ? <Empty description="กรุณาเลือกหอพักก่อน" /> : (
                <>
                    <div style={{ marginBottom: 16 }}><Segmented value={tab} onChange={setTab} options={tabs} /></div>
                    {tab === 'menu' && (
                        <div className="lm-card" style={{ marginBottom: 14 }}>
                            <div className="lm-h">เมนูสำหรับ</div>
                            <Segmented block value={audience} onChange={setAudience} options={AUDIENCES.map((a) => ({ value: a.value, label: a.label }))} />
                            <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 6 }}>{AUDIENCES.find((a) => a.value === audience)?.hint}</Text>
                        </div>
                    )}
                    {tab === 'menu'
                        ? <RichMenuEditor key={audience} audience={audience} apartmentId={currentApartmentId} settings={settings} />
                        : <LiffSettings apartmentId={currentApartmentId} settings={settings} refetch={refetch} />}
                </>
            )}
        </div>
    );
}
