import {MinusCircleOutlined, PlusOutlined, HomeOutlined, PhoneOutlined, EnvironmentOutlined, FileTextOutlined, SafetyCertificateOutlined, ProfileOutlined} from '@ant-design/icons';
import {zodResolver} from '@hookform/resolvers/zod';
import {Button, ConfigProvider, Form, Input, Select, Typography, Segmented} from 'antd';
import React, {useEffect, useRef, useState} from 'react';
import {toast} from 'react-toastify';
import {Link} from 'react-router-dom';
import {Controller, useFieldArray, useForm} from 'react-hook-form';
import {z} from 'zod';

import addressData from '../../../../address.json';
import {addressApartmant} from '../../../service/api/apartment';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import NumericInputControllerPage from '../components/ui/NumericInputControllerPage';

const {Option} = Select;
const {Text} = Typography;

/* ------------------------------------------------------------------ */
/* Design tokens (ชุดเดียวกับ ListRoom / BillingForm / AppSidebar)      */
/* ------------------------------------------------------------------ */
const C = {
    ink: '#0F172A',
    muted: '#5B6478',
    line: '#E6E8F0',
    page: '#F4F5F9',
    card: '#FFFFFF',
    primary: '#4F46E5',
    primaryDeep: '#4338CA',
    primarySoft: '#EEF0FF',
    sunken: '#F7F8FC',
};

// วิธีตรวจสลิป ให้เจ้าของหอเลือกเอง
const SLIP_MODES = [
    {
        key: 'auto',
        value: true,
        title: 'ตรวจอัตโนมัติ',
        badge: 'แนะนำ',
        desc: 'ระบบเช็คสลิปกับธนาคารทันทีที่ผู้เช่าส่ง: บัญชีผู้รับ ยอดเงิน วันที่โอน และสลิปซ้ำ ถ้าถูกต้องทั้งหมดบิลจะเป็น "ชำระแล้ว" ทันที ถ้ามีจุดไหนไม่ตรงหรือเช็คไม่ได้ จะส่งให้คุณตรวจพร้อมบอกเหตุผล',
        pros: ['ผู้เช่ารู้ผลทันที ไม่ต้องรอ', 'จับสลิปปลอม/แต่งรูป และสลิปที่ใช้ซ้ำได้', 'คุณตรวจเองเฉพาะรายการที่มีปัญหา'],
        cons: ['ต้องสมัคร SlipOK และมีค่าบริการตามจำนวนสลิป'],
    },
    {
        key: 'manual',
        value: false,
        title: 'เจ้าของหอตรวจเอง',
        badge: null,
        desc: 'ทุกสลิปเข้าคิว "ตรวจการชำระเงิน" ให้คุณดูและกดยืนยันเองทีละรายการ',
        pros: ['ควบคุมเองทุกรายการ', 'ไม่มีค่าบริการตรวจสลิป'],
        cons: ['ผู้เช่าต้องรอจนกว่าคุณจะตรวจ', 'สลิปที่ถูกแต่งรูปดูด้วยตาได้ยาก', 'ช่วงต้นเดือนสลิปเข้าพร้อมกันจำนวนมาก'],
    },
];

const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const fmtBaht = (n) => (Number(n) || 0).toLocaleString('th-TH', {maximumFractionDigits: 2});

// อธิบายเงื่อนไขค่าปรับ + ตัวอย่างจากค่าที่กรอก และบอกว่าแก้แล้วมีผลเมื่อไร
const BillingPolicyNote = ({current = {}, saved = {}}) => {
    const due = Math.min(31, Math.max(1, Math.round(Number(current.paymentDueDate) || 5)));
    const perDay = Math.max(0, Number(current.lateFeePerDay) || 0);
    const cap = Math.max(0, Number(current.maxLateFee) || 0);
    const now = new Date();
    const billMonth = now.getMonth();                 // บิลของเดือนนี้
    const dueMonth = (billMonth + 1) % 12;            // ครบกำหนดเดือนถัดไป
    const daysInDueMonth = new Date(now.getFullYear() + (billMonth === 11 ? 1 : 0), dueMonth + 1, 0).getDate();
    const dueDay = Math.min(due, daysInDueMonth);
    const late3 = cap > 0 ? Math.min(cap, perDay * 3) : perDay * 3;
    const changed = ['paymentDueDate', 'lateFeePerDay', 'maxLateFee'].some(
        (k) => saved && Number(saved[k] ?? (k === 'maxLateFee' ? 0 : NaN)) !== Number(current[k])
    );
    return (
        <div className="sa-policy">
            <strong>ค่าปรับคิดอย่างไร</strong>
            <span>
                ตัวอย่าง: บิลเดือน{TH_MONTHS[billMonth]} ครบกำหนดวันที่ {dueDay} {TH_MONTHS[dueMonth]}
                {perDay > 0
                    ? ` ถ้าชำระวันที่ ${dueDay + 3 <= daysInDueMonth ? dueDay + 3 : 'หลัง ' + dueDay} (ช้า 3 วัน) ค่าปรับ ${fmtBaht(late3)} บาท`
                    : ' ไม่มีค่าปรับ'}
                {cap > 0 ? ` · ค่าปรับรวมไม่เกิน ${fmtBaht(cap)} บาทต่อบิล` : ' · ไม่จำกัดเพดานค่าปรับ (ใส่ 0)'}
            </span>
            <span>วันครบกำหนด = วันที่ {due} ของเดือนถัดจากเดือนของบิล (ออกบิลย้อนหลัง → วันที่ {due} รอบถัดไป) นับวันช้าตั้งแต่วันถัดจากวันครบกำหนด และหยุดนับเมื่อผู้เช่าส่งสลิป</span>
            <span className={changed ? 'sa-policy-warn' : undefined}>
                {changed ? 'คุณกำลังแก้เงื่อนไขนี้ — ' : ''}
                การแก้ส่วนนี้มีผลกับบิลที่ออกหลังกดบันทึกเท่านั้น บิลที่ส่งให้ผู้เช่าไปแล้วยังใช้วันครบกำหนดและค่าปรับเดิม
                จึงไม่มีใครโดนปรับทันทีเพราะการเปลี่ยนวันที่
            </span>
        </div>
    );
};

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

const theme = {
    token: {
        colorPrimary: C.primary,
        borderRadius: 12,
        fontFamily: FONT,
        controlHeight: 44,
    },
};

const css = `
.sa-page { background: ${C.page}; min-height: 100vh; padding: clamp(12px, 3vw, 32px); font-family: ${FONT}; color: ${C.ink}; box-sizing: border-box; }
.sa-policy { margin-top: 12px; padding: 12px 14px; border-radius: 12px; background: ${C.primarySoft}; color: #312E81; font-size: 13px; line-height: 1.6; display: flex; flex-direction: column; gap: 4px; }
.sa-policy-warn { color: #92400E; font-weight: 600; }
.sa-modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); gap: 12px; }
.sa-mode { text-align: left; font: inherit; color: inherit; cursor: pointer; background: ${C.card}; border: 1.5px solid ${C.line}; border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 10px; transition: border-color .15s, background .15s; }
.sa-mode:hover { border-color: ${C.primary}; }
.sa-mode:focus-visible { outline: 3px solid ${C.primarySoft}; outline-offset: 2px; }
.sa-mode.is-active { border-color: ${C.primary}; background: ${C.primarySoft}; }
.sa-mode-head { display: flex; align-items: center; gap: 10px; }
.sa-radio { width: 18px; height: 18px; border-radius: 50%; border: 2px solid ${C.line}; flex: none; box-sizing: border-box; background: ${C.card}; }
.sa-mode.is-active .sa-radio { border: 5px solid ${C.primary}; }
.sa-mode-title { font-size: 16px; font-weight: 700; }
.sa-mode-badge { font-size: 12px; font-weight: 600; color: ${C.primaryDeep}; background: ${C.card}; border: 1px solid ${C.primary}; border-radius: 999px; padding: 1px 8px; }
.sa-mode-desc { font-size: 14px; color: ${C.muted}; line-height: 1.55; }
.sa-mode-list { display: flex; flex-direction: column; gap: 4px; font-size: 13px; line-height: 1.5; }
.sa-pro { color: #166534; }
.sa-con { color: #B45309; }
.sa-note { margin-top: 12px; padding: 12px 14px; border-radius: 12px; background: #FEF1DC; color: #92400E; font-size: 13px; line-height: 1.6; }
.sa-note a { color: ${C.primaryDeep}; font-weight: 600; }
.sa-wrap { max-width: 880px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px; }
.sa-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); column-gap: 16px; }
.sa-grid3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); column-gap: 16px; }
.sa-form .ant-form-item { margin-bottom: 20px; }
.sa-form .ant-form-item-label > label { font-weight: 600; font-size: 14px; }
button:focus-visible { outline: 2px solid ${C.primary}; outline-offset: 2px; }
`;

/* ------------------------------------------------------------------ */
/* Presentational pieces                                               */
/* ------------------------------------------------------------------ */
const PageHeader = ({icon, title, subtitle, badge}) => (
    <header
        style={{
            background: C.ink, borderRadius: 20, padding: '24px 28px', display: 'flex', flexWrap: 'wrap',
            alignItems: 'center', justifyContent: 'space-between', gap: 16,
        }}
    >
        <div style={{display: 'flex', alignItems: 'center', gap: 16, minWidth: 0}}>
            <span
                aria-hidden="true"
                style={{
                    flex: '0 0 auto', width: 52, height: 52, borderRadius: 16, background: '#1E2A4A',
                    color: '#A5B4FC', fontSize: 24, display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
            >
                {icon}
            </span>
            <div style={{minWidth: 0}}>
                <h1 style={{margin: 0, fontSize: 26, fontWeight: 700, lineHeight: 1.25, color: '#FFFFFF'}}>{title}</h1>
                <p style={{margin: '4px 0 0', fontSize: 14, color: '#A5B0C6'}}>{subtitle}</p>
            </div>
        </div>
        {badge && (
            <span
                style={{
                    padding: '6px 14px', borderRadius: 999, background: 'rgba(99,102,241,0.2)',
                    color: '#C7D2FE', fontSize: 14, fontWeight: 600, maxWidth: '100%',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}
            >
                {badge}
            </span>
        )}
    </header>
);

const Section = ({icon, title, children}) => (
    <section
        style={{
            background: C.card, border: `1px solid ${C.line}`, borderRadius: 20, padding: 24,
            display: 'flex', flexDirection: 'column', gap: 20,
        }}
    >
        <div style={{display: 'flex', alignItems: 'center', gap: 12, fontSize: 16, fontWeight: 700}}>
            <span
                aria-hidden="true"
                style={{
                    width: 36, height: 36, borderRadius: 10, background: C.primarySoft, color: C.primaryDeep,
                    fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
            >
                {icon}
            </span>
            {title}
        </div>
        <div>{children}</div>
    </section>
);

// Form.Item + แสดง error จาก react-hook-form แบบเดียวกันทุกช่อง
const Item = ({label, error, children, ...rest}) => (
    <Form.Item label={label} validateStatus={error ? 'error' : ''} help={error?.message} {...rest}>
        {children}
    </Form.Item>
);

/* ------------------------------------------------------------------ */
/* Validation schema (เหมือนเดิม)                                       */
/* ------------------------------------------------------------------ */
const phoneSchema = z.object({
    type: z.enum(['office', 'mobile']),
    number: z.string().min(1, 'กรุณากรอกเบอร์โทร'),
});

const billingSettingsSchema = z.object({
    cutoffDate: z.coerce
        .number()
        .int('ต้องเป็นจำนวนเต็ม')
        .min(1, 'cutoffDate ต้องอยู่ระหว่าง 1-31')
        .max(31, 'cutoffDate ต้องอยู่ระหว่าง 1-31'),
    lateFeePerDay: z.coerce
        .number()
        .int('ต้องเป็นจำนวนเต็ม')
        .min(0, 'lateFeePerDay ต้องมากกว่าหรือเท่ากับ 0'),
    paymentDueDate: z.coerce
        .number()
        .int('ต้องเป็นจำนวนเต็ม')
        .min(1, 'paymentDueDate ต้องอยู่ระหว่าง 1-31')
        .max(31, 'paymentDueDate ต้องอยู่ระหว่าง 1-31'),
    maxLateFee: z.coerce
        .number()
        .min(0, 'ต้องมากกว่าหรือเท่ากับ 0 (0 = ไม่จำกัด)')
        .default(0),
});

const schema = z.object({
    apartmentName: z.string().min(1, 'กรุณากรอกชื่อ'),
    // ชื่อลิงก์หอ สำหรับหน้าเข้าสู่ระบบ (แทนการจด domain)
    slug: z.string().trim().toLowerCase()
        .refine((v) => v === '' || /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/.test(v), 'ใช้ได้เฉพาะ a-z 0-9 และ - (3–40 ตัว)')
        .optional(),
    addressLine: z.string().min(1, 'กรุณากรอกที่อยู่'),
    phones: z.array(phoneSchema).min(1, 'กรุณาเพิ่มเบอร์โทรอย่างน้อย 1 เบอร์'),
    province: z.string().min(1, 'กรุณาเลือกจังหวัด'),
    amphure: z.string().min(1, 'กรุณาเลือกอำเภอ'),
    tambon: z.string().min(1, 'กรุณาเลือกตำบล'),
    zipCode: z.string().min(1, 'กรุณาระบุรหัสไปรษณีย์'),
    isSlipCheckEnabled: z.boolean().default(false).optional(),
    billingSettings: billingSettingsSchema,
});

const filterThai = (input, option) => (option?.children)?.toLowerCase().includes(input.toLowerCase());

function SettingApartment() {
    const {user, apartmentData, currentApartmentId, GetDataApartment} = persistMiddleware();
    const [saving, setSaving] = useState(false);
    console.log("🚀 ~ SettingApartment ~ apartmentData: ", apartmentData);
    const userId = user?.userPayLoad?.user?.id;

    const {
        control,
        handleSubmit,
        watch,
        setValue,
        formState: {errors},
        reset,
    } = useForm({
        resolver: zodResolver(schema),
        defaultValues: {
            apartmentName: '',
            slug: '',
            addressLine: '',
            province: '',
            amphure: '',
            tambon: '',
            zipCode: '',
            phones: [{type: 'office', number: ''}],
            isSlipCheckEnabled: false,
            billingSettings: {
                cutoffDate: 26,
                lateFeePerDay: 100,
                paymentDueDate: 5,
                maxLateFee: 0,
            },
        },
    });

    const {fields, append, remove} = useFieldArray({
        control,
        name: 'phones',
    });

    const selectedProvince = watch('province');
    const selectedAmphure = watch('amphure');

    const [amphures, setAmphures] = useState([]);
    const [tambons, setTambons] = useState([]);
    const [isDataLoaded, setIsDataLoaded] = useState(false);
    const [isLoadingInitialData, setIsLoadingInitialData] = useState(false);

    // ✅ ใช้ ref เพื่อรู้ว่า user "เปลี่ยนจริง" หรือเป็นค่าที่ถูก reset มา
    const prevProvinceRef = useRef('');
    const prevAmphureRef = useRef('');

    const onSubmit = async (data) => {
        // ส่ง apartmentId ไปด้วย (เดิมไม่ส่ง → server แก้อพาร์ทเมนท์แรกของเจ้าของแทน ถ้ามีหลายที่)
        const apartmentId = currentApartmentId || apartmentData?.result?._id;
        const payload = {
            profileId: userId,
            ...(apartmentId && {apartmentId}),
            ...data,
        };

        setSaving(true);
        try {
            const res = await addressApartmant(payload);
            const saved = res?.result;
            // อัปเดตข้อมูลใน store → หน้าอื่น (ชื่อหอใน header, ตรวจสลิป) เห็นค่าใหม่ทันที
            await GetDataApartment(userId, saved?._id || apartmentId);
            if (saved?._id) {
                const {apartments = []} = persistMiddleware.getState();
                persistMiddleware.setState({
                    apartments: apartments.map((a) => (a._id === saved._id ? {...a, apartmentName: saved.apartmentName} : a)),
                });
            }
            toast.success(isEdit ? 'อัปเดตข้อมูลอพาร์ทเมนท์เรียบร้อย' : 'บันทึกข้อมูลอพาร์ทเมนท์เรียบร้อย');
        } catch (err) {
            toast.error(err?.response?.data?.message || err?.message || 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง');
        } finally {
            setSaving(false);
        }
    };

    // ข้อมูลไม่ครบ → เดิมกดแล้วเงียบ ตอนนี้แจ้งเตือน
    const onInvalid = () => toast.warn('กรอกข้อมูลไม่ครบหรือไม่ถูกต้อง ตรวจช่องที่มีขอบสีแดง');

    // ✅ Province effect (ไม่ล้างตอน initial load)
    useEffect(() => {
        if (isLoadingInitialData) return;
        if (!selectedProvince) return;

        const found = addressData.find((p) => p.name_th === selectedProvince);
        setAmphures(found?.amphure || []);

        // ✅ ล้างเฉพาะตอน "user เปลี่ยนจังหวัดจริงๆ"
        const provinceChanged =
            prevProvinceRef.current && prevProvinceRef.current !== selectedProvince;

        if (provinceChanged) {
            setTambons([]);
            setValue('amphure', '');
            setValue('tambon', '');
            setValue('zipCode', '');
        }

        prevProvinceRef.current = selectedProvince;
    }, [selectedProvince, isLoadingInitialData, setValue]);

    // ✅ Amphure effect (ไม่ล้างตอน initial load)
    useEffect(() => {
        if (isLoadingInitialData) return;
        if (!selectedAmphure || !selectedProvince) return;

        const foundProvince = addressData.find((p) => p.name_th === selectedProvince);
        const foundAmphure = foundProvince?.amphure?.find((a) => a.name_th === selectedAmphure);

        setTambons(foundAmphure?.tambon || []);

        // ✅ ล้างเฉพาะตอน "user เปลี่ยนอำเภอจริงๆ"
        const amphureChanged =
            prevAmphureRef.current && prevAmphureRef.current !== selectedAmphure;

        if (amphureChanged) {
            setValue('tambon', '');
            setValue('zipCode', '');
        }

        prevAmphureRef.current = selectedAmphure;
    }, [selectedAmphure, selectedProvince, isLoadingInitialData, setValue]);

    // ✅ Load existing apartment data
    useEffect(() => {
        const data = apartmentData?.result;

        console.log('📊 Apartment data useEffect triggered:', {
            hasApartmentData: !!apartmentData,
            hasResult: !!data,
            resultKeys: data ? Object.keys(data).length : 0,
        });

        // ✅ ไม่มีข้อมูล → โหมดสร้างใหม่
        if (!data || Object.keys(data).length === 0) {
            setIsDataLoaded(true);
            setIsLoadingInitialData(false);

            // reset refs ให้ตรงกับค่าฟอร์ม (ว่าง)
            prevProvinceRef.current = '';
            prevAmphureRef.current = '';
            return;
        }

        setIsLoadingInitialData(true);
        setIsDataLoaded(false);

        // ✅ เตรียม options ให้ dropdown ก่อน
        let amphureOptions = [];
        let tambonOptions = [];

        if (data.province) {
            const foundProvince = addressData.find((p) => p.name_th === data.province);
            if (foundProvince) {
                amphureOptions = foundProvince.amphure || [];

                if (data.amphure) {
                    const foundAmphure = foundProvince.amphure?.find((a) => a.name_th === data.amphure);
                    if (foundAmphure) {
                        tambonOptions = foundAmphure.tambon || [];
                    }
                }
            }
        }

        setAmphures(amphureOptions);
        setTambons(tambonOptions);

        // ✅ billingSettings fallback + กัน NaN
        const bs = data.billingSettings ?? {};
        const safeNum = (v, fallback) => {
            const n = Number(v);
            return Number.isFinite(n) ? n : fallback;
        };

        const cutoffDate = safeNum(bs.cutoffDate, 26);
        const lateFeePerDay = safeNum(bs.lateFeePerDay, 100);
        const paymentDueDate = safeNum(bs.paymentDueDate, 5);
        const maxLateFee = safeNum(bs.maxLateFee, 0);

        // ✅ สำคัญ: ตั้ง prevRef ให้เท่ากับข้อมูลจริง
        // เพื่อกัน useEffect province/amphure ไป "ล้างค่า" หลังโหลดเสร็จ
        prevProvinceRef.current = data.province ?? '';
        prevAmphureRef.current = data.amphure ?? '';

        // ✅ สำคัญ: อย่าลืม apartmentName
        reset({
            apartmentName: data.apartmentName ?? '',
            slug: data.slug ?? '',
            addressLine: data.addressLine ?? '',
            province: data.province ?? '',
            amphure: data.amphure ?? '',
            tambon: data.tambon ?? '',
            zipCode: data.zipCode != null ? String(data.zipCode) : '',
            isSlipCheckEnabled: !!data.isSlipCheckEnabled,

            phones:
                Array.isArray(data.phones) && data.phones.length > 0
                    ? data.phones.map((phone) => ({
                        type: phone?.type ?? 'office',
                        number: phone?.number ?? '',
                    }))
                    : [{type: 'office', number: ''}],

            billingSettings: {
                cutoffDate,
                lateFeePerDay,
                paymentDueDate,
                maxLateFee,
            },
        });

        const t = setTimeout(() => {
            setIsLoadingInitialData(false);
            setIsDataLoaded(true);
        }, 200);

        return () => clearTimeout(t);
    }, [apartmentData, reset]);

    const isEdit = !!apartmentData?.result;

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>

            <div className="sa-page">
                <div className="sa-wrap">
                    <PageHeader
                        icon={<HomeOutlined/>}
                        title="ตั้งค่าข้อมูลอพาร์ทเมนท์"
                        subtitle={
                            isEdit
                                ? 'แก้ไขข้อมูลที่อยู่และข้อมูลติดต่อของอพาร์ทเมนท์'
                                : 'กรอกข้อมูลที่อยู่และข้อมูลติดต่อของอพาร์ทเมนท์'
                        }
                        badge={apartmentData?.result?.apartmentName}
                    />

                    <Form layout="vertical" className="sa-form" onFinish={handleSubmit(onSubmit, onInvalid)} style={{width: '100%'}}>
                        <div style={{display: 'flex', flexDirection: 'column', gap: 24}}>

                            {/* ข้อมูลทั่วไป */}
                            <Section icon={<ProfileOutlined/>} title="ข้อมูลทั่วไป">
                                <Item label="ชื่ออพาร์ทเมนท์" error={errors.apartmentName}>
                                    <Controller
                                        name="apartmentName"
                                        control={control}
                                        render={({field}) => <Input {...field} placeholder="กรอกชื่อ"/>}
                                    />
                                </Item>

                                <Item label="ชื่อลิงก์เข้าสู่ระบบของหอ (ไม่ต้องมี domain)" error={errors.slug}>
                                    <Controller
                                        name="slug"
                                        control={control}
                                        render={({field}) => (
                                            <Input {...field} placeholder="เช่น baansuk" addonBefore="?h="
                                                   onChange={(e) => field.onChange(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}/>
                                        )}
                                    />
                                    {watch('slug') && !errors.slug && (
                                        <div style={{fontSize: 13, marginTop: 6, wordBreak: 'break-all'}}>
                                            ลิงก์ให้ผู้เช่า: {`${window.location.origin}/auth/login?h=${watch('slug')}`}{' '}
                                            <Button size="small" type="link" style={{padding: 0}}
                                                    onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/auth/login?h=${watch('slug')}`).then(() => toast.success('คัดลอกลิงก์แล้ว'))}>
                                                คัดลอก
                                            </Button>
                                        </div>
                                    )}
                                </Item>

                                <Item label="ที่อยู่ (เช่น บ้านเลขที่ ซอย ถนน)" error={errors.addressLine} style={{marginBottom: 0}}>
                                    <Controller
                                        name="addressLine"
                                        control={control}
                                        render={({field}) => (
                                            <Input.TextArea {...field} rows={3} placeholder="กรอกที่อยู่ เช่น บ้านเลขที่ ซอย ถนน"/>
                                        )}
                                    />
                                </Item>
                            </Section>

                            {/* เบอร์โทร */}
                            <Section icon={<PhoneOutlined/>} title="เบอร์โทร">
                                <div style={{display: 'flex', flexDirection: 'column', gap: 12}}>
                                    {fields.map((field, index) => (
                                        <div
                                            key={field.id}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: 8, padding: 12,
                                                border: `1px solid ${C.line}`, borderRadius: 14, background: C.sunken,
                                            }}
                                        >
                                            <div style={{flex: '0 0 auto', minWidth: 'clamp(100px, 22vw, 140px)'}}>
                                                <NumericInputControllerPage
                                                    type="select"
                                                    controllerName={`phones.${index}.type`}
                                                    control={control}
                                                    selectOptions={[
                                                        {value: 'office', name: 'สำนักงาน'},
                                                        {value: 'mobile', name: 'มือถือ'},
                                                    ]}
                                                />
                                            </div>

                                            <div style={{flex: '1 1 auto', minWidth: 0}}>
                                                <NumericInputControllerPage
                                                    type="string"
                                                    controllerName={`phones.${index}.number`}
                                                    control={control}
                                                    placeholder="กรอกเบอร์โทร"
                                                />
                                            </div>

                                            <Button
                                                type="text"
                                                danger
                                                aria-label="ลบเบอร์โทร"
                                                icon={<MinusCircleOutlined/>}
                                                onClick={() => remove(index)}
                                                disabled={fields.length === 1}
                                                style={{flex: '0 0 auto', width: 44}}
                                            />
                                        </div>
                                    ))}

                                    <Button
                                        type="dashed"
                                        onClick={() => append({type: 'office', number: ''})}
                                        block
                                        icon={<PlusOutlined/>}
                                        style={{color: C.primaryDeep, borderColor: '#C7CCF5'}}
                                    >
                                        เพิ่มเบอร์โทร
                                    </Button>

                                    {errors.phones && (
                                        <Text type="danger" style={{fontSize: 13}}>{errors.phones.message}</Text>
                                    )}
                                </div>
                            </Section>

                            {/* ข้อมูลที่ตั้ง */}
                            <Section icon={<EnvironmentOutlined/>} title="ข้อมูลที่ตั้ง">
                                <div className="sa-grid2">
                                    <Item label="จังหวัด" error={errors.province}>
                                        <Controller
                                            name="province"
                                            control={control}
                                            render={({field}) => (
                                                <Select {...field} placeholder="เลือกจังหวัด" allowClear showSearch filterOption={filterThai}>
                                                    {addressData.map((prov) => (
                                                        <Option key={prov.id} value={prov.name_th}>{prov.name_th}</Option>
                                                    ))}
                                                </Select>
                                            )}
                                        />
                                    </Item>

                                    <Item label="อำเภอ" error={errors.amphure}>
                                        <Controller
                                            name="amphure"
                                            control={control}
                                            render={({field}) => (
                                                <Select {...field} placeholder="เลือกอำเภอ" disabled={!amphures.length} showSearch filterOption={filterThai}>
                                                    {amphures.map((a) => (
                                                        <Option key={a.id} value={a.name_th}>{a.name_th}</Option>
                                                    ))}
                                                </Select>
                                            )}
                                        />
                                    </Item>

                                    <Item label="ตำบล" error={errors.tambon} style={{marginBottom: 0}}>
                                        <Controller
                                            name="tambon"
                                            control={control}
                                            render={({field}) => (
                                                <Select
                                                    {...field}
                                                    placeholder="เลือกตำบล"
                                                    disabled={!tambons.length}
                                                    showSearch
                                                    filterOption={filterThai}
                                                    onChange={(val) => {
                                                        const zip = tambons.find((t) => t.name_th === val)?.zip_code || '';
                                                        field.onChange(val);
                                                        setValue('zipCode', zip ? String(zip) : '');
                                                    }}
                                                >
                                                    {tambons.map((t) => (
                                                        <Option key={t.id} value={t.name_th}>{t.name_th}</Option>
                                                    ))}
                                                </Select>
                                            )}
                                        />
                                    </Item>

                                    <Item label="รหัสไปรษณีย์" error={errors.zipCode} style={{marginBottom: 0}}>
                                        <Controller
                                            name="zipCode"
                                            control={control}
                                            render={({field}) => <Input {...field} disabled/>}
                                        />
                                    </Item>
                                </div>
                            </Section>

                            {/* ตั้งค่าการวางบิล */}
                            <Section icon={<FileTextOutlined/>} title="ตั้งค่าการวางบิล">
                                <div className="sa-grid3">
                                    <Item label="ตัดรอบวันที่" error={errors.billingSettings?.cutoffDate} style={{marginBottom: 0}}>
                                        <NumericInputControllerPage
                                            type="number"
                                            controllerName="billingSettings.cutoffDate"
                                            control={control}
                                            placeholder="เช่น 25"
                                        />
                                    </Item>

                                    <Item label="วันครบกำหนดชำระ" error={errors.billingSettings?.paymentDueDate} style={{marginBottom: 0}}>
                                        <NumericInputControllerPage
                                            type="number"
                                            controllerName="billingSettings.paymentDueDate"
                                            control={control}
                                            placeholder="เช่น 5"
                                        />
                                    </Item>

                                    <Item label="ค่าปรับวันละ" error={errors.billingSettings?.lateFeePerDay} style={{marginBottom: 0}}>
                                        <NumericInputControllerPage
                                            type="number"
                                            controllerName="billingSettings.lateFeePerDay"
                                            control={control}
                                            placeholder="เช่น 100"
                                        />
                                    </Item>

                                    <Item label="เพดานค่าปรับต่อบิล" error={errors.billingSettings?.maxLateFee} style={{marginBottom: 0}}>
                                        <NumericInputControllerPage
                                            type="number"
                                            controllerName="billingSettings.maxLateFee"
                                            control={control}
                                            placeholder="0 = ไม่จำกัด"
                                        />
                                    </Item>
                                </div>
                                <BillingPolicyNote
                                    current={watch('billingSettings')}
                                    saved={apartmentData?.result?.billingSettings}
                                />
                            </Section>

                            {/* Slip */}
                            <Section icon={<SafetyCertificateOutlined/>} title="การตรวจสอบสลิป">
                                <Controller
                                    name="isSlipCheckEnabled"
                                    control={control}
                                    render={({field: {onChange, value}}) => (
                                        <div className="sa-modes" role="radiogroup" aria-label="วิธีตรวจสอบสลิป">
                                            {SLIP_MODES.map((m) => {
                                                const active = !!value === m.value;
                                                return (
                                                    <button
                                                        key={m.key}
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={active}
                                                        className={`sa-mode${active ? ' is-active' : ''}`}
                                                        onClick={() => onChange(m.value)}
                                                    >
                                                        <span className="sa-mode-head">
                                                            <span className="sa-radio" aria-hidden="true"/>
                                                            <span className="sa-mode-title">{m.title}</span>
                                                            {m.badge && <span className="sa-mode-badge">{m.badge}</span>}
                                                        </span>
                                                        <span className="sa-mode-desc">{m.desc}</span>
                                                        <span className="sa-mode-list">
                                                            {m.pros.map((x) => <span key={x} className="sa-pro">✓ {x}</span>)}
                                                            {m.cons.map((x) => <span key={x} className="sa-con">! {x}</span>)}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                />
                                {watch('isSlipCheckEnabled') && (
                                    <div className="sa-note">
                                        ต้องใส่ API Key และ Branch ID ของ SlipOK ไว้ในบัญชีธนาคารอย่างน้อย 1 บัญชี
                                        ไม่อย่างนั้นทุกสลิปจะถูกส่งให้คุณตรวจเอง — <Link to="/apartment/bank">ไปที่บัญชีธนาคาร</Link>
                                    </div>
                                )}
                            </Section>

                            {/* Submit */}
                            <div style={{display: 'flex', justifyContent: 'flex-end'}}>
                                <Button
                                    type="primary"
                                    htmlType="submit"
                                    size="large"
                                    loading={saving}
                                    style={{fontWeight: 600, minWidth: 'clamp(140px, 30vw, 200px)'}}
                                >
                                    {isEdit ? 'อัปเดตข้อมูล' : 'บันทึกข้อมูล'}
                                </Button>
                            </div>
                        </div>
                    </Form>
                </div>
            </div>
        </ConfigProvider>
    );
}

export default SettingApartment;