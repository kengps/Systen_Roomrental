import {
    CheckCircleOutlined,
    CopyOutlined,
    EnvironmentOutlined,
    FileTextOutlined,
    HomeOutlined,
    MinusCircleOutlined,
    PhoneOutlined,
    PlusOutlined,
    ProfileOutlined,
    SafetyCertificateOutlined,
    SaveOutlined,
    UndoOutlined,
} from '@ant-design/icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ConfigProvider, Form, Input, message, Select, Typography } from 'antd';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { z } from 'zod';

import addressData from '../../../../address.json';
import { addressApartmant } from '../../../service/api/apartment';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import NumericInputControllerPage from '../components/ui/NumericInputControllerPage';

const { Option } = Select;
const { Text } = Typography;

/* ------------------------------------------------------------------ */
/* Design tokens                                                      */
/* ------------------------------------------------------------------ */
const C = {
    ink: '#0F172A',
    raised: '#1E2A4A',
    muted: '#5B6478',
    line: '#E6E8F0',
    page: '#F4F5F9',
    card: '#FFFFFF',
    primary: '#4F46E5',
    primaryDeep: '#4338CA',
    primarySoft: '#EEF0FF',
    primarySoftLine: '#C7CCF5',
    primarySoftText: '#3730A3',
    sunken: '#F7F8FC',
    okBg: '#DCFCE7',
    okFg: '#166534',
    onDarkMuted: '#A5B0C6',
    onDarkIcon: '#A5B4FC',
};

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

const theme = {
    token: {
        colorPrimary: C.primary,
        borderRadius: 12,
        fontFamily: FONT,
        controlHeight: 42,
    },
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

const TH_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];
const fmtBaht = (n) => (Number(n) || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });

// อธิบายเงื่อนไขค่าปรับ + ตัวอย่างจากค่าที่กรอก และบอกว่าแก้แล้วมีผลเมื่อไร
const BillingPolicyNote = ({ current = {}, saved = {} }) => {
    const due = Math.min(31, Math.max(1, Math.round(Number(current.paymentDueDate) || 5)));
    const perDay = Math.max(0, Number(current.lateFeePerDay) || 0);
    const cap = Math.max(0, Number(current.maxLateFee) || 0);
    const now = new Date();
    const billMonth = now.getMonth();
    const dueMonth = (billMonth + 1) % 12;
    const daysInDueMonth = new Date(
        now.getFullYear() + (billMonth === 11 ? 1 : 0),
        dueMonth + 1,
        0
    ).getDate();
    const dueDay = Math.min(due, daysInDueMonth);
    const late3 = cap > 0 ? Math.min(cap, perDay * 3) : perDay * 3;
    const changed = ['paymentDueDate', 'lateFeePerDay', 'maxLateFee'].some(
        (k) => saved && Number(saved[k] ?? (k === 'maxLateFee' ? 0 : NaN)) !== Number(current[k])
    );

    return (
        <div className="sa-policy">
            <div className="sa-policy-head">
                <SafetyCertificateOutlined />
                <strong>ตัวอย่างการคำนวณค่าปรับ</strong>
            </div>
            <span>
                ตัวอย่าง: บิลเดือน{TH_MONTHS[billMonth]} ครบกำหนดวันที่ {dueDay} {TH_MONTHS[dueMonth]}
                {perDay > 0
                    ? ` ถ้าชำระวันที่ ${dueDay + 3 <= daysInDueMonth ? dueDay + 3 : 'หลัง ' + dueDay} (ช้า 3 วัน) ค่าปรับ ${fmtBaht(late3)} บาท`
                    : ' ไม่มีค่าปรับ'}
                {cap > 0 ? ` · ค่าปรับรวมไม่เกิน ${fmtBaht(cap)} บาทต่อบิล` : ' · ไม่จำกัดเพดานค่าปรับ (ใส่ 0)'}
            </span>
            <span>
                วันครบกำหนด = วันที่ {due} ของเดือนถัดจากเดือนของบิล (ออกบิลย้อนหลัง → วันที่ {due} รอบถัดไป) นับวันช้าตั้งแต่วันถัดจากวันครบกำหนด และหยุดนับเมื่อผู้เช่าส่งสลิป
            </span>
            <span className={changed ? 'sa-policy-warn' : undefined}>
                {changed ? 'คุณกำลังแก้เงื่อนไขนี้ — ' : ''}
                การแก้ส่วนนี้มีผลกับบิลที่ออกหลังกดบันทึกเท่านั้น บิลที่ส่งให้ผู้เช่าไปแล้วยังใช้วันครบกำหนดและค่าปรับเดิม จึงไม่มีใครโดนปรับทันทีเพราะการเปลี่ยนวันที่
            </span>
        </div>
    );
};

const css = `
.sa-page {
    background: ${C.page}; min-height: 100vh;
    padding: 24px 16px 64px; font-family: ${FONT}; color: ${C.ink}; box-sizing: border-box;
}
.sa-wrap { max-width: 1120px; margin: 0 auto; display: flex; flex-direction: column; gap: 20px; }

/* Header Banner */
.sa-banner {
    background: linear-gradient(135deg, ${C.ink} 0%, #192440 100%);
    border-radius: 20px; padding: 24px 28px;
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px;
    box-shadow: 0 10px 25px -10px rgba(15, 23, 42, 0.25);
}
.sa-banner-left { display: flex; align-items: center; gap: 16px; min-width: 0; flex: 1 1 280px; }
.sa-banner-icon {
    flex: 0 0 auto; width: 52px; height: 52px; border-radius: 14px;
    background: rgba(165, 180, 252, 0.14); border: 1px solid rgba(165, 180, 252, 0.24);
    color: ${C.onDarkIcon}; font-size: 24px; display: flex; align-items: center; justify-content: center;
}
.sa-banner h1 { margin: 0; font-size: 24px; font-weight: 700; line-height: 1.25; color: #FFFFFF; }
.sa-banner p { margin: 4px 0 0; font-size: 14px; color: ${C.onDarkMuted}; }
.sa-banner-badge {
    padding: 6px 14px; border-radius: 999px;
    background: rgba(99, 102, 241, 0.22); border: 1px solid rgba(165, 180, 252, 0.3);
    color: #E0E7FF; font-size: 13px; font-weight: 600;
    max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

/* Section Card */
.sa-section {
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 20px; padding: 24px;
    display: flex; flex-direction: column; gap: 18px;
}
.sa-section-head { display: flex; align-items: center; gap: 12px; }
.sa-section-icon {
    width: 38px; height: 38px; border-radius: 10px;
    background: ${C.primarySoft}; color: ${C.primary};
    font-size: 18px; display: flex; align-items: center; justify-content: center; flex: none;
}
.sa-section-title { font-size: 17px; font-weight: 700; color: ${C.ink}; }
.sa-section-sub { font-size: 12px; color: ${C.muted}; display: block; }

/* Slug Preview Box */
.sa-slug-preview {
    display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    margin-top: 8px; padding: 8px 12px; border-radius: 10px;
    background: ${C.sunken}; border: 1px dashed ${C.primarySoftLine}; font-size: 12px; color: ${C.muted};
}
.sa-slug-url { color: ${C.primaryDeep}; font-weight: 600; word-break: break-all; }

/* Phone Row */
.sa-phone-row {
    display: flex; align-items: center; gap: 10px; padding: 12px 14px;
    border: 1px solid ${C.line}; border-radius: 14px; background: ${C.sunken};
}
@media (max-width: 600px) {
    .sa-phone-row { flex-wrap: wrap; }
}

/* Policy Note */
.sa-policy {
    margin-top: 16px; padding: 14px 16px; border-radius: 14px;
    background: ${C.primarySoft}; border: 1px solid ${C.primarySoftLine};
    color: #312E81; font-size: 13px; line-height: 1.6;
    display: flex; flex-direction: column; gap: 5px;
}
.sa-policy-head { display: flex; align-items: center; gap: 6px; font-size: 14px; }
.sa-policy-warn { color: #92400E; font-weight: 600; }

/* Slip Mode Cards */
.sa-modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap: 14px; }
.sa-mode {
    text-align: left; font: inherit; color: inherit; cursor: pointer;
    background: ${C.sunken}; border: 1.5px solid ${C.line}; border-radius: 16px; padding: 18px;
    display: flex; flex-direction: column; gap: 10px;
    transition: border-color .15s, background .15s, box-shadow .15s;
}
.sa-mode:hover { border-color: ${C.primary}; background: ${C.card}; }
.sa-mode:focus-visible { outline: 3px solid ${C.primarySoft}; outline-offset: 2px; }
.sa-mode.is-active {
    border-color: ${C.primary}; background: ${C.primarySoft};
    box-shadow: 0 6px 18px -8px rgba(79, 70, 229, 0.35);
}
.sa-mode-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sa-radio {
    width: 18px; height: 18px; border-radius: 50%; border: 2px solid #CBD5E1;
    flex: none; box-sizing: border-box; background: ${C.card}; transition: border .15s;
}
.sa-mode.is-active .sa-radio { border: 5px solid ${C.primary}; }
.sa-mode-title { font-size: 16px; font-weight: 700; color: ${C.ink}; }
.sa-mode-badge {
    font-size: 12px; font-weight: 600; color: ${C.primaryDeep};
    background: ${C.card}; border: 1px solid ${C.primarySoftLine};
    border-radius: 999px; padding: 1px 10px;
}
.sa-mode-desc { font-size: 13.5px; color: ${C.muted}; line-height: 1.55; }
.sa-mode-list { display: flex; flex-direction: column; gap: 4px; font-size: 13px; line-height: 1.5; }
.sa-pro { color: ${C.okFg}; font-weight: 500; }
.sa-con { color: #B45309; }
.sa-note {
    margin-top: 14px; padding: 12px 16px; border-radius: 12px;
    background: #FEF3C7; border: 1px solid #FDE68A; color: #92400E; font-size: 13px; line-height: 1.6;
}
.sa-note a { color: ${C.primaryDeep}; font-weight: 600; }

/* Sticky Action Bar */
.sa-footer-bar {
    position: sticky; bottom: 16px; z-index: 10;
    background: rgba(255, 255, 255, 0.92); backdrop-filter: blur(10px);
    border: 1px solid ${C.line}; border-radius: 16px; padding: 14px 20px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    box-shadow: 0 10px 25px -10px rgba(15, 23, 42, 0.18);
}
.sa-primary-btn.ant-btn-primary {
    background: ${C.primary}; color: #fff; font-weight: 600; height: 42px; padding: 0 24px;
    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.28);
}
.sa-primary-btn.ant-btn-primary:hover { background: ${C.primaryDeep} !important; }

.sa-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); column-gap: 16px; }
.sa-grid4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(190px, 100%), 1fr)); column-gap: 16px; }
.sa-form .ant-form-item { margin-bottom: 18px; }
.sa-form .ant-form-item-label > label { font-weight: 600; font-size: 14px; }
button:focus-visible { outline: 2px solid ${C.primary}; outline-offset: 2px; }

@media (max-width: 600px) {
    .sa-banner { padding: 20px; border-radius: 16px; }
    .sa-banner h1 { font-size: 20px; }
    .sa-section { padding: 16px; border-radius: 16px; }
}
`;

/* ------------------------------------------------------------------ */
/* Presentational pieces                                               */
/* ------------------------------------------------------------------ */
const PageHeader = ({ icon, title, subtitle, badge }) => (
    <header className="sa-banner">
        <div className="sa-banner-left">
            <span className="sa-banner-icon" aria-hidden="true">
                {icon}
            </span>
            <div style={{ minWidth: 0 }}>
                <h1>{title}</h1>
                <p>{subtitle}</p>
            </div>
        </div>
        {badge && (
            <span className="sa-banner-badge" title={badge}>
                {badge}
            </span>
        )}
    </header>
);

const Section = ({ icon, title, subtitle, children }) => (
    <section className="sa-section">
        <div className="sa-section-head">
            <span className="sa-section-icon" aria-hidden="true">
                {icon}
            </span>
            <div>
                <div className="sa-section-title">{title}</div>
                {subtitle && <span className="sa-section-sub">{subtitle}</span>}
            </div>
        </div>
        <div>{children}</div>
    </section>
);

const Item = ({ label, error, children, ...rest }) => (
    <Form.Item label={label} validateStatus={error ? 'error' : ''} help={error?.message} {...rest}>
        {children}
    </Form.Item>
);

/* ------------------------------------------------------------------ */
/* Validation schema                                                   */
/* ------------------------------------------------------------------ */
const phoneSchema = z.object({
    type: z.enum(['office', 'mobile']),
    number: z.string().min(1, 'กรุณากรอกเบอร์โทร'),
});

const billingSettingsSchema = z.object({
    cutoffDate: z.coerce
        .number()
        .int('ต้องเป็นจำนวนเต็ม')
        .min(1, 'ต้องอยู่ระหว่าง 1-31')
        .max(31, 'ต้องอยู่ระหว่าง 1-31'),
    lateFeePerDay: z.coerce
        .number()
        .int('ต้องเป็นจำนวนเต็ม')
        .min(0, 'ต้องมากกว่าหรือเท่ากับ 0'),
    paymentDueDate: z.coerce
        .number()
        .int('ต้องเป็นจำนวนเต็ม')
        .min(1, 'ต้องอยู่ระหว่าง 1-31')
        .max(31, 'ต้องอยู่ระหว่าง 1-31'),
    maxLateFee: z.coerce
        .number()
        .min(0, 'ต้องมากกว่าหรือเท่ากับ 0 (0 = ไม่จำกัด)')
        .default(0),
});

const schema = z.object({
    apartmentName: z.string().min(1, 'กรุณากรอกชื่ออพาร์ทเมนท์'),
    slug: z
        .string()
        .trim()
        .toLowerCase()
        .refine(
            (v) => v === '' || /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/.test(v),
            'ใช้ได้เฉพาะ a-z 0-9 และ - (3–40 ตัว)'
        )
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

const filterThai = (input, option) =>
    (option?.children || '').toLowerCase().includes(input.toLowerCase());

function SettingApartment() {
    const { user, apartmentData, currentApartmentId, GetDataApartment } = persistMiddleware();
    const [saving, setSaving] = useState(false);
    const [copiedSlug, setCopiedSlug] = useState(false);

    const userId = user?.userPayLoad?.user?.id;
    const isEdit = !!apartmentData?.result;

    const {
        control,
        handleSubmit,
        watch,
        setValue,
        formState: { errors, isDirty },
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
            phones: [{ type: 'office', number: '' }],
            isSlipCheckEnabled: false,
            billingSettings: {
                cutoffDate: 26,
                lateFeePerDay: 100,
                paymentDueDate: 5,
                maxLateFee: 0,
            },
        },
    });

    const { fields, append, remove } = useFieldArray({
        control,
        name: 'phones',
    });

    const selectedProvince = watch('province');
    const selectedAmphure = watch('amphure');
    const watchedSlug = watch('slug');
    const watchedSlipMode = watch('isSlipCheckEnabled');
    const watchedBilling = watch('billingSettings');

    const [amphures, setAmphures] = useState([]);
    const [tambons, setTambons] = useState([]);
    const [isLoadingInitialData, setIsLoadingInitialData] = useState(false);

    const prevProvinceRef = useRef('');
    const prevAmphureRef = useRef('');

    const savedBilling = useMemo(
        () => apartmentData?.result?.billingSettings ?? {},
        [apartmentData]
    );

    const onSubmit = async (data) => {
        const apartmentId = currentApartmentId || apartmentData?.result?._id;
        const payload = {
            profileId: userId,
            ...(apartmentId && { apartmentId }),
            ...data,
        };

        setSaving(true);
        try {
            const res = await addressApartmant(payload);
            const saved = res?.result;
            await GetDataApartment(userId, saved?._id || apartmentId);
            if (saved?._id) {
                const { apartments = [] } = persistMiddleware.getState();
                persistMiddleware.setState({
                    apartments: apartments.map((a) =>
                        a._id === saved._id ? { ...a, apartmentName: saved.apartmentName } : a
                    ),
                });
            }
            toast.success(
                isEdit ? 'อัปเดตข้อมูลอพาร์ทเมนท์เรียบร้อย' : 'บันทึกข้อมูลอพาร์ทเมนท์เรียบร้อย'
            );
        } catch (err) {
            toast.error(
                err?.response?.data?.message || err?.message || 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง'
            );
        } finally {
            setSaving(false);
        }
    };

    const onInvalid = () =>
        toast.warn('กรอกข้อมูลไม่ครบหรือไม่ถูกต้อง ตรวจช่องที่มีขอบสีแดง');

    const handleCopySlug = () => {
        const url = `${window.location.origin}/auth/login?h=${watchedSlug}`;
        navigator.clipboard?.writeText(url).then(() => {
            setCopiedSlug(true);
            toast.success('คัดลอกลิงก์แล้ว');
            setTimeout(() => setCopiedSlug(false), 2000);
        });
    };

    // Province effect
    useEffect(() => {
        if (isLoadingInitialData) return;
        if (!selectedProvince) return;

        const found = addressData.find((p) => p.name_th === selectedProvince);
        setAmphures(found?.amphure || []);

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

    // Amphure effect
    useEffect(() => {
        if (isLoadingInitialData) return;
        if (!selectedAmphure || !selectedProvince) return;

        const foundProvince = addressData.find((p) => p.name_th === selectedProvince);
        const foundAmphure = foundProvince?.amphure?.find(
            (a) => a.name_th === selectedAmphure
        );

        setTambons(foundAmphure?.tambon || []);

        const amphureChanged =
            prevAmphureRef.current && prevAmphureRef.current !== selectedAmphure;

        if (amphureChanged) {
            setValue('tambon', '');
            setValue('zipCode', '');
        }

        prevAmphureRef.current = selectedAmphure;
    }, [selectedAmphure, selectedProvince, isLoadingInitialData, setValue]);

    // Load existing apartment data
    useEffect(() => {
        const data = apartmentData?.result;

        if (!data || Object.keys(data).length === 0) {
            setIsLoadingInitialData(false);
            prevProvinceRef.current = '';
            prevAmphureRef.current = '';
            return;
        }

        setIsLoadingInitialData(true);

        let amphureOptions = [];
        let tambonOptions = [];

        if (data.province) {
            const foundProvince = addressData.find((p) => p.name_th === data.province);
            if (foundProvince) {
                amphureOptions = foundProvince.amphure || [];
                if (data.amphure) {
                    const foundAmphure = foundProvince.amphure?.find(
                        (a) => a.name_th === data.amphure
                    );
                    if (foundAmphure) {
                        tambonOptions = foundAmphure.tambon || [];
                    }
                }
            }
        }

        setAmphures(amphureOptions);
        setTambons(tambonOptions);

        const bs = data.billingSettings ?? {};
        const safeNum = (v, fallback) => {
            const n = Number(v);
            return Number.isFinite(n) ? n : fallback;
        };

        const cutoffDate = safeNum(bs.cutoffDate, 26);
        const lateFeePerDay = safeNum(bs.lateFeePerDay, 100);
        const paymentDueDate = safeNum(bs.paymentDueDate, 5);
        const maxLateFee = safeNum(bs.maxLateFee, 0);

        prevProvinceRef.current = data.province ?? '';
        prevAmphureRef.current = data.amphure ?? '';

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
                    : [{ type: 'office', number: '' }],
            billingSettings: {
                cutoffDate,
                lateFeePerDay,
                paymentDueDate,
                maxLateFee,
            },
        });

        const t = setTimeout(() => {
            setIsLoadingInitialData(false);
        }, 200);

        return () => clearTimeout(t);
    }, [apartmentData, reset]);

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>

            <div className="sa-page">
                <div className="sa-wrap">
                    <PageHeader
                        icon={<HomeOutlined />}
                        title="ตั้งค่าข้อมูลอพาร์ทเมนท์"
                        subtitle={
                            isEdit
                                ? 'แก้ไขข้อมูลที่อยู่ การติดต่อ เงื่อนไขการวางบิล และการตรวจสลิป'
                                : 'กรอกข้อมูลพื้นฐานและเงื่อนไขการจัดการอพาร์ทเมนท์'
                        }
                        badge={apartmentData?.result?.apartmentName}
                    />

                    <Form
                        layout="vertical"
                        className="sa-form"
                        onFinish={handleSubmit(onSubmit, onInvalid)}
                        style={{ width: '100%' }}
                    >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                            {/* ข้อมูลทั่วไป */}
                            <Section
                                icon={<ProfileOutlined />}
                                title="ข้อมูลทั่วไป"
                                subtitle="ชื่ออพาร์ทเมนท์ ลิงก์หน้าเข้าสู่ระบบสำหรับผู้เช่า และที่อยู่"
                            >
                                <div className="sa-grid2">
                                    <Item label="ชื่ออพาร์ทเมนท์" required error={errors.apartmentName}>
                                        <Controller
                                            name="apartmentName"
                                            control={control}
                                            render={({ field }) => (
                                                <Input
                                                    {...field}
                                                    placeholder="เช่น บ้านสุขใจ อพาร์ทเมนท์"
                                                />
                                            )}
                                        />
                                    </Item>

                                    <Item
                                        label="ชื่อลิงก์เข้าสู่ระบบของหอ (ไม่ต้องมี domain)"
                                        error={errors.slug}
                                    >
                                        <Controller
                                            name="slug"
                                            control={control}
                                            render={({ field }) => (
                                                <Input
                                                    {...field}
                                                    placeholder="เช่น baansuk"
                                                    addonBefore="?h="
                                                    onChange={(e) =>
                                                        field.onChange(
                                                            e.target.value
                                                                .toLowerCase()
                                                                .replace(/[^a-z0-9-]/g, '')
                                                        )
                                                    }
                                                />
                                            )}
                                        />
                                    </Item>
                                </div>

                                {watchedSlug && !errors.slug && (
                                    <div className="sa-slug-preview">
                                        <span>
                                            ลิงก์สำหรับผู้เช่า:{' '}
                                            <span className="sa-slug-url">
                                                {`${window.location.origin}/auth/login?h=${watchedSlug}`}
                                            </span>
                                        </span>
                                        <Button
                                            size="small"
                                            type="text"
                                            icon={
                                                copiedSlug ? <CheckCircleOutlined /> : <CopyOutlined />
                                            }
                                            style={{ color: copiedSlug ? C.okFg : C.primaryDeep, fontWeight: 600 }}
                                            onClick={handleCopySlug}
                                        >
                                            {copiedSlug ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}
                                        </Button>
                                    </div>
                                )}

                                <Item
                                    label="ที่อยู่ (เช่น บ้านเลขที่ ซอย ถนน)"
                                    required
                                    error={errors.addressLine}
                                    style={{ marginTop: 12, marginBottom: 0 }}
                                >
                                    <Controller
                                        name="addressLine"
                                        control={control}
                                        render={({ field }) => (
                                            <Input.TextArea
                                                {...field}
                                                rows={3}
                                                placeholder="กรอกที่อยู่ เช่น บ้านเลขที่ ซอย ถนน"
                                            />
                                        )}
                                    />
                                </Item>
                            </Section>

                            {/* เบอร์โทร */}
                            <Section
                                icon={<PhoneOutlined />}
                                title="เบอร์โทรศัพท์ติดต่อ"
                                subtitle="แสดงในใบแจ้งหนี้และหน้าข้อมูลติดต่อของอพาร์ทเมนท์"
                            >
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                    {fields.map((field, index) => (
                                        <div key={field.id} className="sa-phone-row">
                                            <div
                                                style={{
                                                    flex: '0 0 auto',
                                                    minWidth: 'clamp(115px, 22vw, 150px)',
                                                }}
                                            >
                                                <NumericInputControllerPage
                                                    type="select"
                                                    controllerName={`phones.${index}.type`}
                                                    control={control}
                                                    selectOptions={[
                                                        { value: 'office', name: 'สำนักงาน' },
                                                        { value: 'mobile', name: 'มือถือ' },
                                                    ]}
                                                />
                                            </div>

                                            <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                                                <NumericInputControllerPage
                                                    type="string"
                                                    controllerName={`phones.${index}.number`}
                                                    control={control}
                                                    placeholder="กรอกเบอร์โทร เช่น 02-xxx-xxxx หรือ 08x-xxx-xxxx"
                                                />
                                            </div>

                                            <Button
                                                type="text"
                                                danger
                                                aria-label="ลบเบอร์โทร"
                                                icon={<MinusCircleOutlined />}
                                                onClick={() => remove(index)}
                                                disabled={fields.length === 1}
                                                style={{ flex: '0 0 auto', width: 42 }}
                                            />
                                        </div>
                                    ))}

                                    <Button
                                        type="dashed"
                                        onClick={() => append({ type: 'office', number: '' })}
                                        block
                                        icon={<PlusOutlined />}
                                        style={{
                                            color: C.primaryDeep,
                                            borderColor: C.primarySoftLine,
                                            background: C.primarySoft,
                                            fontWeight: 600,
                                        }}
                                    >
                                        เพิ่มเบอร์โทรศัพท์
                                    </Button>

                                    {errors.phones && (
                                        <Text type="danger" style={{ fontSize: 13 }}>
                                            {errors.phones.message}
                                        </Text>
                                    )}
                                </div>
                            </Section>

                            {/* ข้อมูลที่ตั้ง */}
                            <Section
                                icon={<EnvironmentOutlined />}
                                title="ข้อมูลที่ตั้ง"
                                subtitle="เลือกจังหวัด อำเภอ และตำบล ระบบจะเติมรหัสไปรษณีย์ให้อัตโนมัติ"
                            >
                                <div className="sa-grid2">
                                    <Item label="จังหวัด" required error={errors.province}>
                                        <Controller
                                            name="province"
                                            control={control}
                                            render={({ field }) => (
                                                <Select
                                                    {...field}
                                                    placeholder="เลือกจังหวัด"
                                                    allowClear
                                                    showSearch
                                                    filterOption={filterThai}
                                                >
                                                    {addressData.map((prov) => (
                                                        <Option key={prov.id} value={prov.name_th}>
                                                            {prov.name_th}
                                                        </Option>
                                                    ))}
                                                </Select>
                                            )}
                                        />
                                    </Item>

                                    <Item label="อำเภอ" required error={errors.amphure}>
                                        <Controller
                                            name="amphure"
                                            control={control}
                                            render={({ field }) => (
                                                <Select
                                                    {...field}
                                                    placeholder="เลือกอำเภอ"
                                                    disabled={!amphures.length}
                                                    showSearch
                                                    filterOption={filterThai}
                                                >
                                                    {amphures.map((a) => (
                                                        <Option key={a.id} value={a.name_th}>
                                                            {a.name_th}
                                                        </Option>
                                                    ))}
                                                </Select>
                                            )}
                                        />
                                    </Item>

                                    <Item
                                        label="ตำบล"
                                        required
                                        error={errors.tambon}
                                        style={{ marginBottom: 0 }}
                                    >
                                        <Controller
                                            name="tambon"
                                            control={control}
                                            render={({ field }) => (
                                                <Select
                                                    {...field}
                                                    placeholder="เลือกตำบล"
                                                    disabled={!tambons.length}
                                                    showSearch
                                                    filterOption={filterThai}
                                                    onChange={(val) => {
                                                        const zip =
                                                            tambons.find((t) => t.name_th === val)
                                                                ?.zip_code || '';
                                                        field.onChange(val);
                                                        setValue('zipCode', zip ? String(zip) : '');
                                                    }}
                                                >
                                                    {tambons.map((t) => (
                                                        <Option key={t.id} value={t.name_th}>
                                                            {t.name_th}
                                                        </Option>
                                                    ))}
                                                </Select>
                                            )}
                                        />
                                    </Item>

                                    <Item
                                        label="รหัสไปรษณีย์"
                                        required
                                        error={errors.zipCode}
                                        style={{ marginBottom: 0 }}
                                    >
                                        <Controller
                                            name="zipCode"
                                            control={control}
                                            render={({ field }) => <Input {...field} disabled />}
                                        />
                                    </Item>
                                </div>
                            </Section>

                            {/* ตั้งค่าการวางบิล */}
                            <Section
                                icon={<FileTextOutlined />}
                                title="ตั้งค่าการวางบิลและค่าปรับ"
                                subtitle="กำหนดรอบตัดบิล วันครบกำหนดชำระ และอัตราค่าปรับกรณีชำระล่าช้า"
                            >
                                <div className="sa-grid4">
                                    <Item
                                        label="ตัดรอบวันที่ (1–31)"
                                        required
                                        error={errors.billingSettings?.cutoffDate}
                                        style={{ marginBottom: 0 }}
                                    >
                                        <NumericInputControllerPage
                                            type="number"
                                            controllerName="billingSettings.cutoffDate"
                                            control={control}
                                            placeholder="26"
                                        />
                                    </Item>

                                    <Item
                                        label="ครบกำหนดชำระวันที่ (1–31)"
                                        required
                                        error={errors.billingSettings?.paymentDueDate}
                                        style={{ marginBottom: 0 }}
                                    >
                                        <NumericInputControllerPage
                                            type="number"
                                            controllerName="billingSettings.paymentDueDate"
                                            control={control}
                                            placeholder="5"
                                        />
                                    </Item>

                                    <Item
                                        label="ค่าปรับรายวัน (บาท)"
                                        required
                                        error={errors.billingSettings?.lateFeePerDay}
                                        style={{ marginBottom: 0 }}
                                    >
                                        <NumericInputControllerPage
                                            type="number"
                                            controllerName="billingSettings.lateFeePerDay"
                                            control={control}
                                            placeholder="100"
                                            prefix="฿"
                                        />
                                    </Item>

                                    <Item
                                        label="เพดานค่าปรับสูงสุด (0 = ไม่จำกัด)"
                                        error={errors.billingSettings?.maxLateFee}
                                        style={{ marginBottom: 0 }}
                                    >
                                        <NumericInputControllerPage
                                            type="number"
                                            controllerName="billingSettings.maxLateFee"
                                            control={control}
                                            placeholder="0"
                                            prefix="฿"
                                        />
                                    </Item>
                                </div>

                                <BillingPolicyNote current={watchedBilling} saved={savedBilling} />
                            </Section>

                            {/* วิธีตรวจสลิป */}
                            <Section
                                icon={<SafetyCertificateOutlined />}
                                title="วิธีการตรวจสอบสลิปโอนเงิน"
                                subtitle="เลือกรูปแบบการตรวจสอบสลิปที่ผู้เช่าแนบเข้ามาในระบบ"
                            >
                                <div className="sa-modes" role="radiogroup" aria-label="วิธีตรวจสลิป">
                                    {SLIP_MODES.map((mode) => {
                                        const active = Boolean(watchedSlipMode) === mode.value;
                                        return (
                                            <button
                                                key={mode.key}
                                                type="button"
                                                role="radio"
                                                aria-checked={active}
                                                className={`sa-mode${active ? ' is-active' : ''}`}
                                                onClick={() =>
                                                    setValue('isSlipCheckEnabled', mode.value, {
                                                        shouldDirty: true,
                                                    })
                                                }
                                            >
                                                <div className="sa-mode-head">
                                                    <span className="sa-radio" aria-hidden="true" />
                                                    <span className="sa-mode-title">{mode.title}</span>
                                                    {mode.badge && (
                                                        <span className="sa-mode-badge">{mode.badge}</span>
                                                    )}
                                                </div>
                                                <div className="sa-mode-desc">{mode.desc}</div>
                                                <div className="sa-mode-list">
                                                    {mode.pros.map((pro) => (
                                                        <span key={pro} className="sa-pro">
                                                            ✓ {pro}
                                                        </span>
                                                    ))}
                                                    {mode.cons.map((con) => (
                                                        <span key={con} className="sa-con">
                                                            • {con}
                                                        </span>
                                                    ))}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>

                                {watchedSlipMode && (
                                    <div className="sa-note">
                                        อย่าลืมกรอก <strong>API Key</strong> และ <strong>Branch ID</strong> ในหน้า{' '}
                                        <Link to="/settings/banks">บัญชีธนาคาร</Link> เพื่อให้ระบบตรวจสลิปอัตโนมัติทำงานได้สมบูรณ์
                                    </div>
                                )}
                            </Section>

                            {/* Sticky Action Bar */}
                            <div className="sa-footer-bar">
                                <span style={{ fontSize: 13, color: isDirty ? '#92400E' : C.muted, fontWeight: isDirty ? 600 : 400 }}>
                                    {isDirty
                                        ? 'มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก'
                                        : 'ข้อมูลเป็นปัจจุบันแล้ว'}
                                </span>
                                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                                    <Button
                                        icon={<UndoOutlined />}
                                        disabled={!isDirty || saving}
                                        onClick={() => reset()}
                                    >
                                        คืนค่าเดิม
                                    </Button>
                                    <Button
                                        type="primary"
                                        htmlType="submit"
                                        className="sa-primary-btn"
                                        icon={<SaveOutlined />}
                                        loading={saving}
                                    >
                                        {isEdit ? 'บันทึกการเปลี่ยนแปลง' : 'บันทึกข้อมูลอพาร์ทเมนท์'}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </Form>
                </div>
            </div>
        </ConfigProvider>
    );
}

export default SettingApartment;