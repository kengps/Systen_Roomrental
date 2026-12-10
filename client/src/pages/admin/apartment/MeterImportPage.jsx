/**
 * นำเข้าเลขมิเตอร์น้ำ/ไฟทั้งหอจาก Excel/CSV → ตรวจในตาราง → บันทึก
 * เลขที่บันทึกแล้วจะถูกเติมให้อัตโนมัติในหน้าออกบิลของรอบเดียวกัน
 */
import {
    CloudUploadOutlined, DownloadOutlined, SaveOutlined, ThunderboltOutlined, WarningOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
    Alert,
    Button,
    Checkbox,
    ConfigProvider,
    DatePicker,
    InputNumber,
    Segmented,
    Spin,
    Tag,
    Upload,
    message,
} from 'antd';
import Table from '../../../components/common/ResponsiveTable'; // มือถือ = รายการการ์ด
import dayjs from 'dayjs';
import 'dayjs/locale/th';
import buddhistEra from 'dayjs/plugin/buddhistEra';
import { useEffect, useMemo, useState } from 'react';
import { listMeterReadings, saveMeterReadings } from '../../../service/api/meterReadings';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import PageHeader from '../../../components/common/PageHeader';
import PlanLock from '../../../components/subscription/PlanLock';
import ChangeTag from '../../../components/common/ChangeTag';

dayjs.extend(buddhistEra);


// ใช้ไฟล์สำหรับเบราว์เซอร์ของ exceljs โดยตรง (ตัวหลักของแพ็กเกจเป็นเวอร์ชัน Node ที่ build ไม่ผ่าน)
const loadExcelJS = async () => {
    const mod = await import('exceljs/dist/exceljs.min.js');
    return mod.default || mod.ExcelJS || mod;
};
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";
const C = { ink: '#0F172A', muted: '#5B6478', line: '#E6E8F0', page: '#F4F5F9', primary: '#4F46E5', primarySoft: '#EEF0FF' };
const theme = { token: { colorPrimary: C.primary, borderRadius: 12, fontFamily: FONT, controlHeight: 40 } };
const THAI_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

const css = `
.mi-page { background: ${C.page}; min-height: 100%; padding: clamp(12px, 3vw, 32px); font-family: ${FONT}; color: ${C.ink}; }
.mi-wrap { width: 100%; display: flex; flex-direction: column; gap: 16px; }
.mi-card { background: #fff; border: 1px solid ${C.line}; border-radius: 20px; padding: clamp(16px, 2.5vw, 24px); display: flex; flex-direction: column; gap: 14px; }
.mi-h { margin: 0; font-size: 22px; font-weight: 700; display: flex; gap: 10px; align-items: center; }
.mi-sub { margin: 0; color: ${C.muted}; font-size: 14px; line-height: 1.6; }
.mi-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.mi-stats { display: flex; flex-wrap: wrap; gap: 8px; }
.mi-stat { background: ${C.primarySoft}; border-radius: 999px; padding: 4px 12px; font-size: 13px; }
.mi-cell { display: flex; flex-direction: column; gap: 4px; min-width: 120px; }
.mi-prev { font-size: 12px; color: ${C.muted}; }
.mi-use { font-size: 12px; }
.mi-row-bad td { background: #FFF5F6 !important; }
`;

/* ---------------- อ่านไฟล์ ---------------- */
const cellText = (v) => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') {
        if (v.result !== undefined) return cellText(v.result);
        if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('');
        if (v.text !== undefined) return String(v.text);
        return '';
    }
    return String(v);
};

const parseCsv = (text) => {
    const rows = [];
    let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (q) {
            if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
            else if (ch === '"') q = false;
            else cur += ch;
        } else if (ch === '"') q = true;
        else if (ch === ',') { row.push(cur); cur = ''; }
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            row.push(cur); rows.push(row); row = []; cur = '';
        } else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows;
};

async function readSheetRows(file) {
    if (/\.csv$/i.test(file.name)) return parseCsv((await file.text()).replace(/^﻿/, ''));
    const ExcelJS = await loadExcelJS();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const rows = [];
    ws.eachRow({ includeEmpty: false }, (r) => {
        const vals = r.values.slice(1).map(cellText); // r.values เริ่มที่ index 1
        rows.push(vals);
    });
    return rows;
}

/** หาคอลัมน์ ห้อง / น้ำ(ใหม่) / ไฟ(ใหม่) จากหัวตาราง */
function mapColumns(rows) {
    const isNew = (h) => /ใหม่|ปัจจุบัน|ล่าสุด|current|new/i.test(h);
    for (let i = 0; i < Math.min(rows.length, 10); i++) {
        const h = rows[i].map((x) => String(x || '').trim());
        const room = h.findIndex((x) => /ห้อง|room/i.test(x));
        if (room < 0) continue;
        const pick = (re) => {
            const idx = h.map((x, j) => (re.test(x) ? j : -1)).filter((j) => j >= 0);
            if (!idx.length) return -1;
            return idx.find((j) => isNew(h[j])) ?? (idx.length === 1 ? idx[0] : idx[idx.length - 1]);
        };
        return { headerRow: i, room, water: pick(/น้ำ|water/i), electric: pick(/ไฟ|electric/i) };
    }
    return null;
}

/* ---------------- ไฟล์ตั้งต้น ---------------- */
async function downloadTemplate(list, period) {
    const ExcelJS = await loadExcelJS();
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(`มิเตอร์ ${THAI_MONTHS[period.month - 1]} ${period.year}`, { state: 'visible', views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = [
        { header: 'ห้อง', key: 'room', width: 10 },
        { header: 'ชั้น', key: 'floor', width: 6 },
        { header: 'ผู้เช่า', key: 'tenant', width: 24 },
        { header: 'น้ำ (เลขเดิม)', key: 'wp', width: 14 },
        { header: 'น้ำ (เลขใหม่)', key: 'wn', width: 14 },
        { header: 'ไฟ (เลขเดิม)', key: 'ep', width: 14 },
        { header: 'ไฟ (เลขใหม่)', key: 'en', width: 14 },
    ];
    list.forEach((r) => ws.addRow({
        room: r.roomNumber, floor: r.floor, tenant: r.tenantName || '(ว่าง)',
        wp: r.water.previous, wn: r.water.current ?? null, ep: r.electric.previous, en: r.electric.current ?? null,
    }));
    ws.getRow(1).font = { bold: true };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF0FF' } };
    ['D', 'F'].forEach((col) => ws.getColumn(col).eachCell((cell, n) => {
        if (n > 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F3F9' } };
    }));
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `meter-${period.year}-${String(period.month).padStart(2, '0')}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
}

/* ---------------- หน้า ---------------- */
const median = (arr) => {
    const s = arr.filter((x) => x > 0).sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length / 2)] : 0;
};

export default function MeterImportPage() {
    const { currentApartmentId } = persistMiddleware();
    const [month, setMonth] = useState(dayjs());
    const period = { month: month.month() + 1, year: month.year() + 543 };
    const [edits, setEdits] = useState({});     // roomId → { water, electric, confirmLower }
    const [unknown, setUnknown] = useState([]);  // แถวในไฟล์ที่หาไม่เจอ/ซ้ำ
    const [filter, setFilter] = useState('all');
    const [saving, setSaving] = useState(false);
    const [result, setResult] = useState(null);

    const { data: list = [], isLoading, refetch } = useQuery({
        queryKey: ['meterReadings', currentApartmentId, period.month, period.year],
        queryFn: () => listMeterReadings(currentApartmentId, period.month, period.year),
        enabled: !!currentApartmentId,
    });

    useEffect(() => { setEdits({}); setUnknown([]); setResult(null); }, [currentApartmentId, period.month, period.year]);

    const rows = useMemo(() => {
        const base = (list || []).map((r) => {
            const e = edits[r.roomId] || {};
            const water = e.water !== undefined ? e.water : r.water.current;
            const electric = e.electric !== undefined ? e.electric : r.electric.current;
            return { ...r, newWater: water, newElectric: electric, confirmLower: !!e.confirmLower, edited: !!edits[r.roomId] };
        });
        const useW = median(base.map((r) => (r.newWater ?? 0) - r.water.previous));
        const useE = median(base.map((r) => (r.newElectric ?? 0) - r.electric.previous));
        return base.map((r) => {
            const warn = [];
            const uw = r.newWater != null ? r.newWater - r.water.previous : null;
            const ue = r.newElectric != null ? r.newElectric - r.electric.previous : null;
            const lower = (uw != null && uw < 0) || (ue != null && ue < 0);
            if (lower) warn.push({ kind: 'lower', text: 'น้อยกว่าเลขเดิม' });
            if ((uw != null && useW > 0 && uw > useW * 3) || (ue != null && useE > 0 && ue > useE * 3)) warn.push({ kind: 'spike', text: 'ใช้มากผิดปกติ' });
            if (r.occupied && (r.newWater == null || r.newElectric == null)) warn.push({ kind: 'missing', text: 'ยังไม่มีเลข' });
            return { ...r, usageWater: uw, usageElectric: ue, lower, warn };
        });
    }, [list, edits]);

    // ห้องที่มีข้อมูลจากไฟล์ (หรือแก้ในตาราง) อยู่บนสุดเสมอ ที่เหลือเรียงตามเดิม
    const ordered = [...rows.filter((r) => r.edited), ...rows.filter((r) => !r.edited)];
    const shown = filter === 'issues' ? ordered.filter((r) => r.warn.length) : ordered;
    const stats = {
        total: rows.length,
        filled: rows.filter((r) => r.newWater != null || r.newElectric != null).length,
        issues: rows.filter((r) => r.warn.some((w) => w.kind !== 'missing')).length,
        missing: rows.filter((r) => r.warn.some((w) => w.kind === 'missing')).length,
    };

    const setEdit = (roomId, patch) => setEdits((prev) => ({ ...prev, [roomId]: { ...prev[roomId], ...patch } }));

    const handleFile = async (file) => {
        try {
            const sheet = await readSheetRows(file);
            const cols = mapColumns(sheet);
            if (!cols) { message.error('ไม่พบหัวตารางคอลัมน์ "ห้อง" — ใช้ไฟล์ตั้งต้นที่ดาวน์โหลดจากหน้านี้จะง่ายที่สุด'); return false; }
            if (cols.water < 0 && cols.electric < 0) { message.error('ไม่พบคอลัมน์ "น้ำ" หรือ "ไฟ"'); return false; }
            const byRoom = new Map((list || []).map((r) => [String(r.roomNumber).trim().toUpperCase(), r]));
            const next = {}; const bad = []; const seen = new Set();
            for (const line of sheet.slice(cols.headerRow + 1)) {
                const rn = String(line[cols.room] ?? '').trim();
                if (!rn) continue;
                const key = rn.toUpperCase();
                const room = byRoom.get(key);
                if (!room) { bad.push({ roomNumber: rn, reason: 'ไม่พบห้องนี้ในหอ' }); continue; }
                if (seen.has(key)) { bad.push({ roomNumber: rn, reason: 'ห้องซ้ำในไฟล์ (ใช้แถวแรก)' }); continue; }
                seen.add(key);
                const num = (v) => { const s = String(v ?? '').replace(/,/g, '').trim(); if (!s) return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };
                const w = cols.water >= 0 ? num(line[cols.water]) : undefined;
                const el = cols.electric >= 0 ? num(line[cols.electric]) : undefined;
                if (w === undefined && el === undefined) continue;
                next[room.roomId] = { ...(w !== undefined && { water: w }), ...(el !== undefined && { electric: el }) };
            }
            setEdits(next);
            setUnknown(bad);
            setResult(null);
            message.success(`อ่านไฟล์แล้ว ${Object.keys(next).length} ห้อง — ตรวจในตารางก่อนกดบันทึก`);
        } catch (e) {
            message.error(`อ่านไฟล์ไม่ได้: ${e?.message || e}`);
        }
        return false; // ไม่อัปโหลดไฟล์ขึ้น server
    };

    const handleSave = async () => {
        const toSave = rows.filter((r) => r.edited && (r.newWater != null || r.newElectric != null));
        if (!toSave.length) { message.info('ยังไม่มีเลขที่เปลี่ยน'); return; }
        const blocked = toSave.filter((r) => r.lower && !r.confirmLower);
        if (blocked.length) {
            message.warning(`มี ${blocked.length} ห้องที่เลขใหม่น้อยกว่าเลขเดิม — แก้เลข หรือติ๊ก "เปลี่ยนมิเตอร์ใหม่" ก่อน`);
            setFilter('issues');
            return;
        }
        setSaving(true);
        try {
            const res = await saveMeterReadings({
                apartmentId: currentApartmentId, month: period.month, year: period.year, source: 'excel',
                rows: toSave.map((r) => ({ roomNumber: r.roomNumber, water: r.newWater, electric: r.newElectric, confirmLower: r.confirmLower })),
            });
            setResult(res);
            message.success(`บันทึกแล้ว ${res?.saved || 0} ห้อง${res?.errors?.length ? ` · ไม่สำเร็จ ${res.errors.length} ห้อง` : ''}`);
            setEdits({});
            await refetch();
        } catch (e) {
            message.error(e?.response?.data?.message || e?.message || 'บันทึกไม่สำเร็จ');
        } finally {
            setSaving(false);
        }
    };

    const reading = (kind) => (_, r) => {
        const prev = r[kind].previous;
        const val = kind === 'water' ? r.newWater : r.newElectric;
        const use = kind === 'water' ? r.usageWater : r.usageElectric;
        return (
            <div className="mi-cell">
                <span className="mi-prev">เดิม {Number(prev).toLocaleString('th-TH')}</span>
                <InputNumber min={0} value={val ?? null} placeholder="เลขใหม่" style={{ width: '100%' }}
                             aria-label={`${kind === 'water' ? 'เลขน้ำ' : 'เลขไฟ'}ใหม่ ห้อง ${r.roomNumber}`}
                             onChange={(v) => setEdit(r.roomId, { [kind]: v ?? null })} />
                {use != null && (
                    <span className="mi-use" style={{ color: use < 0 ? '#BE123C' : C.muted, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        ใช้ {use.toLocaleString('th-TH')} หน่วย
                        {use >= 0 && r[kind].lastUsage != null && <ChangeTag cur={use} prev={r[kind].lastUsage} unit="หน่วย" label="ใช้เดือนก่อน" size={11} />}
                    </span>
                )}
            </div>
        );
    };

    const columns = [
        {
            title: 'ห้อง', key: 'room', width: 150, fixed: 'left',
            render: (_, r) => (
                <div>
                    <strong>{r.roomNumber}</strong>
                    <div style={{ fontSize: 12, color: C.muted }}>{r.tenantName || 'ว่าง'}</div>
                </div>
            ),
        },
        { title: 'น้ำ', key: 'water', render: reading('water') },
        { title: 'ไฟ', key: 'electric', render: reading('electric') },
        {
            title: 'สถานะ', key: 'status', width: 200,
            render: (_, r) => (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                    {r.warn.map((w) => (
                        <Tag key={w.kind} color={w.kind === 'lower' ? 'red' : w.kind === 'spike' ? 'orange' : 'default'}>{w.text}</Tag>
                    ))}
                    {r.lower && (
                        <Checkbox checked={r.confirmLower} onChange={(e) => setEdit(r.roomId, { confirmLower: e.target.checked })}>
                            เปลี่ยนมิเตอร์ใหม่
                        </Checkbox>
                    )}
                    {!r.warn.length && (r.saved && !r.edited ? <Tag color="green">บันทึกแล้ว</Tag> : r.edited ? <Tag color="blue">รอบันทึก</Tag> : null)}
                </div>
            ),
        },
    ];

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>
            <div className="mi-page">
                <div className="mi-wrap">
                    <PageHeader
                        icon={<ThunderboltOutlined />}
                        title="นำเข้าเลขมิเตอร์น้ำ-ไฟ"
                        subtitle="อัปโหลดไฟล์ Excel เลขมิเตอร์ของทั้งหอ แล้วหน้าออกบิลจะเติมให้เอง"
                        style={{ marginBottom: 0 }}
                    />
                    <PlanLock feature="meterImport" />
                    <section className="mi-card">
                        <p className="mi-sub">
                            1) ดาวน์โหลดไฟล์ Excel ของรอบ (มีเลขห้องและเลขเดิมให้แล้ว) → 2) กรอกช่อง "เลขใหม่" → 3) อัปโหลดกลับมา
                            ตรวจในตารางแล้วกดบันทึก — หน้าออกบิลของรอบเดียวกันจะเติมเลขให้เอง
                        </p>
                        <div className="mi-bar">
                            <DatePicker picker="month" value={month} allowClear={false} inputReadOnly
                                        format={(v) => `${THAI_MONTHS[v.month()]} ${v.year() + 543}`}
                                        disabledDate={(d) => d.isAfter(dayjs().add(1, 'month'), 'month')}
                                        onChange={(v) => v && setMonth(v)} aria-label="รอบบิล" />
                            <Button icon={<DownloadOutlined />} disabled={!list?.length} onClick={() => downloadTemplate(list, period)}>
                                ดาวน์โหลดไฟล์ Excel ของรอบนี้
                            </Button>
                            <Upload accept=".xlsx,.csv" showUploadList={false} beforeUpload={handleFile} maxCount={1}>
                                <Button type="primary" icon={<CloudUploadOutlined />}>อัปโหลด Excel / CSV</Button>
                            </Upload>
                        </div>
                    </section>

                    {unknown.length > 0 && (
                        <Alert type="warning" showIcon icon={<WarningOutlined />}
                               message={`ข้ามไป ${unknown.length} แถวจากไฟล์`}
                               description={unknown.slice(0, 20).map((u) => `ห้อง ${u.roomNumber}: ${u.reason}`).join(' · ')} />
                    )}
                    {result?.errors?.length > 0 && (
                        <Alert type="error" showIcon message={`บันทึกไม่สำเร็จ ${result.errors.length} ห้อง`}
                               description={result.errors.slice(0, 20).map((u) => `ห้อง ${u.roomNumber}: ${u.reason}`).join(' · ')} />
                    )}

                    <section className="mi-card">
                        <div className="mi-bar" style={{ justifyContent: 'space-between' }}>
                            <div className="mi-stats">
                                <span className="mi-stat">ทั้งหมด {stats.total} ห้อง</span>
                                <span className="mi-stat">มีเลขใหม่ {stats.filled}</span>
                                <span className="mi-stat" style={{ background: '#FFE4E9' }}>ต้องตรวจ {stats.issues}</span>
                                <span className="mi-stat" style={{ background: '#F1F3F9' }}>มีผู้เช่าแต่ยังไม่มีเลข {stats.missing}</span>
                            </div>
                            <div className="mi-bar">
                                <Segmented value={filter} onChange={setFilter}
                                           options={[{ label: 'ทั้งหมด', value: 'all' }, { label: 'เฉพาะที่ต้องตรวจ', value: 'issues' }]} />
                                <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>บันทึกเลขมิเตอร์</Button>
                            </div>
                        </div>
                        {isLoading ? (
                            <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}><Spin /></div>
                        ) : (
                            <Table rowKey="roomId" size="small" columns={columns} dataSource={shown}
                                   pagination={{ pageSize: 50, showSizeChanger: true, pageSizeOptions: [50, 100, 200] }}
                                   scroll={{ x: 640 }} rowClassName={(r) => (r.lower && !r.confirmLower ? 'mi-row-bad' : '')} />
                        )}
                    </section>
                </div>
            </div>
        </ConfigProvider>
    );
}
