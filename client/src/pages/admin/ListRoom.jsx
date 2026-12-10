import {useNavigate} from 'react-router-dom';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {Button, Checkbox, ConfigProvider, Empty, Flex, Input, message, Segmented, Spin} from 'antd';
import {CheckOutlined, DownOutlined, HomeOutlined, PlusOutlined, SearchOutlined} from '@ant-design/icons';
import {useMemo, useState} from 'react';
import {updatePrice} from '../../service/api/rooms';
import {useListRoom} from '../../hooks/useListRoom';
import persistMiddleware from '../../service/zustand/middleware/persistMiddleware.js';

/* ------------------------------------------------------------------ */
/* Design tokens                                                       */
/* ------------------------------------------------------------------ */
const C = {
    ink: '#0F172A',
    text: '#0F172A',
    muted: '#5B6478',
    line: '#E6E8F0',
    page: '#F4F5F9',
    card: '#FFFFFF',
    primary: '#4F46E5',
    primaryDeep: '#4338CA',
    primarySoft: '#EEF0FF',
    primaryTint: '#F3F4FF',
    freeBg: '#DCFCE7',
    freeFg: '#166534',
    busyBg: '#FFE4E9',
    busyFg: '#9F1239',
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

// 1. อัปเดตในตัวแปร css (เพิ่มลูกเล่นกดก้านมือจับตอน hover)
const css = `
/* มือถือ: ห้องเล็กลง 3 ห้องต่อแถว (เดิม 1 ห้องเต็มจอ) */
@media (max-width: 640px) {
  .lr-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 8px !important; }
  .lr-door-frame { min-height: 0 !important; padding: 4px 4px 0 4px !important; border-radius: 12px 12px 6px 6px !important; }
  .lr-door-leaf { min-height: 0 !important; padding: 6px 6px 8px !important; gap: 4px; border-radius: 9px 9px 2px 2px !important; }
  .lr-door-leaf { padding-top: 18px !important; }
  .lr-door-leaf > div:first-child { position: absolute; top: 4px; right: 4px; width: auto !important; }
  .lr-door-leaf > div:first-child span { width: 16px !important; height: 16px !important; border-radius: 5px !important; font-size: 9px !important; }
  .lr-label { margin-top: 0 !important; }
  .lr-room-word, .lr-handle, .lr-per { display: none !important; }
  .lr-room-no { font-size: 20px !important; }
  .lr-foot { padding-top: 6px !important; gap: 4px !important; }
  .lr-price { font-size: 12px !important; }
  .lr-status { padding: 1px 7px !important; font-size: 10.5px !important; gap: 4px !important; }
}
@media (max-width: 360px) { .lr-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; } }

.lr-door-frame {
    perspective: 900px;
    transform-style: preserve-3d;
    transition: border-color .2s ease, background .2s ease, box-shadow .2s ease;
}
.lr-door-frame:hover {
    border-color: #94A3B8 !important;
    box-shadow: 0 12px 26px -8px rgba(15, 23, 42, 0.14);
}
.lr-door-frame.is-selected {
    border-color: ${C.primary} !important;
    box-shadow: 0 12px 26px -8px rgba(79, 70, 229, 0.2);
}
.lr-door-frame:focus-visible, .lr-floor-head:focus-visible {
    outline: 2px solid ${C.primary};
    outline-offset: 2px;
}
.lr-door-leaf {
    transform-origin: left center;
    backface-visibility: hidden;
    transition: transform .35s cubic-bezier(0.22, 1, 0.36, 1), border-color .2s ease, background .2s ease, box-shadow .35s ease;
}
.lr-door-frame.is-free:hover .lr-door-leaf {
    transform: rotateY(-18deg) translateX(2px);
    box-shadow:
        14px 10px 24px -6px rgba(15, 41, 30, 0.22),
        6px 4px 10px -4px rgba(15, 23, 42, 0.14),
        inset 0 1px 0 rgba(255, 255, 255, 0.95);
}
.lr-door-lever {
    transform-origin: right center;
    transition: transform .22s ease, background .2s ease;
}
.lr-door-frame.is-free:hover .lr-door-lever {
    transform: rotate(-16deg);
}
.lr-chevron {
    transition: transform .2s ease;
}
`;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const isRoomAvailable = (room) =>
    room.isAvailable ??
    room.available ??
    (room.status
        ? ['available', 'vacant', 'ว่าง'].includes(String(room.status).toLowerCase())
        : true);

const formatPrice = (price) =>
    price === undefined || price === null || price === ''
        ? '-'
        : `฿${Number(price).toLocaleString('th-TH')}`;

/* ------------------------------------------------------------------ */
/* RoomCard (Modern Architectural Door Card)                           */
/* ------------------------------------------------------------------ */
// 2. อัปเดตคอมโพเนนต์ RoomCard (เพิ่มความสูง + มือจับก้านโยก + รูกุญแจ)
const RoomCard = ({room, isSelected, onSelect}) => {
    const free = isRoomAvailable(room);
    const handleMetal = isSelected ? C.primary : free ? '#64748B' : '#94A3B8';

    return (
        <button
            type="button"
            className={`lr-door-frame ${free ? 'is-free' : 'is-busy'} ${isSelected ? 'is-selected' : ''}`}
            aria-pressed={isSelected}
            aria-label={`ห้อง ${room.roomNumber} ${free ? 'ว่าง' : 'ไม่ว่าง'}`}
            onClick={onSelect}
            style={{
                position: 'relative',
                boxSizing: 'border-box',
                padding: '7px 7px 0 7px',
                borderRadius: '18px 18px 8px 8px',
                border: `1.5px solid ${isSelected ? C.primary : '#CBD5E1'}`,
                borderBottom: `3px solid ${isSelected ? C.primary : '#94A3B8'}`,
                background: free
                    ? 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)'
                    : '#F1F5F9',
                cursor: 'pointer',
                fontFamily: FONT,
                color: C.text,
                display: 'flex',
                flexDirection: 'column',
                minHeight: 236, // ปรับประตูให้สูงยาวขึ้น
            }}
        >
            {/* บานประตู (Door Leaf) */}
            <div
                className="lr-door-leaf"
                style={{
                    position: 'relative',
                    width: '100%',
                    height: '100%',
                    minHeight: 227,
                    boxSizing: 'border-box',
                    padding: '12px 12px 16px 12px',
                    borderRadius: '12px 12px 2px 2px',
                    border: `1px solid ${isSelected ? '#C7D2FE' : '#E2E8F0'}`,
                    borderBottom: 'none',
                    background: isSelected ? C.primaryTint : C.card,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    textAlign: 'center',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9)',
                }}
            >
                {/* Checkbox มุมขวาบน */}
                <div style={{width: '100%', display: 'flex', justifyContent: 'flex-end'}}>
                    <span
                        style={{
                            width: 22,
                            height: 22,
                            borderRadius: 7,
                            boxSizing: 'border-box',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            border: `1.5px solid ${isSelected ? C.primary : '#CBD5E1'}`,
                            background: isSelected ? C.primary : '#FFFFFF',
                            color: '#FFFFFF',
                            fontSize: 12,
                            transition: 'all .15s ease',
                        }}
                    >
                        {isSelected && <CheckOutlined/>}
                    </span>
                </div>

                {/* ป้ายเลขห้องตรงกลางบานประตู */}
                <div className="lr-label" style={{marginTop: -6}}>
                    <div
                        className="lr-room-word"
                        style={{
                            fontSize: 10,
                            fontWeight: 600,
                            letterSpacing: '0.14em',
                            color: '#94A3B8',
                            lineHeight: 1,
                            marginBottom: 5,
                        }}
                    >
                        ROOM
                    </div>
                    <div
                        className="lr-room-no"
                        style={{
                            fontSize: 28,
                            fontWeight: 700,
                            lineHeight: 1.05,
                            letterSpacing: '-0.02em',
                            color: C.ink,
                            fontVariantNumeric: 'tabular-nums',
                        }}
                    >
                        {room.roomNumber}
                    </div>
                </div>

                {/* มือจับประตูทรงก้านโยก + รูกุญแจ (Modern Lever Handle) */}
                <div
                    className="lr-handle"
                    aria-hidden="true"
                    style={{
                        position: 'absolute',
                        right: 9,
                        top: '53%',
                        transform: 'translateY(-50%)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 6,
                    }}
                >
                    {/* แป้นฐาน + ก้านโยกแนวนอน */}
                    <div style={{position: 'relative', width: 9, height: 9}}>
                        <span
                            style={{
                                display: 'block',
                                width: 9,
                                height: 9,
                                borderRadius: '50%',
                                background: isSelected ? '#C7D2FE' : '#E2E8F0',
                                border: `1px solid ${handleMetal}`,
                                boxSizing: 'border-box',
                            }}
                        />
                        <span
                            className="lr-door-lever"
                            style={{
                                position: 'absolute',
                                right: 3,
                                top: 2.5,
                                width: 17,
                                height: 4,
                                borderRadius: 99,
                                background: handleMetal,
                                boxShadow: '0 1.5px 2.5px rgba(15,23,42,0.18)',
                            }}
                        />
                    </div>

                    {/* แป้นรูกุญแจด้านล่าง */}
                    <span
                        style={{
                            width: 7,
                            height: 11,
                            borderRadius: 99,
                            background: '#F8FAFC',
                            border: `1px solid ${isSelected ? '#A5B4FC' : '#CBD5E1'}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxSizing: 'border-box',
                        }}
                    >
                        <span
                            style={{
                                width: 2,
                                height: 5,
                                borderRadius: 99,
                                background: handleMetal,
                            }}
                        />
                    </span>
                </div>

                {/* ราคา + ป้ายสถานะ */}
                <div
                    className="lr-foot"
                    style={{
                        width: '100%',
                        paddingTop: 12,
                        borderTop: '1px dashed #E2E8F0',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 8,
                    }}
                >
                    <div className="lr-price" style={{fontSize: 14, fontWeight: 600, color: '#334155', fontVariantNumeric: 'tabular-nums'}}>
                        {formatPrice(room.price)}
                        <span className="lr-per" style={{fontSize: 11, fontWeight: 400, color: '#64748B'}}> / เดือน</span>
                    </div>

                    <span
                        className="lr-status"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '3px 11px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 600,
                            background: free ? C.freeBg : C.busyBg,
                            color: free ? C.freeFg : C.busyFg,
                        }}
                    >
                        <span style={{width: 6, height: 6, borderRadius: 3, background: 'currentColor'}}/>
                        {free ? 'ว่าง' : 'ไม่ว่าง'}
                    </span>
                </div>
            </div>
        </button>
    );
};

/* ------------------------------------------------------------------ */
/* Small presentational pieces                                         */
/* ------------------------------------------------------------------ */
const PageHeader = ({icon, title, subtitle, action}) => (
    <header
        style={{
            background: C.ink,
            borderRadius: 20,
            padding: '24px 28px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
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
        {action}
    </header>
);

const StatCard = ({label, value, color = C.text}) => (
    <div style={{background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: 20}}>
        <div style={{fontSize: 14, color: C.muted}}>{label}</div>
        <div style={{fontSize: 32, fontWeight: 700, lineHeight: 1, marginTop: 8, color}}>{value}</div>
    </div>
);

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
const ListRoom = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const {user} = persistMiddleware();
    const profileId = user?.userPayLoad?.user?.id;

    const [selectedRooms, setSelectedRooms] = useState({});
    const [globalPriceInput, setGlobalPriceInput] = useState('');
    const [statusFilter, setStatusFilter] = useState('all'); // all | free | busy
    const [query, setQuery] = useState('');
    const [closedFloors, setClosedFloors] = useState({});

    const {data, isLoading, isError} = useListRoom();

    const updatePriceMutation = useMutation({
        mutationFn: updatePrice,
        onSuccess: (res) => {
            message.success(res.message || 'อัปเดตราคาสำเร็จ!');
            setSelectedRooms({});
            setGlobalPriceInput('');
            queryClient.invalidateQueries(['listRoom', profileId]);
        },
        onError: (error) => {
            message.error(error.message || 'เกิดข้อผิดพลาดในการอัปเดตราคา');
        },
    });

    const allRooms = data?.result || [];

    /* ---- stats ---- */
    const stats = useMemo(() => {
        const total = allRooms.length;
        const free = allRooms.filter(isRoomAvailable).length;
        const busy = total - free;
        return {total, free, busy, occupancy: total ? Math.round((busy / total) * 100) : 0};
    }, [allRooms]);

    /* ---- filter + group by floor ---- */
    const visibleRooms = useMemo(() => {
        const q = query.trim();
        return allRooms.filter((room) => {
            const free = isRoomAvailable(room);
            const byStatus = statusFilter === 'all' || (statusFilter === 'free' ? free : !free);
            const byQuery = !q || String(room.roomNumber).includes(q);
            return byStatus && byQuery;
        });
    }, [allRooms, statusFilter, query]);

    const floors = useMemo(() => {
        const grouped = visibleRooms.reduce((acc, cur) => {
            (acc[cur.floor] = acc[cur.floor] || []).push(cur);
            return acc;
        }, {});
        return Object.keys(grouped)
            .sort((a, b) => Number(a) - Number(b))
            .map((floor) => ({
                floor,
                rooms: [...grouped[floor]].sort((a, b) =>
                    String(a.roomNumber).localeCompare(String(b.roomNumber), undefined, {numeric: true})),
            }));
    }, [visibleRooms]);

    /* ---- selection ---- */
    const totalSelectedCount = Object.values(selectedRooms).filter(Boolean).length;
    const visibleSelectedCount = visibleRooms.filter((r) => selectedRooms[r._id]).length;
    const isAllSelected = visibleRooms.length > 0 && visibleSelectedCount === visibleRooms.length;
    const isIndeterminate = visibleSelectedCount > 0 && !isAllSelected;

    const handleSelectAllRooms = (e) => {
        const next = {...selectedRooms};
        visibleRooms.forEach((room) => {
            next[room._id] = e.target.checked;
        });
        setSelectedRooms(next);
    };

    const handleToggleRoom = (roomId) =>
        setSelectedRooms((prev) => ({...prev, [roomId]: !prev[roomId]}));

    const handleSelectAllInFloor = (rooms, select = true) => {
        const next = {...selectedRooms};
        rooms.forEach((room) => {
            next[room._id] = select;
        });
        setSelectedRooms(next);
    };

    const handleSubmitAllSelected = () => {
        const selectedRoomIds = Object.keys(selectedRooms).filter((id) => selectedRooms[id]);

        if (!globalPriceInput || Number(globalPriceInput) <= 0) {
            message.warning('กรุณาระบุราคาที่ถูกต้อง');
            return;
        }

        updatePriceMutation.mutate({
            roomNumber: selectedRoomIds,
            price: Number(globalPriceInput),
            accountId: profileId,
        });
    };

    const toggleFloor = (floor) =>
        setClosedFloors((prev) => ({...prev, [floor]: !prev[floor]}));

    /* ---- states ---- */
    if (isLoading) {
        return <Flex justify="center" align="center" style={{minHeight: '50vh'}}><Spin size="large"/></Flex>;
    }

    if (isError || !data?.result) {
        return <Empty description="ไม่สามารถโหลดข้อมูลห้องได้" style={{marginTop: 50}}/>;
    }

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>

            <div style={{fontFamily: FONT, color: C.text, display: 'flex', flexDirection: 'column', gap: 24, padding: 'clamp(12px, 3vw, 32px)'}}>

                {/* Heading */}
                <PageHeader
                    icon={<HomeOutlined/>}
                    title="จัดการห้องพัก"
                    subtitle="จัดการราคาและข้อมูลห้องพักทั้งหมด"
                    action={
                        <Button type="primary" icon={<PlusOutlined/>} style={{fontWeight: 600}}
                                onClick={() => navigate('../addroom', {relative: 'path'})}>
                            เพิ่มห้อง
                        </Button>
                    }
                />

                {/* Stats */}
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(160px, 100%), 1fr))', gap: 16}}>
                    <StatCard label="ห้องทั้งหมด" value={stats.total}/>
                    <StatCard label="ห้องว่าง" value={stats.free} color="#15803D"/>
                    <StatCard label="ไม่ว่าง" value={stats.busy} color="#BE123C"/>
                    <StatCard label="อัตราเข้าพัก" value={`${stats.occupancy}%`} color={C.primary}/>
                </div>

                {/* Toolbar */}
                <Flex justify="space-between" align="center" wrap="wrap" gap={16}>
                    <Flex align="center" wrap="wrap" gap={12}>
                        <Input
                            allowClear
                            prefix={<SearchOutlined style={{color: '#64748B'}}/>}
                            placeholder="ค้นหาเลขห้อง"
                            aria-label="ค้นหาเลขห้อง"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            style={{width: 260}}
                        />
                        <Segmented
                            value={statusFilter}
                            onChange={setStatusFilter}
                            options={[
                                {label: 'ทั้งหมด', value: 'all'},
                                {label: 'ว่าง', value: 'free'},
                                {label: 'ไม่ว่าง', value: 'busy'},
                            ]}
                            style={{padding: 4}}
                        />
                    </Flex>

                    <label
                        style={{
                            display: 'flex', alignItems: 'center', gap: 10, height: 44, padding: '0 16px',
                            background: C.card, border: `1px solid ${C.line}`, borderRadius: 12, cursor: 'pointer',
                        }}
                    >
                        <Checkbox
                            indeterminate={isIndeterminate}
                            checked={isAllSelected}
                            onChange={handleSelectAllRooms}
                        />
                        <span style={{fontSize: 15, fontWeight: 600}}>เลือกทั้งหมด</span>
                    </label>
                </Flex>

                {/* Floors */}
                <div style={{background: C.card, border: `1px solid ${C.line}`, borderRadius: 20, overflow: 'hidden'}}>
                    {floors.length === 0 && (
                        <Empty description="ไม่พบห้องที่ตรงกับเงื่อนไข" style={{padding: '48px 0'}}/>
                    )}

                    {floors.map(({floor, rooms}, index) => {
                        const isOpen = !closedFloors[floor];
                        const selectedInFloor = rooms.filter((r) => selectedRooms[r._id]).length;
                        const freeInFloor = rooms.filter(isRoomAvailable).length;

                        return (
                            <section key={floor} style={{borderTop: index === 0 ? 'none' : `1px solid ${C.line}`}}>
                                <button
                                    type="button"
                                    className="lr-floor-head"
                                    aria-expanded={isOpen}
                                    onClick={() => toggleFloor(floor)}
                                    style={{
                                        width: '100%', minHeight: 72, padding: '16px 24px', border: 'none',
                                        background: C.card, display: 'flex', alignItems: 'center', gap: 16,
                                        textAlign: 'left', cursor: 'pointer', fontFamily: FONT, color: C.text,
                                    }}
                                >
                                    <span
                                        style={{
                                            width: 40, height: 40, borderRadius: 12, background: C.primarySoft,
                                            color: C.primaryDeep, fontSize: 18, fontWeight: 700,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        }}
                                    >
                                        {floor}
                                    </span>
                                    <span style={{flex: 1}}>
                                        <span style={{display: 'block', fontSize: 17, fontWeight: 700}}>ชั้นที่ {floor}</span>
                                        <span style={{display: 'block', fontSize: 14, color: C.muted}}>
                                            {rooms.length} ห้อง · ว่าง {freeInFloor} ห้อง
                                        </span>
                                    </span>
                                    {selectedInFloor > 0 && (
                                        <span
                                            style={{
                                                padding: '4px 12px', borderRadius: 999, background: C.primary,
                                                color: '#fff', fontSize: 13, fontWeight: 600,
                                            }}
                                        >
                                            เลือก {selectedInFloor}
                                        </span>
                                    )}
                                    <DownOutlined
                                        className="lr-chevron"
                                        style={{color: '#64748B', transform: isOpen ? 'rotate(180deg)' : 'none'}}
                                    />
                                </button>

                                {isOpen && (
                                    <div style={{padding: '0 24px 24px', display: 'flex', flexDirection: 'column', gap: 16}}>
                                        <Flex gap={8} wrap="wrap">
                                            <Button
                                                onClick={() => handleSelectAllInFloor(rooms, true)}
                                                style={{
                                                    height: 36, fontWeight: 600, borderRadius: 10,
                                                    background: C.primarySoft, borderColor: '#C7CCF5', color: '#3730A3',
                                                }}
                                            >
                                                เลือกทั้งชั้น
                                            </Button>
                                            <Button
                                                onClick={() => handleSelectAllInFloor(rooms, false)}
                                                style={{height: 36, fontWeight: 600, borderRadius: 10, color: '#475569'}}
                                            >
                                                ล้างการเลือก
                                            </Button>
                                        </Flex>

                                        <div
                                            className="lr-grid"
                                            style={{
                                                display: 'grid',
                                                gridTemplateColumns: 'repeat(auto-fill, minmax(min(156px, 100%), 1fr))',
                                                gap: 14,
                                            }}
                                        >
                                            {rooms.map((room) => (
                                                <RoomCard
                                                    key={room._id}
                                                    room={room}
                                                    isSelected={!!selectedRooms[room._id]}
                                                    onSelect={() => handleToggleRoom(room._id)}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </section>
                        );
                    })}
                </div>

                {/* Bulk action bar */}
                {totalSelectedCount > 0 && (
                    <div
                        style={{
                            position: 'sticky', bottom: 24, alignSelf: 'center', maxWidth: '100%',
                            display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16,
                            padding: '12px 12px 12px 24px', borderRadius: 18, background: C.ink,
                            boxShadow: '0 12px 32px rgba(15,23,42,0.28)',
                        }}
                    >
                        <span style={{fontSize: 15, fontWeight: 600, color: '#fff'}}>
                            เลือกแล้ว {totalSelectedCount} ห้อง
                        </span>
                        <Input
                            type="number"
                            min={0}
                            prefix="฿"
                            placeholder="กำหนดราคารวม"
                            aria-label="กำหนดราคารวม"
                            value={globalPriceInput}
                            onChange={(e) => setGlobalPriceInput(e.target.value)}
                            style={{width: 180}}
                        />
                        <Button
                            onClick={() => setSelectedRooms({})}
                            ghost
                            style={{color: '#E2E8F0', borderColor: '#33415E', fontWeight: 600}}
                        >
                            ล้างการเลือก
                        </Button>
                        <Button
                            type="primary"
                            loading={updatePriceMutation.isPending}
                            onClick={handleSubmitAllSelected}
                            style={{fontWeight: 600}}
                        >
                            อัปเดตราคาห้องที่เลือก
                        </Button>
                    </div>
                )}
            </div>
        </ConfigProvider>
    );
};

export default ListRoom;