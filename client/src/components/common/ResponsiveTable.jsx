/**
 * ตารางที่บนมือถือกลายเป็นรายการการ์ด (เหมือนฝั่งผู้เช่า) — บนจอใหญ่คือ antd Table เดิม 100%
 * ใช้แทน `import { Table } from 'antd'` ได้ทันที: props เดียวกัน (columns, dataSource, rowKey, loading, pagination, onChange, onRow, locale)
 *
 * บนมือถือ:
 *  - คอลัมน์แรก (หรือคอลัมน์ที่ใส่ mobile: 'title') = หัวการ์ด
 *  - คอลัมน์ปุ่ม (key/dataIndex เป็น action/actions/act/x/a หรือหัวคอลัมน์ว่าง/"จัดการ", หรือ mobile: 'actions') = แถวปุ่มท้ายการ์ด
 *  - คอลัมน์อื่น = "หัวข้อ ........ ค่า"
 *  - mobile: false = ซ่อนคอลัมน์นั้นบนมือถือ
 */
import { Empty, Grid, Pagination, Spin, Table as AntTable } from 'antd';
import { useEffect, useMemo, useState } from 'react';

const ACTION_KEYS = new Set(['action', 'actions', 'act', 'x', 'a', 'manage', 'ops', 'operation']);
const css = `
.rt-list { display: flex; flex-direction: column; gap: 10px; }
.rt-card { background: #fff; border: 1px solid #E6E8F0; border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; }
.rt-card.rt-click { cursor: pointer; }
.rt-head { font-weight: 700; font-size: 15px; min-width: 0; word-break: break-word; }
.rt-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 14px; }
.rt-label { color: #64748B; flex: 0 0 auto; max-width: 45%; }
.rt-val { text-align: right; min-width: 0; word-break: break-word; display: flex; justify-content: flex-end; align-items: center; flex-wrap: wrap; gap: 4px; }
.rt-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; padding-top: 6px; border-top: 1px dashed #E6E8F0; margin-top: 2px; }
.rt-pager { display: flex; justify-content: center; padding-top: 12px; }
`;

const valueOf = (rec, dataIndex) => {
    if (dataIndex === undefined || dataIndex === null) return undefined;
    if (Array.isArray(dataIndex)) return dataIndex.reduce((o, k) => (o == null ? o : o[k]), rec);
    return rec?.[dataIndex];
};
const keyOf = (rec, rowKey, i) => (typeof rowKey === 'function' ? rowKey(rec, i) : rec?.[rowKey || 'key'] ?? i);
const isActionCol = (c) => {
    if (c.mobile === 'actions') return true;
    const k = String(c.key ?? c.dataIndex ?? '').toLowerCase();
    const t = typeof c.title === 'string' ? c.title.trim() : c.title;
    return ACTION_KEYS.has(k) || t === '' || t === 'จัดการ' || (t === undefined && !c.dataIndex);
};
const flatCols = (cols = []) => cols.flatMap((c) => (c.children ? flatCols(c.children) : [c]));

export default function ResponsiveTable(props) {
    const screens = Grid.useBreakpoint();
    const isMobile = screens.md === false; // ยังวัดจอไม่เสร็จ = แสดงตารางปกติ
    if (!isMobile || props.mobile === false) return <AntTable {...props} />;
    return <CardList {...props} />;
}

function CardList({ columns = [], dataSource = [], rowKey, loading, pagination, onChange, onRow, locale }) {
    const cols = useMemo(() => flatCols(columns).filter((c) => c.mobile !== false && !c.hidden), [columns]);
    const titleCol = cols.find((c) => c.mobile === 'title') || cols.find((c) => !isActionCol(c));
    const actionCols = cols.filter((c) => c !== titleCol && isActionCol(c));
    const bodyCols = cols.filter((c) => c !== titleCol && !actionCols.includes(c));

    // แบ่งหน้า: ถ้าหน้ากำหนด current/total เอง (ดึงจาก server) ใช้ตามนั้น ไม่งั้นแบ่งเองฝั่งหน้าเว็บ
    const pg = pagination === false ? null : (pagination || {});
    const controlled = pg && pg.current !== undefined;
    const pageSize = pg?.pageSize || 10;
    const [localPage, setLocalPage] = useState(1);
    const current = controlled ? pg.current : localPage;
    const total = controlled ? (pg.total ?? dataSource.length) : dataSource.length;
    useEffect(() => { if (!controlled) setLocalPage(1); }, [dataSource.length, controlled]);
    const serverPaged = controlled && (pg.total ?? 0) > dataSource.length;
    const rows = !pg || serverPaged ? dataSource : dataSource.slice((current - 1) * pageSize, current * pageSize);

    const cell = (c, rec, i) => {
        const v = valueOf(rec, c.dataIndex);
        const out = c.render ? c.render(v, rec, i) : v;
        if (out && typeof out === 'object' && !Array.isArray(out) && out.children !== undefined && out.props) return out.children; // { children, props } แบบ antd
        return out;
    };
    const empty = (v) => v === null || v === undefined || v === '' || v === false;

    return (
        <Spin spinning={!!(loading && (loading === true || loading.spinning))}>
            <style>{css}</style>
            {rows.length === 0 ? (
                <div style={{ padding: 24 }}>{locale?.emptyText ?? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ไม่มีข้อมูล" />}</div>
            ) : (
                <div className="rt-list">
                    {rows.map((rec, idx) => {
                        const i = (!pg || serverPaged) ? idx : (current - 1) * pageSize + idx;
                        const rowProps = onRow ? onRow(rec, i) || {} : {};
                        const actions = actionCols.map((c) => cell(c, rec, i)).filter((x) => !empty(x));
                        return (
                            <div key={keyOf(rec, rowKey, i)} className={`rt-card${rowProps.onClick ? ' rt-click' : ''}`} onClick={rowProps.onClick}>
                                {titleCol && <div className="rt-head">{cell(titleCol, rec, i)}</div>}
                                {bodyCols.map((c, ci) => {
                                    const v = cell(c, rec, i);
                                    if (empty(v)) return null;
                                    return (
                                        <div className="rt-row" key={c.key ?? (Array.isArray(c.dataIndex) ? c.dataIndex.join('.') : c.dataIndex) ?? ci}>
                                            {c.title !== undefined && c.title !== '' && <span className="rt-label">{typeof c.title === 'function' ? c.title({}) : c.title}</span>}
                                            <span className="rt-val">{v}</span>
                                        </div>
                                    );
                                })}
                                {actions.length > 0 && (
                                    <div className="rt-actions" onClick={(e) => e.stopPropagation()}>{actions.map((a, k) => <span key={k}>{a}</span>)}</div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
            {pg && total > pageSize && (
                <div className="rt-pager">
                    <Pagination
                        simple
                        current={current}
                        pageSize={pageSize}
                        total={total}
                        onChange={(p, s) => {
                            if (!controlled) setLocalPage(p);
                            pg.onChange?.(p, s);
                            onChange?.({ ...pg, current: p, pageSize: s }, {}, {}, { action: 'paginate' });
                        }}
                    />
                </div>
            )}
        </Spin>
    );
}
