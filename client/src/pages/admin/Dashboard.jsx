import {
    CheckCircleFilled,
    CheckSquareOutlined,
    HomeOutlined,
    ProfileOutlined,
    ThunderboltOutlined,
} from '@ant-design/icons';
import {useQuery} from '@tanstack/react-query';
import {Alert, Button, ConfigProvider, Empty, Skeleton} from 'antd';
import dayjs from 'dayjs';
import React from 'react';
import {useNavigate} from 'react-router-dom';
import {getDashboardSummary} from '../../service/api/dashboard';
import persistMiddleware from '../../service/zustand/middleware/persistMiddleware';
import ReportSection from './components/dashboard/ReportSection';
import ChangeTag from '../../components/common/ChangeTag';

/* ------------------------------------------------------------------ */
/* Design tokens (ตาม STYLE_GUIDE.md)                                  */
/* ------------------------------------------------------------------ */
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
const theme = {token: {colorPrimary: C.primary, borderRadius: 12, fontFamily: FONT, controlHeight: 44}};

const THAI_MONTHS = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

const baht = (n) => (Number(n) || 0).toLocaleString('th-TH');

const css = `
.db-root { font-family: ${FONT}; color: ${C.ink}; display: flex; flex-direction: column; gap: 24px; }
.db-head { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; }
.db-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr)); gap: 16px; }
.db-card { background: ${C.card}; border: 1px solid ${C.line}; border-radius: 20px; padding: 24px; }
.db-kpi { background: ${C.card}; border: 1px solid ${C.line}; border-radius: 16px; padding: 18px; display: flex; flex-direction: column; gap: 6px; }
.db-steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr)); gap: 12px; }
.db-step { width: 100%; text-align: left; font: inherit; color: inherit; cursor: pointer; border-radius: 16px; padding: 16px; display: flex; gap: 12px; align-items: flex-start; }
.db-step:hover { border-color: ${C.primary} !important; }
.db-row { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; }
.db-table { width: 100%; border-collapse: collapse; font-size: 14px; min-width: 460px; }
.db-table th { text-align: left; color: ${C.muted}; font-weight: 600; padding: 10px 8px; border-bottom: 1px solid ${C.line}; }
.db-table td { padding: 12px 8px; border-bottom: 1px solid ${C.line}; }
.db-root button:focus-visible { outline: 3px solid ${C.primarySoftLine}; outline-offset: 2px; }
.db-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.db-table th { position: relative; }
.db-card { min-width: 0; }
/* มือถือ: ตารางสลิปเป็นแถวซ้อน ไม่ต้องเลื่อนซ้าย-ขวา */
@media (max-width: 640px) {
  .db-card { padding: 16px; }
  .db-table { min-width: 0; }
  .db-table thead { display: none; }
  .db-table tr { display: grid; grid-template-columns: auto 1fr auto; grid-template-areas: "room name btn" "time time amt"; gap: 4px 12px; align-items: center; padding: 12px 0; border-bottom: 1px solid ${C.line}; }
  .db-table td { border: 0 !important; padding: 0 !important; }
  .db-table td:nth-child(1) { grid-area: room; }
  .db-table td:nth-child(2) { grid-area: name; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .db-table td:nth-child(3) { grid-area: amt; }
  .db-table td:nth-child(4) { grid-area: time; font-size: 12px; }
  .db-table td:nth-child(5) { grid-area: btn; }
}
`;

const SectionTitle = ({children, action}) => (
    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14}}>
        <h2 style={{margin: 0, fontSize: 16, fontWeight: 700}}>{children}</h2>
        {action}
    </div>
);

const Kpi = ({label, value, unit, sub, color = C.ink, change}) => (
    <div className="db-kpi">
        <span style={{fontSize: 14, color: C.muted}}>{label}</span>
        <div style={{display: 'flex', alignItems: 'baseline', gap: 6}}>
            <span style={{fontSize: 28, fontWeight: 700, color}}>{value}</span>
            {unit && <span style={{fontSize: 14, color: C.muted}}>{unit}</span>}
        </div>
        <span style={{fontSize: 13, color: C.muted}}>{sub}</span>
        {change}
    </div>
);

const Step = ({n, title, sub, state, icon, onClick}) => {
    const done = state === 'done';
    const now = state === 'now';
    return (
        <li>
            <button
                type="button"
                className="db-step"
                onClick={onClick}
                style={{
                    background: done ? C.sunken : now ? C.primarySoft : C.card,
                    border: `1px solid ${now ? C.primarySoftLine : C.line}`,
                }}
            >
                <span
                    aria-hidden="true"
                    style={{
                        width: 32, height: 32, borderRadius: 999, flex: 'none', fontWeight: 700, fontSize: 14,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: done ? C.okBg : now ? C.primary : C.sunken,
                        color: done ? C.okFg : now ? '#fff' : C.muted,
                    }}
                >
                    {done ? <CheckCircleFilled/> : n}
                </span>
                <span style={{display: 'flex', flexDirection: 'column', gap: 4}}>
                    <span style={{fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6}}>
                        {icon}{title}
                    </span>
                    <span style={{fontSize: 13, color: C.muted}}>{done ? `เสร็จแล้ว · ${sub}` : sub}</span>
                </span>
            </button>
        </li>
    );
};

/**
 * หน้า "ภาพรวม" ของแอดมิน (/admin/dashboard)
 * ใช้ข้อมูลจาก GET /api/dashboard/summary?apartmentId=...
 */
const Dashboard = () => {
    const navigate = useNavigate();
    const {currentApartmentId, apartmentData} = persistMiddleware();
    const apartmentName = apartmentData?.result?.apartmentName;

    const {data, isLoading, isError, error, refetch} = useQuery({
        queryKey: ['dashboardSummary', currentApartmentId],
        queryFn: () => getDashboardSummary(currentApartmentId),
        enabled: !!currentApartmentId,
        refetchInterval: 60_000,
    });

    const s = data?.result;
    const period = s ? `${THAI_MONTHS[s.period.month]} ${s.period.year}` : '';

    const rooms = s?.rooms || {total: 0, occupied: 0, vacant: 0};
    const occupancy = rooms.total ? Math.round((rooms.occupied / rooms.total) * 100) : 0;
    const bills = s?.bills || {issued: 0, expected: 0, billedAmount: 0, collectedAmount: 0};
    const pending = s?.pendingSlips || {count: 0, items: []};
    const outstanding = s?.outstanding || {count: 0, amount: 0};

    const billsDone = bills.expected > 0 && bills.issued >= bills.expected;
    const slipsDone = bills.issued > 0 && pending.count === 0;

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>
            <div className="db-root">
                <div className="db-head">
                    <div style={{display: 'flex', flexDirection: 'column', gap: 4}}>
                        <h1 style={{margin: 0, fontSize: 26, fontWeight: 700}}>ภาพรวม</h1>
                        <p style={{margin: 0, fontSize: 14, color: C.muted}}>
                            {[apartmentName, period && `รอบบิล ${period}`].filter(Boolean).join(' · ') || 'สรุปสถานะหอพัก'}
                        </p>
                    </div>
                    <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
                        <Button
                            onClick={() => navigate('/setting/unitMeter')}
                            style={{background: C.primarySoft, borderColor: C.primarySoftLine, color: C.primarySoftText, fontWeight: 600}}
                        >
                            จดมิเตอร์
                        </Button>
                        <Button type="primary" onClick={() => navigate('/apartment/billing')} style={{fontWeight: 600}}>
                            ออกบิลเดือนนี้
                        </Button>
                    </div>
                </div>

                {!currentApartmentId && (
                    <Alert type="info" showIcon message="ยังไม่ได้เลือกอพาร์ทเมนท์" description="เลือกอพาร์ทเมนท์จากเมนูด้านซ้าย หรือไปตั้งค่าหอพักก่อน"/>
                )}
                {isError && (
                    <Alert
                        type="error"
                        showIcon
                        message="โหลดข้อมูลภาพรวมไม่สำเร็จ"
                        description={error?.response?.data?.message || error?.message}
                        action={<Button size="small" onClick={() => refetch()}>ลองใหม่</Button>}
                    />
                )}

                {isLoading ? (
                    <Skeleton active paragraph={{rows: 8}}/>
                ) : s ? (
                    <>
                        <div className="db-kpis">
                            <Kpi label="อัตราเข้าพัก" value={`${occupancy}%`} sub={`${rooms.occupied} จาก ${rooms.total} ห้อง`}/>
                            <Kpi
                                label="ยอดค้างชำระ" value={baht(outstanding.amount)} unit="บาท"
                                sub={`${outstanding.count} บิลยังไม่ชำระครบ`} color={outstanding.amount > 0 ? C.badNum : C.ink}
                            />
                            <Kpi
                                label="สลิปรอตรวจ" value={pending.count} unit="รายการ"
                                sub={pending.items[0] ? `ล่าสุด ${dayjs(pending.items[0].date).format('DD/MM HH:mm')}` : 'ไม่มีรายการค้าง'}
                                color={pending.count > 0 ? C.primary : C.ink}
                            />
                            <Kpi
                                label="เก็บได้เดือนนี้" value={baht(bills.collectedAmount)} unit="บาท"
                                sub={`จากยอดบิล ${baht(bills.billedAmount)} บาท`} color={C.okNum}
                                change={bills.previous ? (
                                    <span style={{display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 12, color: C.muted}}>
                                        ยอดบิลเทียบเดือนก่อน <ChangeTag cur={bills.billedAmount} prev={bills.previous.billedAmount} kind="income" unit="บาท" showDiff={false} size={11}/>
                                    </span>
                                ) : null}
                            />
                        </div>

                        <section className="db-card" aria-labelledby="db-steps-h">
                            <SectionTitle><span id="db-steps-h">งานประจำเดือนนี้</span></SectionTitle>
                            <ol className="db-steps">
                                <Step
                                    n="1" icon={<ThunderboltOutlined/>} title="จดมิเตอร์น้ำ-ไฟ"
                                    sub="บันทึกเลขมิเตอร์ก่อนออกบิล"
                                    state={bills.issued > 0 ? 'done' : 'now'}
                                    onClick={() => navigate('/setting/unitMeter')}
                                />
                                <Step
                                    n="2" icon={<ProfileOutlined/>} title="ออกบิล"
                                    sub={`ออกแล้ว ${bills.issued}/${bills.expected} ห้อง`}
                                    state={billsDone ? 'done' : bills.issued > 0 || bills.expected > 0 ? 'now' : 'todo'}
                                    onClick={() => navigate('/apartment/billing')}
                                />
                                <Step
                                    n="3" icon={<CheckSquareOutlined/>} title="ตรวจสลิปและออกใบเสร็จ"
                                    sub={pending.count > 0 ? `รอตรวจ ${pending.count} รายการ` : 'ไม่มีสลิปรอตรวจ'}
                                    state={slipsDone ? 'done' : pending.count > 0 ? 'now' : 'todo'}
                                    onClick={() => navigate('/apartment/payment')}
                                />
                            </ol>
                        </section>

                        <div className="db-row">
                            <section className="db-card" style={{flex: '2 1 460px', minWidth: 0}} aria-labelledby="db-slips-h">
                                <SectionTitle
                                    action={<Button type="link" onClick={() => navigate('/apartment/payment')} style={{fontWeight: 600, padding: 0}}>ดูทั้งหมด</Button>}
                                >
                                    <span id="db-slips-h">สลิปรอตรวจสอบ</span>
                                </SectionTitle>
                                {pending.items.length === 0 ? (
                                    <Empty description="ไม่มีสลิปรอตรวจ" image={Empty.PRESENTED_IMAGE_SIMPLE}/>
                                ) : (
                                    <div style={{overflowX: 'auto'}}>
                                        <table className="db-table">
                                            <thead>
                                            <tr>
                                                <th scope="col">ห้อง</th>
                                                <th scope="col">ผู้เช่า</th>
                                                <th scope="col" style={{textAlign: 'right'}}>ยอดโอน</th>
                                                <th scope="col">ส่งเมื่อ</th>
                                                <th scope="col"><span className="db-sr">ตรวจสลิป</span></th>
                                            </tr>
                                            </thead>
                                            <tbody>
                                            {pending.items.map((p) => (
                                                <tr key={p.paymentId}>
                                                    <td style={{fontWeight: 600}}>{p.roomNumber || '-'}</td>
                                                    <td>{p.tenantName || '-'}</td>
                                                    <td style={{textAlign: 'right', fontWeight: 600}}>{baht(p.amount)}</td>
                                                    <td style={{color: C.muted}}>{p.date ? dayjs(p.date).format('DD/MM/YYYY HH:mm') : '-'}</td>
                                                    <td style={{textAlign: 'right'}}>
                                                        <Button
                                                            size="small"
                                                            onClick={() => navigate(`/apartment/payment/${p.paymentId}`)}
                                                            style={{height: 36, background: C.primarySoft, borderColor: C.primarySoftLine, color: C.primarySoftText, fontWeight: 600}}
                                                        >
                                                            ตรวจ
                                                        </Button>
                                                    </td>
                                                </tr>
                                            ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </section>

                            <section className="db-card" style={{flex: '1 1 280px', minWidth: 0}} aria-labelledby="db-rooms-h">
                                <SectionTitle><span id="db-rooms-h">สถานะห้องพัก</span></SectionTitle>
                                <div
                                    role="img"
                                    aria-label={`มีผู้เช่า ${rooms.occupied} ห้อง ว่าง ${rooms.vacant} ห้อง`}
                                    style={{display: 'flex', height: 12, borderRadius: 999, overflow: 'hidden', background: C.sunken, marginBottom: 14}}
                                >
                                    <div style={{width: `${occupancy}%`, background: C.primary}}/>
                                    <div style={{flex: 1, background: C.okBg}}/>
                                </div>
                                <div style={{display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14}}>
                                    <div style={{display: 'flex', justifyContent: 'space-between'}}>
                                        <span style={{display: 'flex', alignItems: 'center', gap: 8}}>
                                            <span style={{width: 10, height: 10, borderRadius: 3, background: C.primary}}/>มีผู้เช่า
                                        </span>
                                        <strong>{rooms.occupied} ห้อง</strong>
                                    </div>
                                    <div style={{display: 'flex', justifyContent: 'space-between'}}>
                                        <span style={{display: 'flex', alignItems: 'center', gap: 8}}>
                                            <span style={{width: 10, height: 10, borderRadius: 3, background: C.okBg, border: `1px solid ${C.okNum}`}}/>ว่าง
                                        </span>
                                        <strong>{rooms.vacant} ห้อง</strong>
                                    </div>
                                </div>
                                <Button
                                    block
                                    icon={<HomeOutlined/>}
                                    onClick={() => navigate('/admin/dashboard/listroom')}
                                    style={{marginTop: 18, background: C.primarySoft, borderColor: C.primarySoftLine, color: C.primarySoftText, fontWeight: 600}}
                                >
                                    ไปหน้าห้องพัก
                                </Button>
                            </section>
                        </div>

                        <ReportSection apartmentId={currentApartmentId} apartmentName={apartmentName} C={C}/>
                    </>
                ) : null}
            </div>
        </ConfigProvider>
    );
};

export default Dashboard;
