import Icon, {
    CalculatorOutlined,
    CalendarOutlined,
    DollarOutlined,
    FileTextOutlined,
    SaveOutlined,
    SettingOutlined,
    ThunderboltOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
    Button,
    ConfigProvider,
    Form,
    message,
    Radio,
    Segmented,
    Spin,
    Tag,
} from 'antd';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { addMeters, getMeters } from '../../../service/api/apartment';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import NumericInputControllerPage from '../components/ui/NumericInputControllerPage';

/* ---------- Design tokens ---------- */
const C = {
    ink: '#0F172A',
    raised: '#1E2A4A',
    page: '#F4F5F9',
    card: '#FFFFFF',
    line: '#E6E8F0',
    muted: '#5B6478',
    sunken: '#F7F8FC',
    primary: '#4F46E5',
    primaryDeep: '#4338CA',
    primarySoft: '#EEF0FF',
    primarySoftLine: '#C7CCF5',
    primarySoftText: '#3730A3',
    okBg: '#DCFCE7',
    okFg: '#166534',
    okNum: '#15803D',
    badBg: '#FEF2F2',
    badLine: '#FECACA',
    badFg: '#991B1B',
    badNum: '#DC2626',
    water: '#2563EB',
    waterSoft: '#E0F2FE',
    waterLine: '#BAE6FD',
    electric: '#B45309',
    electricSoft: '#FEF3C7',
    electricLine: '#FDE68A',
    onInkMuted: '#A5B0C6',
    onInkIcon: '#A5B4FC',
    onInkBadge: '#E0E7FF',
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

const css = `
.mp-root {
    background: ${C.page}; min-height: 100vh;
    padding: clamp(12px, 3vw, 32px) clamp(12px, 3vw, 32px) 64px; font-family: ${FONT}; color: ${C.ink}; box-sizing: border-box;
}
.mp-wrap { width: 100%; display: flex; flex-direction: column; gap: 20px; }

/* Hero Banner */
.mp-banner {
    background: linear-gradient(135deg, ${C.ink} 0%, #192440 100%);
    border-radius: 20px; padding: 24px 28px;
    display: flex; align-items: center; gap: 16px; flex-wrap: wrap;
    box-shadow: 0 10px 25px -10px rgba(15, 23, 42, 0.25);
}
.mp-banner-icon {
    width: 52px; height: 52px; border-radius: 14px;
    background: rgba(165, 180, 252, 0.14); border: 1px solid rgba(165, 180, 252, 0.24);
    color: ${C.onInkIcon}; display: flex; align-items: center; justify-content: center;
    font-size: 24px; flex: none;
}
.mp-banner-text { flex: 1 1 240px; min-width: 0; }
.mp-banner-title { margin: 0; font-size: 24px; font-weight: 700; color: #fff; line-height: 1.3; }
.mp-banner-sub { margin: 4px 0 0; font-size: 14px; color: ${C.onInkMuted}; }
.mp-badge-ink {
    background: rgba(99, 102, 241, 0.22); border: 1px solid rgba(165, 180, 252, 0.3);
    color: ${C.onInkBadge}; border-radius: 999px; padding: 6px 14px;
    font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; gap: 8px;
}

/* Switcher Bar */
.mp-switcher-card {
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 16px; padding: 10px;
}
.mp-tabs { max-width: 520px; width: 100%; margin: 0 auto; }

/* Sections */
.mp-section {
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 20px; padding: 24px;
}
.mp-section-head { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
.mp-section-icon {
    width: 38px; height: 38px; border-radius: 10px;
    background: ${C.primarySoft}; color: ${C.primary};
    display: flex; align-items: center; justify-content: center; font-size: 18px; flex: none;
}
.mp-section-title { margin: 0; font-size: 17px; font-weight: 700; color: ${C.ink}; }
.mp-section-sub { font-size: 12px; color: ${C.muted}; display: block; }
.mp-label { font-size: 14px; font-weight: 600; color: ${C.ink}; }

.mp-center { text-align: center; padding: 48px 0; }
.mp-empty {
    background: ${C.badBg}; color: ${C.badFg}; border: 1px solid ${C.badLine};
    border-radius: 14px; padding: 14px 16px; font-size: 14px; font-weight: 600; text-align: center;
}
.mp-upcoming {
    margin-top: 14px; padding: 12px 16px; border-radius: 12px;
    background: #FEF3C7; border: 1px solid #FDE68A; color: #92400E;
    font-size: 13px; line-height: 1.6; display: flex; align-items: flex-start; gap: 8px;
}

/* Facts Grid */
.mp-facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); gap: 14px; }
.mp-fact {
    background: ${C.sunken}; border: 1px solid ${C.line}; border-radius: 16px; padding: 16px 18px;
}
.mp-fact-k { font-size: 13px; color: ${C.muted}; margin-bottom: 6px; }
.mp-fact-v { font-size: 18px; font-weight: 700; color: ${C.ink}; }

/* Billing Type Selector Cards */
.mp-billing-modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 12px; }
.mp-billing-card {
    text-align: left; font: inherit; color: inherit; cursor: pointer;
    background: ${C.sunken}; border: 1.5px solid ${C.line}; border-radius: 16px; padding: 16px;
    display: flex; align-items: flex-start; gap: 12px;
    transition: border-color .15s, background .15s, box-shadow .15s;
}
.mp-billing-card:hover { border-color: ${C.primary}; background: ${C.card}; }
.mp-billing-card.is-active {
    border-color: ${C.primary}; background: ${C.primarySoft};
    box-shadow: 0 6px 16px -8px rgba(79, 70, 229, 0.35);
}
.mp-radio-dot {
    width: 18px; height: 18px; border-radius: 50%; border: 2px solid #CBD5E1;
    background: ${C.card}; flex: none; margin-top: 2px; box-sizing: border-box;
    transition: border .15s;
}
.mp-billing-card.is-active .mp-radio-dot { border: 5px solid ${C.primary}; }
.mp-billing-title { font-size: 15px; font-weight: 700; color: ${C.ink}; }
.mp-billing-desc { font-size: 13px; color: ${C.muted}; margin-top: 2px; line-height: 1.45; }

/* Example Box */
.mp-example-box {
    background: ${C.sunken}; border: 1px solid ${C.line}; border-radius: 16px; padding: 20px;
}
.mp-example-title { margin: 0 0 16px; font-size: 15px; font-weight: 700; text-align: center; color: ${C.ink}; }
.mp-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); gap: 14px; }
.mp-room {
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 16px; padding: 18px; text-align: center;
}
.mp-room-icon {
    width: 40px; height: 40px; border-radius: 12px;
    display: inline-flex; align-items: center; justify-content: center; font-size: 18px; margin-bottom: 10px;
}
.mp-room-line { font-size: 14px; color: ${C.muted}; }
.mp-room-money { font-size: 14px; font-weight: 600; margin-top: 6px; color: ${C.ink}; }
.mp-room-money b { font-size: 19px; color: ${C.primary}; }
.mp-note {
    margin: 16px 0 0; text-align: center; font-size: 13.5px; font-weight: 600;
    color: ${C.primarySoftText}; background: ${C.primarySoft};
    border: 1px solid ${C.primarySoftLine}; border-radius: 12px; padding: 10px 14px;
}
.mp-calc {
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 16px;
    padding: 18px 20px; max-width: 480px; margin: 0 auto; font-size: 14px; line-height: 1.95;
}
.mp-calc hr { border: 0; border-top: 1px solid ${C.line}; margin: 10px 0; }
.mp-calc-total { font-size: 17px; font-weight: 700; }

/* Effective Date Radios */
.mp-effective { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); gap: 12px; width: 100%; }
.mp-eff-option {
    border: 1.5px solid ${C.line}; border-radius: 14px; padding: 14px 16px;
    background: ${C.sunken}; transition: border-color .15s, background .15s;
}
.mp-eff-option.is-selected { border-color: ${C.primary}; background: ${C.primarySoft}; }
.mp-eff-title { font-weight: 700; font-size: 14px; color: ${C.ink}; }
.mp-eff-hint { display: block; font-size: 12.5px; color: ${C.muted}; margin-top: 4px; line-height: 1.5; }

/* Save Bar */
.mp-save {
    display: flex; justify-content: flex-end; align-items: center; gap: 12px; flex-wrap: wrap;
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 16px; padding: 16px 20px;
}
.mp-save .ant-btn-primary {
    min-width: 240px; height: 44px; font-weight: 600; color: #fff; background: ${C.primary};
    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.28);
}
.mp-save .ant-btn-primary:hover { background: ${C.primaryDeep} !important; }

.mp-root .ant-segmented .ant-segmented-item-label {
    display: flex; align-items: center; justify-content: center; min-height: 38px; font-weight: 600;
}
.mp-root button:focus-visible, .mp-root input:focus-visible,
.mp-root .ant-segmented-item-input:focus-visible + .ant-segmented-item-label {
    outline: 3px solid ${C.primarySoftLine}; outline-offset: 2px;
}
@media (max-width: 600px) {
    .mp-banner { padding: 20px; border-radius: 16px; }
    .mp-banner-title { font-size: 20px; }
    .mp-section { padding: 16px; border-radius: 16px; }
    .mp-save .ant-btn-primary { width: 100%; }
}
`;

/* ---------- Icons ---------- */
const WaterDropSvg = () => (
    <svg viewBox="0 0 1024 1024" fill="currentColor" width="1em" height="1em">
        <path d="M512 960C335.3 960 192 816.7 192 640c0-170.7 176.7-347.3 320-515.7C655.3 292.7 832 469.3 832 640c0 176.7-143.3 320-320 320zM512 213.3c-106.7 124.3-234.7 262.2-234.7 426.7 0 129.4 105.3 234.7 234.7 234.7s234.7-105.3 234.7-234.7C746.7 475.5 618.7 337.6 512 213.3z" />
    </svg>
);
const WaterDropIcon = (props) => <Icon component={WaterDropSvg} {...props} />;

/* ---------- Reusable pieces ---------- */
const Section = ({ icon, title, subtitle, children }) => (
    <section className="mp-section">
        <div className="mp-section-head">
            <span className="mp-section-icon" aria-hidden="true">
                {icon}
            </span>
            <div>
                <h2 className="mp-section-title">{title}</h2>
                {subtitle && <span className="mp-section-sub">{subtitle}</span>}
            </div>
        </div>
        {children}
    </section>
);

const CalculationExample = ({ utilityType, billingType, rate, flatRate }) => {
    const isElectric = utilityType === 'electric';
    const tone = isElectric
        ? { fg: C.electric, bg: C.electricSoft }
        : { fg: C.water, bg: C.waterSoft };
    const icon = isElectric ? <ThunderboltOutlined /> : <WaterDropIcon />;
    const unitName = isElectric ? 'หน่วย' : 'ยูนิต';
    const utilityName = isElectric ? 'ค่าไฟ' : 'ค่าน้ำ';

    const RoomBox = ({ room, used }) => (
        <div className="mp-room">
            <span
                className="mp-room-icon"
                style={{ background: tone.bg, color: tone.fg }}
                aria-hidden="true"
            >
                {icon}
            </span>
            <div className="mp-room-line">
                ห้อง {room} ใช้ไป {used} {unitName}
            </div>
            <div className="mp-room-money">
                คิดเป็น{utilityName}ที่ต้องจ่าย{' '}
                <b>฿{Number(flatRate || 0).toLocaleString()}</b>
            </div>
        </div>
    );

    if (billingType === 'flatRate') {
        return (
            <div className="mp-example-box">
                <h3 className="mp-example-title">ตัวอย่าง: การคิดค่าบริการแบบเหมาจ่าย</h3>
                <div className="mp-grid-2">
                    <RoomBox room="101" used={5} />
                    <RoomBox room="202" used={20} />
                </div>
                <p className="mp-note">
                    ไม่ว่าจะใช้น้อยหรือใช้มาก ก็จะคิดค่าบริการในอัตราเหมาจ่ายเท่ากันทุกห้อง
                </p>
            </div>
        );
    }

    const usedUnits = 25;
    const totalAmount = usedUnits * (Number(rate) || 0);

    return (
        <div className="mp-example-box" style={{ textAlign: 'center' }}>
            <h3 className="mp-example-title">ตัวอย่าง: การคิดค่าบริการตามการใช้งานจริง</h3>
            <span
                className="mp-room-icon"
                style={{ background: tone.bg, color: tone.fg }}
                aria-hidden="true"
            >
                {icon}
            </span>
            <p style={{ margin: '0 0 14px', fontSize: 14, color: C.muted }}>
                สมมติว่าห้อง 101 มีเลขมิเตอร์ก่อนหน้า <b style={{ color: C.primary }}>1,000</b>{' '}
                และเลขมิเตอร์ล่าสุด <b style={{ color: C.primary }}>1,025</b>
            </p>
            <div className="mp-calc" style={{ textAlign: 'left' }}>
                <div>
                    จำนวนที่ใช้: 1,025 − 1,000 ={' '}
                    <b style={{ color: C.okNum }}>
                        {usedUnits} {unitName}
                    </b>
                </div>
                <div>
                    อัตราค่าบริการ:{' '}
                    <b style={{ color: C.primarySoftText }}>
                        ฿{Number(rate || 0).toLocaleString()} / {unitName}
                    </b>
                </div>
                <hr />
                <span className="mp-calc-total">
                    รวมค่าบริการ: {usedUnits} × {Number(rate || 0).toLocaleString()} ={' '}
                    <span style={{ color: C.badNum }}>฿{totalAmount.toLocaleString()}</span>
                </span>
            </div>
        </div>
    );
};

export default function MetersPages() {
    const [activeUtility, setActiveUtility] = useState('electric');
    const [effective, setEffective] = useState('next');
    const [saving, setSaving] = useState(false);

    const { user, apartMentData, GetDataApartment, currentApartmentId } = persistMiddleware();
    const accountId = user?.userPayLoad?.user?.id;

    const { control, handleSubmit, reset, watch, setValue } = useForm({
        defaultValues: {
            billingType: 'perUnit',
            rate: 0,
            flatRate: 0,
        },
    });

    const { data, isLoading, refetch } = useQuery({
        queryKey: ['listMeter', accountId, currentApartmentId],
        queryFn: () => getMeters(accountId, currentApartmentId),
        enabled: !!accountId,
    });

    useEffect(() => {
        if (accountId && currentApartmentId) {
            GetDataApartment(accountId, currentApartmentId);
        }
    }, [accountId, currentApartmentId, GetDataApartment]);

    const metersData = apartMentData?.meters || data?.meters;

    useEffect(() => {
        if (metersData) {
            const currentMeter = metersData.find((m) => m.meterType === activeUtility);
            if (currentMeter) {
                reset({
                    billingType: currentMeter.billingType,
                    rate: currentMeter.rate || 0,
                    flatRate: currentMeter.flatRate || 0,
                });
            } else {
                reset({
                    billingType: activeUtility === 'electric' ? 'perUnit' : 'flatRate',
                    rate: 0,
                    flatRate: 0,
                });
            }
        }
    }, [activeUtility, metersData, reset]);

    const formValues = watch();

    const onFinish = async (formData) => {
        const { billingType, rate, flatRate } = formData;
        const payload = {
            accountId,
            apartmentId: currentApartmentId,
            effective,
            [activeUtility]:
                billingType === 'perUnit'
                    ? { billingType, rate: Number(rate) || 0 }
                    : { billingType, flatRate: Number(flatRate) || 0 },
        };

        setSaving(true);
        try {
            const res = await addMeters(payload);
            await refetch();
            await GetDataApartment(accountId, currentApartmentId);
            const when = res?.data?.effectiveLabel;
            message.success(
                `บันทึก${activeUtility === 'electric' ? 'ค่าไฟฟ้า' : 'ค่าน้ำ'}แล้ว${
                    when ? ` · มีผลกับบิลรอบ ${when} เป็นต้นไป` : ''
                }`
            );
            setEffective('next');
        } catch (error) {
            message.error(
                error?.response?.data?.message ||
                error?.message ||
                'เกิดข้อผิดพลาดในการบันทึก'
            );
        } finally {
            setSaving(false);
        }
    };

    const nextMonthLabel = (() => {
        const d = new Date();
        d.setDate(1);
        d.setMonth(d.getMonth() + 1);
        return d.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
    })();
    const thisMonthLabel = new Date().toLocaleDateString('th-TH', {
        month: 'long',
        year: 'numeric',
    });

    const fmtRate = (m) =>
        m.billingType === 'perUnit'
            ? `${Number(m.rate || 0).toLocaleString()} บาท / หน่วย`
            : m.billingType === 'flatRate'
                ? `เหมาจ่าย ${Number(m.flatRate || 0).toLocaleString()} บาท / เดือน`
                : m.otherMethodName || '-';

    const selectedBillingType = formValues.billingType;
    const currentRate = formValues.rate;
    const currentFlatRate = formValues.flatRate;
    const currentUtility = metersData?.find((m) => m.meterType === activeUtility);

    const utilityConfig = {
        electric: {
            label: 'ค่าไฟฟ้า',
            icon: <ThunderboltOutlined style={{ color: C.electric }} />,
        },
        water: {
            label: 'ค่าน้ำ',
            icon: <WaterDropIcon style={{ color: C.water }} />,
        },
    };

    const tabLabel = (key) => (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            {utilityConfig[key].icon}
            <span>{utilityConfig[key].label}</span>
        </div>
    );

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>
            <div className="mp-root">
                <div className="mp-wrap">
                    {/* PageHeader */}
                    <header className="mp-banner">
                        <div className="mp-banner-icon" aria-hidden="true">
                            <ThunderboltOutlined />
                        </div>
                        <div className="mp-banner-text">
                            <h1 className="mp-banner-title">อัตราค่าน้ำ-ไฟ</h1>
                            <p className="mp-banner-sub">
                                กำหนดอัตราคำนวณค่าน้ำและค่าไฟฟ้าสำหรับอพาร์ทเมนท์
                            </p>
                        </div>
                        <span className="mp-badge-ink">
                            {utilityConfig[activeUtility].icon}
                            <span>กำลังตั้งค่า: {utilityConfig[activeUtility].label}</span>
                        </span>
                    </header>

                    {/* Switcher Bar */}
                    <div className="mp-switcher-card">
                        <div className="mp-tabs">
                            <Segmented
                                block
                                options={[
                                    { label: tabLabel('electric'), value: 'electric' },
                                    { label: tabLabel('water'), value: 'water' },
                                ]}
                                value={activeUtility}
                                onChange={setActiveUtility}
                            />
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="mp-center">
                            <Spin size="large" />
                        </div>
                    ) : !metersData?.length ? (
                        <Section
                            icon={<FileTextOutlined />}
                            title={`อัตราปัจจุบัน (${utilityConfig[activeUtility].label})`}
                            subtitle="ข้อมูลอัตราที่ระบบใช้อ้างอิงในการคำนวณบิล"
                        >
                            <div className="mp-empty" role="status">
                                ยังไม่ได้กำหนดอัตราค่าบริการใดๆ
                            </div>
                        </Section>
                    ) : (
                        <Section
                            icon={<FileTextOutlined />}
                            title={`อัตราที่ใช้กับบิลเดือนนี้ (${utilityConfig[activeUtility].label})`}
                            subtitle={`รอบบิลปัจจุบัน: ${thisMonthLabel}`}
                        >
                            {currentUtility ? (
                                <div className="mp-facts">
                                    <div className="mp-fact">
                                        <div className="mp-fact-k">วิธีคำนวณปัจจุบัน</div>
                                        <div className="mp-fact-v">
                                            {currentUtility.billingType === 'perUnit' ? (
                                                <Tag
                                                    style={{
                                                        background: C.primarySoft,
                                                        color: C.primarySoftText,
                                                        border: `1px solid ${C.primarySoftLine}`,
                                                        borderRadius: 999,
                                                        fontSize: 13,
                                                        fontWeight: 600,
                                                        padding: '2px 12px',
                                                    }}
                                                >
                                                    คิดตามหน่วยที่ใช้
                                                </Tag>
                                            ) : (
                                                <Tag
                                                    style={{
                                                        background: C.okBg,
                                                        color: C.okFg,
                                                        border: `1px solid ${C.okFg}33`,
                                                        borderRadius: 999,
                                                        fontSize: 13,
                                                        fontWeight: 600,
                                                        padding: '2px 12px',
                                                    }}
                                                >
                                                    เหมาจ่ายรายเดือน
                                                </Tag>
                                            )}
                                        </div>
                                    </div>
                                    <div className="mp-fact">
                                        <div className="mp-fact-k">อัตราที่ใช้อยู่</div>
                                        <div className="mp-fact-v" style={{ color: C.primaryDeep }}>
                                            {fmtRate(currentUtility)}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="mp-empty" role="status">
                                    ยังไม่ได้กำหนดอัตราสำหรับ{utilityConfig[activeUtility].label}
                                </div>
                            )}

                            {currentUtility?.upcoming?.length > 0 && (
                                <div className="mp-upcoming" role="note">
                                    <CalendarOutlined style={{ marginTop: 2, flex: 'none' }} />
                                    <div>
                                        {currentUtility.upcoming.map((u) => (
                                            <div key={u.effectiveFrom}>
                                                เปลี่ยนเป็น <b>{fmtRate(u)}</b> ตั้งแต่บิลรอบ{' '}
                                                <b>{u.effectiveLabel}</b>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </Section>
                    )}

                    <Form onFinish={handleSubmit(onFinish)} layout="vertical">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                            <Section
                                icon={<SettingOutlined />}
                                title={`ตั้งค่า${utilityConfig[activeUtility].label}`}
                                subtitle="เลือกรูปแบบการคิดเงินและกรอกอัตราที่ต้องการ"
                            >
                                <Form.Item
                                    label={<span className="mp-label">เลือกวิธีการคำนวณ</span>}
                                    style={{ marginBottom: 20 }}
                                >
                                    <Controller
                                        name="billingType"
                                        control={control}
                                        render={({ field }) => (
                                            <div
                                                className="mp-billing-modes"
                                                role="radiogroup"
                                                aria-label="เลือกวิธีการคำนวณ"
                                            >
                                                <button
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={field.value === 'perUnit'}
                                                    className={`mp-billing-card${
                                                        field.value === 'perUnit' ? ' is-active' : ''
                                                    }`}
                                                    onClick={() => field.onChange('perUnit')}
                                                >
                                                    <span className="mp-radio-dot" aria-hidden="true" />
                                                    <div>
                                                        <div className="mp-billing-title">
                                                            คิดตามหน่วยที่ใช้จริง
                                                        </div>
                                                        <div className="mp-billing-desc">
                                                            คำนวณจากผลต่างเลขมิเตอร์ครั้งล่าสุดกับครั้งก่อนหน้า
                                                        </div>
                                                    </div>
                                                </button>

                                                <button
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={field.value === 'flatRate'}
                                                    className={`mp-billing-card${
                                                        field.value === 'flatRate' ? ' is-active' : ''
                                                    }`}
                                                    onClick={() => field.onChange('flatRate')}
                                                >
                                                    <span className="mp-radio-dot" aria-hidden="true" />
                                                    <div>
                                                        <div className="mp-billing-title">
                                                            เหมาจ่ายรายเดือน
                                                        </div>
                                                        <div className="mp-billing-desc">
                                                            คิดราคาเดียวต่อเดือน โดยไม่ขึ้นกับจำนวนหน่วยที่ใช้
                                                        </div>
                                                    </div>
                                                </button>
                                            </div>
                                        )}
                                    />
                                </Form.Item>

                                {selectedBillingType === 'perUnit' && (
                                    <Form.Item
                                        label={
                                            <span className="mp-label">
                                                <DollarOutlined style={{ marginRight: 6, color: C.primary }} />
                                                อัตราค่าบริการต่อหน่วย
                                            </span>
                                        }
                                        style={{ marginBottom: 20, maxWidth: 420 }}
                                    >
                                        <NumericInputControllerPage
                                            type="number"
                                            controllerName="rate"
                                            control={control}
                                            addonAfter="บาท / หน่วย"
                                            prefix="฿"
                                        />
                                    </Form.Item>
                                )}

                                {selectedBillingType === 'flatRate' && (
                                    <Form.Item
                                        label={
                                            <span className="mp-label">
                                                <DollarOutlined style={{ marginRight: 6, color: C.primary }} />
                                                ค่าบริการเหมาจ่ายรายเดือน
                                            </span>
                                        }
                                        style={{ marginBottom: 20, maxWidth: 420 }}
                                    >
                                        <NumericInputControllerPage
                                            type="number"
                                            controllerName="flatRate"
                                            control={control}
                                            addonAfter="บาท / เดือน"
                                            prefix="฿"
                                        />
                                    </Form.Item>
                                )}

                                <div className="mp-section-head" style={{ margin: '12px 0 14px' }}>
                                    <span className="mp-section-icon" aria-hidden="true">
                                        <CalculatorOutlined />
                                    </span>
                                    <div>
                                        <h3 className="mp-section-title">ตัวอย่างการคำนวณ</h3>
                                        <span className="mp-section-sub">
                                            จำลองการคิดเงินจากอัตราที่คุณกรอกด้านบน
                                        </span>
                                    </div>
                                </div>

                                <CalculationExample
                                    utilityType={activeUtility}
                                    billingType={selectedBillingType}
                                    rate={currentRate}
                                    flatRate={currentFlatRate}
                                />
                            </Section>

                            {currentUtility && (
                                <Section
                                    icon={<CalendarOutlined />}
                                    title="เริ่มใช้อัตราใหม่เมื่อไร"
                                    subtitle="เลือกรอบบิลที่จะเริ่มใช้อัตราที่ตั้งค่าใหม่"
                                >
                                    <Radio.Group
                                        className="mp-effective"
                                        value={effective}
                                        onChange={(e) => setEffective(e.target.value)}
                                    >
                                        <Radio
                                            value="next"
                                            className={`mp-eff-option${
                                                effective === 'next' ? ' is-selected' : ''
                                            }`}
                                        >
                                            <span className="mp-eff-title">
                                                บิลเดือนหน้า ({nextMonthLabel}) — แนะนำ
                                            </span>
                                            <span className="mp-eff-hint">
                                                บิลเดือนนี้และบิลที่ออกย้อนหลังยังใช้อัตราเดิม ผู้เช่าไม่โดนเปลี่ยนกลางรอบ
                                            </span>
                                        </Radio>

                                        <Radio
                                            value="current"
                                            className={`mp-eff-option${
                                                effective === 'current' ? ' is-selected' : ''
                                            }`}
                                        >
                                            <span className="mp-eff-title">
                                                บิลเดือนนี้ ({thisMonthLabel})
                                            </span>
                                            <span className="mp-eff-hint">
                                                ใช้เมื่อตั้งค่าผิดและยังไม่ได้ออกบิลเดือนนี้ — บิลที่ออกไปแล้วไม่เปลี่ยน
                                            </span>
                                        </Radio>
                                    </Radio.Group>
                                </Section>
                            )}

                            <div className="mp-save">
                                <span style={{ fontSize: 13, color: C.muted, marginRight: 'auto' }}>
                                    กำลังแก้ไข: <b>{utilityConfig[activeUtility].label}</b>
                                </span>
                                <Button
                                    type="primary"
                                    htmlType="submit"
                                    icon={<SaveOutlined />}
                                    loading={saving}
                                >
                                    บันทึกการตั้งค่า{utilityConfig[activeUtility].label}
                                </Button>
                            </div>
                        </div>
                    </Form>
                </div>
            </div>
        </ConfigProvider>
    );
}