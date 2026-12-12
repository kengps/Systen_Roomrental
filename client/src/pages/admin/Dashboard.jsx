import {
    BarChartOutlined,
    CheckCircleFilled,
    CheckSquareOutlined,
    ClockCircleOutlined,
    HomeOutlined,
    LineChartOutlined,
    PieChartOutlined,
    ProfileOutlined,
    ThunderboltOutlined,
    ToolOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
    Alert,
    Button,
    ConfigProvider,
    Empty,
    Segmented,
    Skeleton,
} from 'antd';
import {
    ArcElement,
    BarElement,
    CategoryScale,
    Chart as ChartJS,
    Filler,
    Legend,
    LineElement,
    LinearScale,
    PointElement,
    Tooltip as ChartTooltip,
} from 'chart.js';
import dayjs from 'dayjs';
import React, { useMemo, useState } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { useNavigate } from 'react-router-dom';
import ChangeTag from '../../components/common/ChangeTag';
import { getDashboardSummary } from '../../service/api/dashboard';
import persistMiddleware from '../../service/zustand/middleware/persistMiddleware';
import ReportSection from './components/dashboard/ReportSection';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    ArcElement,
    Filler,
    ChartTooltip,
    Legend
);

const C = {
    ink: '#0F172A',
    page: '#F4F5F9',
    card: '#FFFFFF',
    line: '#E6E8F0',
    muted: '#5B6478',
    sunken: '#F7F8FC',
    primary: '#4F46E5',
    primarySoft: '#EEF0FF',
    primarySoftLine: '#C7CCF5',
    primarySoftText: '#3730A3',
    okBg: '#DCFCE7',
    okFg: '#166534',
    okNum: '#15803D',
    badBg: '#FFE4E9',
    badNum: '#BE123C',
};

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const theme = {
    token: {
        colorPrimary: C.primary,
        borderRadius: 12,
        fontFamily: FONT,
        controlHeight: 40,
    },
};

const THAI_MONTHS = [
    '',
    'มกราคม',
    'กุมภาพันธ์',
    'มีนาคม',
    'เมษายน',
    'พฤษภาคม',
    'มิถุนายน',
    'กรกฎาคม',
    'สิงหาคม',
    'กันยายน',
    'ตุลาคม',
    'พฤศจิกายน',
    'ธันวาคม',
];

const baht = (n) => (Number(n) || 0).toLocaleString('th-TH');

/* ------------------------------------------------------------------ */
/* Mock Data (รอผูกฟิลด์จริงจาก API ในอนาคต)                           */
/* ------------------------------------------------------------------ */
const MOCK_SUMMARY_BY_PERIOD = {
    '2026-12': {
        period: { month: 12, year: 2569 },
        rooms: { total: 30, occupied: 13, vacant: 17 },
        bills: {
            issued: 0,
            expected: 13,
            billedAmount: 20000,
            collectedAmount: 0,
            previous: { billedAmount: 20000 },
        },
        pendingSlips: {
            count: 1,
            items: [
                {
                    paymentId: 'mock-slip-201',
                    roomNumber: '201',
                    tenantName: 'สมคิด โต้แต่นึก',
                    amount: 4325,
                    date: '2026-12-11T22:44:00+07:00',
                },
            ],
        },
        outstanding: { count: 4, amount: 16110 },
        sparklines: {
            occupancy: [37, 40, 40, 43, 43, 43],
            outstanding: [19400, 17850, 18200, 15400, 16900, 16110],
            slips: [4, 2, 3, 1, 2, 1],
            collected: [18200, 19500, 17800, 20400, 18805, 0],
        },
        trendLabels: ['ก.ค. 69', 'ส.ค. 69', 'ก.ย. 69', 'ต.ค. 69', 'พ.ย. 69', 'ธ.ค. 69'],
        trendBilled: [19500, 21000, 19000, 22000, 18805, 20000],
        trendCollected: [18200, 19500, 17800, 20400, 18805, 7915],
        trendUnpaid: [1300, 1500, 1200, 1600, 0, 12085],
        revenueBreakdown: {
            labels: ['ค่าเช่าห้อง', 'ค่าไฟฟ้า', 'ค่าน้ำประปา', 'บริการเสริม'],
            values: [12800, 4650, 1650, 900],
            colors: ['#4F46E5', '#0284C7', '#10B981', '#F59E0B'],
        },
        floors: [
            { floor: 1, occupied: 5, vacant: 5, total: 10 },
            { floor: 2, occupied: 5, vacant: 5, total: 10 },
            { floor: 3, occupied: 3, vacant: 7, total: 10 },
        ],
        overdueBills: [
            { id: 'ov-1', room: '104', tenant: 'มานี ใจดี', amount: 4250, daysLate: 6 },
            { id: 'ov-2', room: '201', tenant: 'สมคิด โต้แต่นึก', amount: 4325, daysLate: 4 },
            { id: 'ov-3', room: '208', tenant: 'วิชัย รุ่งเรือง', amount: 3980, daysLate: 3 },
            { id: 'ov-4', room: '302', tenant: 'กัญญา สุขใจ', amount: 3555, daysLate: 2 },
        ],
        maintenance: [
            { id: 'mt-1', room: '105', title: 'แอร์ไม่เย็น / น้ำหยด', status: 'กำลังซ่อม' },
            { id: 'mt-2', room: '204', title: 'ก๊อกน้ำอ่างล้างหน้าหลวม', status: 'รอคิวช่าง' },
            { id: 'mt-3', room: '306', title: 'หลอดไฟระเบียงขาด', status: 'รออะไหล่' },
        ],
    },
    '2026-11': {
        period: { month: 11, year: 2569 },
        rooms: { total: 30, occupied: 13, vacant: 17 },
        bills: {
            issued: 13,
            expected: 13,
            billedAmount: 18805,
            collectedAmount: 18805,
            previous: { billedAmount: 22000 },
        },
        pendingSlips: { count: 0, items: [] },
        outstanding: { count: 0, amount: 0 },
        sparklines: {
            occupancy: [37, 40, 40, 43, 43, 43],
            outstanding: [19400, 17850, 18200, 15400, 16900, 0],
            slips: [4, 2, 3, 1, 2, 0],
            collected: [18200, 19500, 17800, 20400, 18805, 18805],
        },
        trendLabels: ['ก.ค. 69', 'ส.ค. 69', 'ก.ย. 69', 'ต.ค. 69', 'พ.ย. 69', 'ธ.ค. 69'],
        trendBilled: [19500, 21000, 19000, 22000, 18805, 20000],
        trendCollected: [18200, 19500, 17800, 20400, 18805, 7915],
        trendUnpaid: [1300, 1500, 1200, 1600, 0, 12085],
        revenueBreakdown: {
            labels: ['ค่าเช่าห้อง', 'ค่าไฟฟ้า', 'ค่าน้ำประปา', 'บริการเสริม'],
            values: [12200, 4120, 1585, 900],
            colors: ['#4F46E5', '#0284C7', '#10B981', '#F59E0B'],
        },
        floors: [
            { floor: 1, occupied: 5, vacant: 5, total: 10 },
            { floor: 2, occupied: 5, vacant: 5, total: 10 },
            { floor: 3, occupied: 3, vacant: 7, total: 10 },
        ],
        overdueBills: [],
        maintenance: [
            { id: 'mt-1', room: '105', title: 'แอร์ไม่เย็น / น้ำหยด', status: 'กำลังซ่อม' },
            { id: 'mt-2', room: '204', title: 'ก๊อกน้ำอ่างล้างหน้าหลวม', status: 'รอคิวช่าง' },
            { id: 'mt-3', room: '306', title: 'หลอดไฟระเบียงขาด', status: 'รออะไหล่' },
        ],
    },
};

const Sparkline = ({ data = [], color = C.primary }) => {
    const chartData = {
        labels: data.map((_, i) => `จุดที่ ${i + 1}`),
        datasets: [
            {
                data,
                borderColor: color,
                backgroundColor: `${color}20`,
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 3,
                tension: 0.35,
                fill: true,
            },
        ],
    };
    const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: { x: { display: false }, y: { display: false } },
    };
    return (
        <div className="h-8 w-20 shrink-0 sm:h-9 sm:w-24">
            <Line data={chartData} options={options} />
        </div>
    );
};

const SectionTitle = ({ children, action }) => (
    <div className="mb-3.5 flex items-center justify-between gap-3">
        <h2 className="m-0 flex items-center gap-2 text-[15px] font-bold text-[#0F172A] sm:text-base">
            {children}
        </h2>
        {action}
    </div>
);

const Kpi = ({ label, value, unit, sub, color = C.ink, sparkData, sparkColor, change }) => (
    <div className="flex min-w-0 flex-col justify-between gap-1.5 rounded-2xl border border-[#E6E8F0] bg-white p-3.5 sm:p-[18px]">
        <div className="flex items-start justify-between gap-2">
            <span className="truncate text-xs font-medium text-[#5B6478] sm:text-sm">
                {label}
            </span>
            {sparkData && <Sparkline data={sparkData} color={sparkColor || color} />}
        </div>
        <div className="flex flex-wrap items-baseline gap-1.5">
            <span
                className="text-xl font-bold leading-tight tabular-nums sm:text-[26px]"
                style={{ color }}
            >
                {value}
            </span>
            {unit && <span className="text-xs text-[#5B6478] sm:text-sm">{unit}</span>}
        </div>
        <span className="truncate text-xs text-[#5B6478] sm:text-[13px]">{sub}</span>
        {change}
    </div>
);

const Step = ({ n, title, sub, state, icon, onClick }) => {
    const done = state === 'done';
    const now = state === 'now';

    const cardCls = done
        ? 'border-[#E6E8F0] bg-[#F7F8FC]'
        : now
            ? 'border-[#C7CCF5] bg-[#EEF0FF]'
            : 'border-[#E6E8F0] bg-white';

    const badgeCls = done
        ? 'bg-[#DCFCE7] text-[#166534]'
        : now
            ? 'bg-[#4F46E5] text-white'
            : 'bg-[#F7F8FC] text-[#5B6478]';

    return (
        <li className="min-w-0">
            <button
                type="button"
                onClick={onClick}
                className={`flex w-full cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors hover:border-[#4F46E5] sm:p-4 ${cardCls}`}
            >
                <span
                    aria-hidden="true"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${badgeCls}`}
                >
                    {done ? <CheckCircleFilled /> : n}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A] sm:text-[15px]">
                        <span className="shrink-0">{icon}</span>
                        <span className="truncate">{title}</span>
                    </span>
                    <span className="text-xs text-[#5B6478] sm:text-[13px]">
                        {done ? `เสร็จแล้ว · ${sub}` : sub}
                    </span>
                </span>
            </button>
        </li>
    );
};

/**
 * หน้า "ภาพรวม" ของแอดมิน (/admin/dashboard)
 * - คงการเรียก getDashboardSummary และ ReportSection ตามจริง
 * - แสดงข้อมูล Mock ชั่วคราวในส่วนที่ยังไม่เชื่อมฟิลด์ครบ เพื่อให้แสดงกราฟ/ชาร์ตและข้อมูลตัวอย่างได้ทันที
 */
const Dashboard = () => {
    const navigate = useNavigate();
    const { currentApartmentId, apartmentData } = persistMiddleware();
    const apartmentName = apartmentData?.result?.apartmentName || 'เรืองมณี อพาร์ทเมนท์';

    const [selectedPeriodKey, setSelectedPeriodKey] = useState('2026-12');
    const [chartType, setChartType] = useState('bar');
    const [opsTab, setOpsTab] = useState('slips');

    // ยังคงเรียก API จริงตามเดิม (ไม่บล็อกการแสดงผล mock)
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['dashboardSummary', currentApartmentId],
        queryFn: () => getDashboardSummary(currentApartmentId),
        enabled: !!currentApartmentId,
        refetchInterval: 60_000,
    });

    // ใช้ mock เป็นหลักชั่วคราว (สามารถสลับรอบบิลทดสอบได้)
    const s = MOCK_SUMMARY_BY_PERIOD[selectedPeriodKey] || MOCK_SUMMARY_BY_PERIOD['2026-12'];
    const period = s ? `${THAI_MONTHS[s.period.month]} ${s.period.year}` : '';

    const rooms = s?.rooms || { total: 0, occupied: 0, vacant: 0 };
    const occupancy = rooms.total ? Math.round((rooms.occupied / rooms.total) * 100) : 0;
    const bills = s?.bills || {
        issued: 0,
        expected: 0,
        billedAmount: 0,
        collectedAmount: 0,
    };
    const pending = s?.pendingSlips || { count: 0, items: [] };
    const outstanding = s?.outstanding || { count: 0, amount: 0 };

    const billsDone = bills.expected > 0 && bills.issued >= bills.expected;
    const slipsDone = bills.issued > 0 && pending.count === 0;

    const trendChartData = useMemo(() => {
        const isArea = chartType === 'area';
        const isBar = chartType === 'bar';

        const series = [
            {
                label: 'ยอดออกบิล',
                data: s.trendBilled,
                hex: '#4F46E5',
                areaAlpha: 0.12,
                order: 3, // อยู่ล่างสุด ไม่ทับเส้นอื่น
            },
            {
                label: 'เก็บได้จริง',
                data: s.trendCollected,
                hex: '#16A34A',
                areaAlpha: 0.18,
                order: 2,
            },
            {
                label: 'ค้างชำระ',
                data: s.trendUnpaid,
                hex: '#F43F5E',
                areaAlpha: 0.22,
                order: 1, // อยู่บนสุด
            },
        ];

        const toRgba = (hex, alpha) => {
            const clean = hex.replace('#', '');
            const r = parseInt(clean.slice(0, 2), 16);
            const g = parseInt(clean.slice(2, 4), 16);
            const b = parseInt(clean.slice(4, 6), 16);
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        };

        return {
            labels: s.trendLabels,
            datasets: series.map(({ label, data, hex, areaAlpha, order }) => ({
                label,
                data,
                order,
                borderColor: isBar ? 'transparent' : hex,
                borderWidth: isBar ? 0 : 2,
                backgroundColor: isArea
                    ? toRgba(hex, areaAlpha)
                    : isBar
                        ? toRgba(hex, 0.78)
                        : hex,
                borderRadius: 6,
                fill: isArea,
                tension: 0.35,
                pointRadius: isBar ? 0 : 3,
                pointHoverRadius: 5,
                pointBackgroundColor: '#FFFFFF',
                pointBorderColor: hex,
                pointBorderWidth: 2,
            })),
        };
    }, [s, chartType]);

    const trendChartOptions = useMemo(
        () => ({
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8 } },
                tooltip: {
                    callbacks: {
                        label: (ctx) => `${ctx.dataset.label}: ฿${baht(ctx.parsed.y)}`,
                    },
                },
            },
            scales: {
                x: { grid: { display: false } },
                y: {
                    border: { display: false },
                    ticks: {
                        callback: (val) => `฿${baht(val)}`,
                    },
                },
            },
        }),
        []
    );

    const breakdownChartData = useMemo(
        () => ({
            labels: s.revenueBreakdown.labels,
            datasets: [
                {
                    data: s.revenueBreakdown.values,
                    backgroundColor: s.revenueBreakdown.colors,
                    borderWidth: 0,
                    hoverOffset: 4,
                },
            ],
        }),
        [s]
    );

    const breakdownTotal = useMemo(
        () => s.revenueBreakdown.values.reduce((sum, n) => sum + n, 0),
        [s]
    );

    const breakdownOptions = useMemo(
        () => ({
            responsive: true,
            maintainAspectRatio: false,
            cutout: '66%',
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (ctx) => `${ctx.label}: ฿${baht(ctx.parsed)}`,
                    },
                },
            },
        }),
        []
    );

    return (
        <ConfigProvider theme={theme}>
            <div
                style={{ fontFamily: FONT }}
                className="flex w-full flex-col gap-4 text-[#0F172A] sm:gap-6"
            >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                    <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="m-0 text-2xl font-bold text-[#0F172A] sm:text-[26px]">
                                ภาพรวม
                            </h1>
                            <span className="rounded-full border border-[#C7CCF5] bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#3730A3]">
                                ข้อมูลจำลอง (Mock Preview)
                            </span>
                        </div>
                        <p className="m-0 text-xs text-[#5B6478] sm:text-sm">
                            {[apartmentName, period && `รอบบิล ${period}`]
                                .filter(Boolean)
                                .join(' · ') || 'สรุปสถานะหอพัก'}
                        </p>
                    </div>

                    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                        <Segmented
                            value={selectedPeriodKey}
                            onChange={setSelectedPeriodKey}
                            options={[
                                { label: 'ธ.ค. 69', value: '2026-12' },
                                { label: 'พ.ย. 69', value: '2026-11' },
                            ]}
                            className="bg-white"
                        />
                        <Button
                            onClick={() => navigate('/setting/unitMeter')}
                            className="!flex-1 !border-[#C7CCF5] !bg-[#EEF0FF] !font-semibold !text-[#3730A3] hover:!bg-[#E0E4FF] sm:!flex-initial"
                        >
                            จดมิเตอร์
                        </Button>
                        <Button
                            type="primary"
                            onClick={() => navigate('/apartment/billing')}
                            className="!flex-1 !font-semibold sm:!flex-initial"
                        >
                            ออกบิลเดือนนี้
                        </Button>
                    </div>
                </div>

                {!currentApartmentId && (
                    <Alert
                        type="info"
                        showIcon
                        message="ยังไม่ได้เลือกอพาร์ทเมนท์ (กำลังแสดงข้อมูลตัวอย่าง)"
                        description="สามารถเลือกอพาร์ทเมนท์จากเมนูด้านซ้ายได้ตามปกติ"
                    />
                )}

                {isError && (
                    <Alert
                        type="warning"
                        showIcon
                        message="โหลดข้อมูล API ไม่สำเร็จ (กำลังแสดงข้อมูล Mock ชั่วคราว)"
                        description={error?.response?.data?.message || error?.message}
                        action={
                            <Button size="small" onClick={() => refetch()}>
                                ลองใหม่
                            </Button>
                        }
                    />
                )}

                {isLoading && currentApartmentId ? (
                    <Skeleton active paragraph={{ rows: 8 }} />
                ) : s ? (
                    <>
                        {/* 4 KPI Cards */}
                        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
                            <Kpi
                                label="อัตราเข้าพัก"
                                value={`${occupancy}%`}
                                sub={`${rooms.occupied} จาก ${rooms.total} ห้อง`}
                                sparkData={s.sparklines?.occupancy}
                                sparkColor={C.primary}
                            />
                            <Kpi
                                label="ยอดค้างชำระ"
                                value={baht(outstanding.amount)}
                                unit="บาท"
                                sub={`${outstanding.count} บิลยังไม่ชำระครบ`}
                                color={outstanding.amount > 0 ? C.badNum : C.ink}
                                sparkData={s.sparklines?.outstanding}
                                sparkColor={C.badNum}
                            />
                            <Kpi
                                label="สลิปรอตรวจ"
                                value={pending.count}
                                unit="รายการ"
                                sub={
                                    pending.items[0]
                                        ? `ล่าสุด ${dayjs(pending.items[0].date).format(
                                            'DD/MM HH:mm'
                                        )}`
                                        : 'ไม่มีรายการค้าง'
                                }
                                color={pending.count > 0 ? C.primary : C.ink}
                                sparkData={s.sparklines?.slips}
                                sparkColor={C.primary}
                            />
                            <Kpi
                                label="เก็บได้เดือนนี้"
                                value={baht(bills.collectedAmount)}
                                unit="บาท"
                                sub={`จากยอดบิล ${baht(bills.billedAmount)} บาท`}
                                color={C.okNum}
                                sparkData={s.sparklines?.collected}
                                sparkColor={C.okNum}
                                change={
                                    bills.previous ? (
                                        <span className="flex flex-wrap items-center gap-1.5 text-xs text-[#5B6478]">
                                            <span>ยอดบิลเทียบเดือนก่อน</span>
                                            <ChangeTag
                                                cur={bills.billedAmount}
                                                prev={bills.previous.billedAmount}
                                                kind="income"
                                                unit="บาท"
                                                showDiff={false}
                                                size={11}
                                            />
                                        </span>
                                    ) : null
                                }
                            />
                        </div>

                        {/* Monthly Workflow Steps */}
                        <section
                            aria-labelledby="db-steps-h"
                            className="min-w-0 rounded-2xl border border-[#E6E8F0] bg-white p-4 sm:rounded-[20px] sm:p-6"
                        >
                            <SectionTitle>
                                <span id="db-steps-h">งานประจำเดือนนี้</span>
                            </SectionTitle>
                            <ol className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-3">
                                <Step
                                    n="1"
                                    icon={<ThunderboltOutlined />}
                                    title="จดมิเตอร์น้ำ-ไฟ"
                                    sub="บันทึกเลขมิเตอร์ก่อนออกบิล"
                                    state={bills.issued > 0 ? 'done' : 'now'}
                                    onClick={() => navigate('/setting/unitMeter')}
                                />
                                <Step
                                    n="2"
                                    icon={<ProfileOutlined />}
                                    title="ออกบิล"
                                    sub={`ออกแล้ว ${bills.issued}/${bills.expected} ห้อง`}
                                    state={
                                        billsDone
                                            ? 'done'
                                            : bills.issued > 0 || bills.expected > 0
                                                ? 'now'
                                                : 'todo'
                                    }
                                    onClick={() => navigate('/apartment/billing')}
                                />
                                <Step
                                    n="3"
                                    icon={<CheckSquareOutlined />}
                                    title="ตรวจสลิปและออกใบเสร็จ"
                                    sub={
                                        pending.count > 0
                                            ? `รอตรวจ ${pending.count} รายการ`
                                            : 'ไม่มีสลิปรอตรวจ'
                                    }
                                    state={
                                        slipsDone
                                            ? 'done'
                                            : pending.count > 0
                                                ? 'now'
                                                : 'todo'
                                    }
                                    onClick={() => navigate('/apartment/payment')}
                                />
                            </ol>
                        </section>

                        {/* Charts Section: Trend + Revenue Breakdown */}
                        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-6">
                            <section className="min-w-0 rounded-2xl border border-[#E6E8F0] bg-white p-4 sm:rounded-[20px] sm:p-6 xl:col-span-8">
                                <SectionTitle
                                    action={
                                        <Segmented
                                            size="small"
                                            value={chartType}
                                            onChange={setChartType}
                                            options={[
                                                {
                                                    label: (
                                                        <span className="inline-flex items-center gap-1">
                                                            <BarChartOutlined />
                                                            <span className="hidden sm:inline">
                                                                แท่ง
                                                            </span>
                                                        </span>
                                                    ),
                                                    value: 'bar',
                                                },
                                                {
                                                    label: (
                                                        <span className="inline-flex items-center gap-1">
                                                            <LineChartOutlined />
                                                            <span className="hidden sm:inline">
                                                                เส้น
                                                            </span>
                                                        </span>
                                                    ),
                                                    value: 'line',
                                                },
                                                {
                                                    label: (
                                                        <span className="inline-flex items-center gap-1">
                                                            <PieChartOutlined />
                                                            <span className="hidden sm:inline">
                                                                พื้นที่
                                                            </span>
                                                        </span>
                                                    ),
                                                    value: 'area',
                                                },
                                            ]}
                                        />
                                    }
                                >
                                    <span>แนวโน้มยอดออกบิล vs เก็บได้จริง</span>
                                </SectionTitle>

                                <div className="h-64 w-full sm:h-72">
                                    {chartType === 'bar' ? (
                                        <Bar
                                            data={trendChartData}
                                            options={trendChartOptions}
                                        />
                                    ) : (
                                        <Line
                                            data={trendChartData}
                                            options={trendChartOptions}
                                        />
                                    )}
                                </div>
                            </section>

                            <section className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#E6E8F0] bg-white p-4 sm:rounded-[20px] sm:p-6 xl:col-span-4">
                                <div>
                                    <SectionTitle>
                                        <span>สัดส่วนโครงสร้างรายได้</span>
                                    </SectionTitle>
                                    <div className="relative mx-auto h-48 w-48 sm:h-52 sm:w-52">
                                        <Doughnut
                                            data={breakdownChartData}
                                            options={breakdownOptions}
                                        />
                                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                                            <span className="text-[11px] text-[#5B6478]">
                                                รวมรอบนี้
                                            </span>
                                            <span className="text-base font-bold text-[#0F172A] tabular-nums">
                                                ฿{baht(breakdownTotal)}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-4 flex flex-col gap-2">
                                    {s.revenueBreakdown.labels.map((label, idx) => {
                                        const val = s.revenueBreakdown.values[idx] || 0;
                                        const pct = breakdownTotal
                                            ? Math.round((val / breakdownTotal) * 100)
                                            : 0;
                                        return (
                                            <div
                                                key={label}
                                                className="flex items-center justify-between gap-2 rounded-xl bg-[#F7F8FC] px-3 py-2 text-xs sm:text-[13px]"
                                            >
                                                <span className="flex items-center gap-2 font-medium text-[#0F172A]">
                                                    <span
                                                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                                                        style={{
                                                            backgroundColor:
                                                                s.revenueBreakdown.colors[idx],
                                                        }}
                                                    />
                                                    {label}
                                                </span>
                                                <span className="font-semibold text-[#0F172A] tabular-nums">
                                                    ฿{baht(val)}{' '}
                                                    <span className="font-normal text-[#5B6478]">
                                                        ({pct}%)
                                                    </span>
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        </div>

                        {/* Operational Queue + Room Status & Floors */}
                        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-6">
                            <section
                                aria-labelledby="db-slips-h"
                                className="min-w-0 rounded-2xl border border-[#E6E8F0] bg-white p-4 sm:rounded-[20px] sm:p-6 xl:col-span-8"
                            >
                                <SectionTitle
                                    action={
                                        <div className="flex items-center gap-2">
                                            <Segmented
                                                size="small"
                                                value={opsTab}
                                                onChange={setOpsTab}
                                                options={[
                                                    {
                                                        label: `สลิปรอตรวจ (${pending.items.length})`,
                                                        value: 'slips',
                                                    },
                                                    {
                                                        label: `ค้างชำระ (${s.overdueBills?.length || 0})`,
                                                        value: 'overdue',
                                                    },
                                                ]}
                                            />
                                            <Button
                                                type="link"
                                                onClick={() => navigate('/apartment/payment')}
                                                className="!p-0 !font-semibold"
                                            >
                                                ดูทั้งหมด
                                            </Button>
                                        </div>
                                    }
                                >
                                    <span id="db-slips-h">
                                        {opsTab === 'slips'
                                            ? 'สลิปรอตรวจสอบ'
                                            : 'บิลค้างชำระ'}
                                    </span>
                                </SectionTitle>

                                {opsTab === 'slips' ? (
                                    pending.items.length === 0 ? (
                                        <Empty
                                            description="ไม่มีสลิปรอตรวจ"
                                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                                        />
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full min-w-[460px] border-collapse text-left text-sm">
                                                <thead>
                                                <tr className="border-b border-[#E6E8F0] text-xs font-semibold text-[#5B6478]">
                                                    <th className="px-2 py-2.5">ห้อง</th>
                                                    <th className="px-2 py-2.5">ผู้เช่า</th>
                                                    <th className="px-2 py-2.5 text-right">
                                                        ยอดโอน
                                                    </th>
                                                    <th className="px-2 py-2.5">ส่งเมื่อ</th>
                                                    <th className="px-2 py-2.5 text-right">
                                                        จัดการ
                                                    </th>
                                                </tr>
                                                </thead>
                                                <tbody>
                                                {pending.items.map((p) => (
                                                    <tr
                                                        key={p.paymentId}
                                                        className="border-b border-[#E6E8F0] last:border-b-0"
                                                    >
                                                        <td className="px-2 py-3 font-semibold text-[#0F172A]">
                                                            {p.roomNumber || '-'}
                                                        </td>
                                                        <td className="px-2 py-3 text-[#0F172A]">
                                                            {p.tenantName || '-'}
                                                        </td>
                                                        <td className="px-2 py-3 text-right font-semibold text-[#0F172A] tabular-nums">
                                                            {baht(p.amount)}
                                                        </td>
                                                        <td className="px-2 py-3 text-xs text-[#5B6478]">
                                                            {p.date
                                                                ? dayjs(p.date).format(
                                                                    'DD/MM/YYYY HH:mm'
                                                                )
                                                                : '-'}
                                                        </td>
                                                        <td className="px-2 py-3 text-right">
                                                            <Button
                                                                size="small"
                                                                onClick={() =>
                                                                    navigate(
                                                                        `/apartment/payment/${p.paymentId}`
                                                                    )
                                                                }
                                                                className="!h-8 !border-[#C7CCF5] !bg-[#EEF0FF] !px-3 !font-semibold !text-[#3730A3] hover:!bg-[#E0E4FF]"
                                                            >
                                                                ตรวจ
                                                            </Button>
                                                        </td>
                                                    </tr>
                                                ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )
                                ) : (s.overdueBills || []).length === 0 ? (
                                    <Empty
                                        description="ไม่มีบิลค้างชำระ"
                                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                                    />
                                ) : (
                                    <div className="flex flex-col gap-2">
                                        {s.overdueBills.map((item) => (
                                            <div
                                                key={item.id}
                                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E8F0] bg-[#F7F8FC] px-3.5 py-2.5 text-sm"
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-bold text-[#0F172A] ring-1 ring-[#E6E8F0]">
                                                        ห้อง {item.room}
                                                    </span>
                                                    <span className="font-medium text-[#0F172A]">
                                                        {item.tenant}
                                                    </span>
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FFE4E9] px-2 py-0.5 text-[11px] font-semibold text-[#BE123C]">
                                                        <ClockCircleOutlined />
                                                        เกิน {item.daysLate} วัน
                                                    </span>
                                                </div>
                                                <span className="font-bold text-[#BE123C] tabular-nums">
                                                    ฿{baht(item.amount)}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Maintenance Preview */}
                                {(s.maintenance || []).length > 0 && (
                                    <div className="mt-5 border-t border-[#E6E8F0] pt-4">
                                        <div className="mb-2.5 flex items-center justify-between">
                                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] sm:text-sm">
                                                <ToolOutlined className="text-[#4F46E5]" />
                                                งานแจ้งซ่อม ({s.maintenance.length} รายการ)
                                            </span>
                                            <Button
                                                type="link"
                                                size="small"
                                                onClick={() => navigate('/apartment/repair')}
                                                className="!p-0 !text-xs !font-semibold"
                                            >
                                                ดูทั้งหมด
                                            </Button>
                                        </div>
                                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                            {s.maintenance.map((m) => (
                                                <div
                                                    key={m.id}
                                                    className="rounded-xl border border-[#E6E8F0] bg-[#F7F8FC] p-2.5 text-xs"
                                                >
                                                    <div className="flex items-center justify-between gap-1 font-semibold text-[#0F172A]">
                                                        <span>ห้อง {m.room}</span>
                                                        <span className="rounded-full bg-[#EEF0FF] px-2 py-0.5 text-[10px] text-[#3730A3]">
                                                            {m.status}
                                                        </span>
                                                    </div>
                                                    <div className="mt-1 truncate text-[#5B6478]">
                                                        {m.title}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </section>

                            <section
                                aria-labelledby="db-rooms-h"
                                className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#E6E8F0] bg-white p-4 sm:rounded-[20px] sm:p-6 xl:col-span-4"
                            >
                                <div>
                                    <SectionTitle>
                                        <span id="db-rooms-h">สถานะห้องพัก</span>
                                    </SectionTitle>
                                    <div
                                        role="img"
                                        aria-label={`มีผู้เช่า ${rooms.occupied} ห้อง ว่าง ${rooms.vacant} ห้อง`}
                                        className="mb-3.5 flex h-3 w-full overflow-hidden rounded-full bg-[#F7F8FC]"
                                    >
                                        <div
                                            className="bg-[#4F46E5]"
                                            style={{ width: `${occupancy}%` }}
                                        />
                                        <div className="flex-1 bg-[#DCFCE7]" />
                                    </div>

                                    <div className="flex flex-col gap-2.5 text-sm">
                                        <div className="flex items-center justify-between">
                                            <span className="flex items-center gap-2 text-[#5B6478]">
                                                <span className="h-2.5 w-2.5 rounded-sm bg-[#4F46E5]" />
                                                มีผู้เช่า
                                            </span>
                                            <strong className="text-[#0F172A] tabular-nums">
                                                {rooms.occupied} ห้อง
                                            </strong>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="flex items-center gap-2 text-[#5B6478]">
                                                <span className="h-2.5 w-2.5 rounded-sm border border-[#15803D] bg-[#DCFCE7]" />
                                                ว่าง
                                            </span>
                                            <strong className="text-[#0F172A] tabular-nums">
                                                {rooms.vacant} ห้อง
                                            </strong>
                                        </div>
                                    </div>

                                    {/* Floor Breakdown */}
                                    {(s.floors || []).length > 0 && (
                                        <div className="mt-4 flex flex-col gap-2 border-t border-[#E6E8F0] pt-3.5">
                                            <span className="text-xs font-semibold text-[#5B6478]">
                                                แยกตามชั้น
                                            </span>
                                            {s.floors.map((f) => {
                                                const pct = f.total
                                                    ? Math.round((f.occupied / f.total) * 100)
                                                    : 0;
                                                return (
                                                    <div key={f.floor} className="text-xs">
                                                        <div className="mb-1 flex justify-between text-[#5B6478]">
                                                            <span className="font-medium text-[#0F172A]">
                                                                ชั้น {f.floor}
                                                            </span>
                                                            <span className="tabular-nums">
                                                                เช่า {f.occupied}/{f.total} ({pct}%)
                                                            </span>
                                                        </div>
                                                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F7F8FC]">
                                                            <div
                                                                className="h-full rounded-full bg-[#4F46E5]"
                                                                style={{ width: `${pct}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                <Button
                                    block
                                    icon={<HomeOutlined />}
                                    onClick={() => navigate('/admin/dashboard/listroom')}
                                    className="mt-5 !border-[#C7CCF5] !bg-[#EEF0FF] !font-semibold !text-[#3730A3] hover:!bg-[#E0E4FF]"
                                >
                                    ไปหน้าห้องพัก
                                </Button>
                            </section>
                        </div>

                        {/* ReportSection API */}
                        <ReportSection
                            apartmentId={currentApartmentId}
                            apartmentName={apartmentName}
                            C={C}
                        />
                    </>
                ) : null}
            </div>
        </ConfigProvider>
    );
};

export default Dashboard;